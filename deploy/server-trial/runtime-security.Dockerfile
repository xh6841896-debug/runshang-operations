# 候选安全回补复用精确已验收底座；只替换库或二进制，既有数据、配置和启动参数均由运行环境保留。
ARG STORAGE_BASE_IMAGE
ARG SCANNER_BASE_IMAGE
ARG WEB_BASE_IMAGE
FROM ${STORAGE_BASE_IMAGE} AS storage-fixed
USER 0:0
# 修复实际加载的解码库，不额外安装 Brotli 命令行工具；固定官方包摘要，安装器离线检查原受信签名，不允许跳过验签。
COPY brotli-libs-1.2.1-r0.apk /tmp/security/brotli-libs-1.2.1-r0.apk
RUN echo '62a7e37e43bbfc1f8525a00ad2125fd5897135dc93b849733884cb78ffd8e26c  /tmp/security/brotli-libs-1.2.1-r0.apk' | sha256sum -c - && \
    apk add --no-network /tmp/security/brotli-libs-1.2.1-r0.apk && \
    rm -f /tmp/security/brotli-libs-1.2.1-r0.apk
COPY --chown=0:0 weed /usr/bin/weed
USER 1000:1000
FROM ${SCANNER_BASE_IMAGE} AS scanner-fixed
USER 0:0
COPY brotli-libs-1.2.1-r0.apk /tmp/security/brotli-libs-1.2.1-r0.apk
RUN echo '62a7e37e43bbfc1f8525a00ad2125fd5897135dc93b849733884cb78ffd8e26c  /tmp/security/brotli-libs-1.2.1-r0.apk' | sha256sum -c - && \
    apk add --no-network /tmp/security/brotli-libs-1.2.1-r0.apk && \
    rm -f /tmp/security/brotli-libs-1.2.1-r0.apk
# 与既有扫描器相同的非 root 身份，保留实际病毒引擎及 libxml2 回补字节。
USER 65532:65532
FROM ${WEB_BASE_IMAGE} AS web-fixed
COPY --chown=65532:65532 caddy /usr/bin/caddy
USER 65532:65532
