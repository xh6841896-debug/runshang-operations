# 仅放入 Caddy 静态二进制和公共根证书，运行镜像不携带无用的 shell、zlib 或包管理器。
ARG CADDY_IMAGE=caddy:2.11.7-alpine@sha256:d8542f48d34a9cf4e4c11a478865229840e87e4c96ea3f439101f31a5d35f75f
ARG GO_IMAGE=golang:1.27.2-alpine@sha256:f92b6ef800e499660581efdabdf25d9d817a9d124eaf900924f0504e7e27e12d
FROM ${CADDY_IMAGE} AS source
# 官方同版二进制仍包含旧 Go；保持 Caddy 2.11.7 功能，只升级编译器、HTTP/2 和 JWK 安全依赖。
FROM ${GO_IMAGE} AS caddy-build
WORKDIR /src
# 下载路径可因网络条件更换，模块仍由 Go 官方签名校验数据库认证，禁止关闭校验。
ARG GOPROXY=https://proxy.golang.org
ENV GOPROXY=${GOPROXY} GOSUMDB=sum.golang.org
RUN go mod init runshang/caddy-security && \
    go get github.com/caddyserver/caddy/v2@v2.11.7 golang.org/x/net@v0.60.0 github.com/go-jose/go-jose/v4@v4.1.6 && \
    GOMAXPROCS=2 CGO_ENABLED=0 go build -p 2 -trimpath -mod=mod -ldflags '-s -w -X github.com/caddyserver/caddy/v2.CustomVersion=v2.11.7-runshang.1' -o /out/caddy github.com/caddyserver/caddy/v2/cmd/caddy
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
