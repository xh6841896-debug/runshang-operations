# 仅放入 Caddy 静态二进制和公共根证书，运行镜像不携带无用的 shell、zlib 或包管理器。
ARG CADDY_IMAGE=caddy:2.11.7-alpine@sha256:d8542f48d34a9cf4e4c11a478865229840e87e4c96ea3f439101f31a5d35f75f
ARG GO_IMAGE=golang:1.27.2-alpine@sha256:f92b6ef800e499660581efdabdf25d9d817a9d124eaf900924f0504e7e27e12d
FROM ${CADDY_IMAGE} AS source
# 保持 Caddy 2.11.7 功能，修补 HTTP/2、压缩及 JWK 依赖；运行二进制必须随依赖重新构建。
FROM ${GO_IMAGE} AS caddy-build
WORKDIR /src
# 下载路径可因网络条件更换，模块仍由 Go 官方签名校验数据库认证，禁止关闭校验。
ARG GOPROXY=https://proxy.golang.org
ENV GOPROXY=${GOPROXY} GOSUMDB=sum.golang.org
RUN go mod init runshang/caddy-security && \
    go get github.com/caddyserver/caddy/v2@v2.11.7 golang.org/x/net@v0.62.0 github.com/klauspost/compress@v1.20.2 github.com/go-jose/go-jose/v4@v4.1.6
# smallstep 仍依赖未维护的 v3，保留其接口与原版本标识，只回补上游 RSA 边界并运行原模块全部测试。
RUN apk add --no-cache patch
COPY go-jose-v3-patch/ /security/go-jose-v3-patch/
RUN go mod download github.com/go-jose/go-jose/v3@v3.0.5 && \
    cp -a /go/pkg/mod/github.com/go-jose/go-jose/v3@v3.0.5 /src/go-jose-v3 && \
    chmod -R u+w /src/go-jose-v3 && \
    echo '79f510a4b97fa2e34ec37932cab57e64dfdc9fa6c314654d1ccc2dd93898a532  /src/go-jose-v3/jwk.go' | sha256sum -c - && \
    cp /security/go-jose-v3-patch/rsa_bounds_test.go /src/go-jose-v3/runshang_rsa_bounds_test.go && \
    cd /src/go-jose-v3 && gofmt -w runshang_rsa_bounds_test.go && \
    patch -p1 < /security/go-jose-v3-patch/CVE-2026-116587.patch && \
    GOMAXPROCS=2 go test -p 2 ./... -count=1 && \
    cd /src && go mod edit -replace github.com/go-jose/go-jose/v3=/src/go-jose-v3 && \
    GOMAXPROCS=2 CGO_ENABLED=0 go build -p 2 -trimpath -mod=mod -ldflags '-s -w -X github.com/caddyserver/caddy/v2.CustomVersion=v2.11.7-runshang.1' -o /out/caddy github.com/caddyserver/caddy/v2/cmd/caddy
# 允许只导出最终程序做摘要与模块核验，维护机无需解包整套 Go 编译缓存。
FROM scratch AS caddy-binary
COPY --from=caddy-build /out/caddy /caddy
FROM scratch
COPY --from=caddy-build /out/caddy /usr/bin/caddy
COPY --from=source /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=source --chown=65532:65532 /data /data
COPY --from=source --chown=65532:65532 /config /config
COPY --chown=65532:65532 artifacts/dist/ /srv/
COPY Caddyfile /etc/caddy/Caddyfile
# 非 root 网关只在证书数据卷写入，私钥与源码均不包含在镜像里。
USER 65532:65532
ENV XDG_CONFIG_HOME=/config XDG_DATA_HOME=/data SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt
VOLUME ["/data", "/config"]
EXPOSE 80 443
ENTRYPOINT ["/usr/bin/caddy"]
CMD ["run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
