# 保持 SeaweedFS 4.48 的存储格式，重编译修补 HTTP/2、Brotli、Zstd 和 JWK 依赖，避免旧静态二进制残留漏洞。
ARG GO_IMAGE=golang:1.27.2-alpine@sha256:f92b6ef800e499660581efdabdf25d9d817a9d124eaf900924f0504e7e27e12d
FROM ${GO_IMAGE} AS weed-build
WORKDIR /src
# 下载路径可因网络条件更换，模块仍由 Go 官方签名校验数据库认证，禁止关闭校验。
ARG GOPROXY=https://proxy.golang.org
ENV GOPROXY=${GOPROXY} GOSUMDB=sum.golang.org
# 下载路径可以更换，源码字节始终受下方固定 SHA 约束，不信任中转站提供的版本声明。
ARG SEAWEED_SOURCE_URL=https://codeload.github.com/seaweedfs/seaweedfs/tar.gz/refs/tags/4.48
RUN wget -q -T 60 "${SEAWEED_SOURCE_URL}" -O source.tar.gz && \
    echo '93199495e93a981451d1fefecb5aa71e12aa1692093eed2338bbfe7f08960bfb  source.tar.gz' | sha256sum -c - && \
    tar -xzf source.tar.gz --strip-components=1 && \
    go get golang.org/x/net@v0.62.0 github.com/klauspost/compress@v1.20.2 github.com/andybalholm/brotli@v1.2.7 github.com/go-jose/go-jose/v4@v4.1.6 && \
    GOMAXPROCS=2 CGO_ENABLED=0 go build -p 2 -trimpath -tags 'netgo sqlite' -ldflags '-s -w' -o /out/weed ./weed
# 发布可单独导出静态程序，再在已核验运行底座安装签名补丁，避免携带编译缓存。
FROM scratch AS weed-binary
COPY --from=weed-build /out/weed /weed
FROM chrislusf/seaweedfs:4.48@sha256:4e61d15fd35994cb1e43e1e553dff106794841fd9a99ade2fc8c8bfce4d7872d

# 从官方已签名仓库同步安装 libc 及同源工具修订版；不整体升级底座或业务二进制。
RUN apk add --no-cache --repositories-file /dev/null \
    --repository https://dl-cdn.alpinelinux.org/alpine/v3.24/main 'musl=1.2.6-r3' 'musl-utils=1.2.6-r3' 'zlib=1.4-r0' 'brotli-libs=1.2.1-r0'
COPY --from=weed-build /out/weed /usr/bin/weed
