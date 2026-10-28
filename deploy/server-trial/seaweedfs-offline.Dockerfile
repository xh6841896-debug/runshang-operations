# 使用已通过官方 SHA 校验的同一源码包；复用同一 Go 1.27.2 编译器及经过签名认证的模块缓存。
ARG GO_IMAGE=golang:1.27.2-alpine@sha256:f92b6ef800e499660581efdabdf25d9d817a9d124eaf900924f0504e7e27e12d
FROM ${GO_IMAGE} AS weed-build
WORKDIR /src
ARG GOPROXY=https://proxy.golang.org
ENV GOPROXY=${GOPROXY} GOSUMDB=sum.golang.org
COPY seaweed-4.48-source.tar.gz source.tar.gz
RUN echo '93199495e93a981451d1fefecb5aa71e12aa1692093eed2338bbfe7f08960bfb  source.tar.gz' | sha256sum -c - && \
    tar -xzf source.tar.gz --strip-components=1 && \
    go get golang.org/x/net@v0.60.0 github.com/go-jose/go-jose/v4@v4.1.6 && \
    GOMAXPROCS=2 CGO_ENABLED=0 go build -p 2 -trimpath -tags 'netgo sqlite' -ldflags '-s -w' -o /out/weed ./weed
