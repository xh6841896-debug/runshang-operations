# 保持 SeaweedFS 4.48 的存储格式，用修复后的 Go 和 HTTP/2 依赖重编译，避免旧静态二进制残留漏洞。
ARG GO_IMAGE=golang:1.27.2-alpine@sha256:f92b6ef800e499660581efdabdf25d9d817a9d124eaf900924f0504e7e27e12d
FROM ${GO_IMAGE} AS weed-build
WORKDIR /src
RUN wget -q -T 60 https://codeload.github.com/seaweedfs/seaweedfs/tar.gz/refs/tags/4.48 -O source.tar.gz && \
    echo '93199495e93a981451d1fefecb5aa71e12aa1692093eed2338bbfe7f08960bfb  source.tar.gz' | sha256sum -c - && \
    tar -xzf source.tar.gz --strip-components=1 && \
    go get golang.org/x/net@v0.60.0 && \
    CGO_ENABLED=0 go build -trimpath -tags 'netgo sqlite' -ldflags '-s -w' -o /out/weed ./weed
FROM chrislusf/seaweedfs:4.48@sha256:4e61d15fd35994cb1e43e1e553dff106794841fd9a99ade2fc8c8bfce4d7872d

# 从官方已签名仓库安装精确安全修订版；不整体升级底座或业务二进制。
RUN apk add --no-cache --repositories-file /dev/null \
    --repository https://dl-cdn.alpinelinux.org/alpine/v3.24/main 'zlib=1.3.2-r1'
COPY --from=weed-build /out/weed /usr/bin/weed
