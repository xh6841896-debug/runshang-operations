# 只补齐既有运行底座的 curl HTTP/2 与 Brotli 解码安全修复，不替换存储格式、扫描引擎或已回补的 libxml2。
ARG RUNTIME_BASE_IMAGE=runshang/clamav:1.5.4-alpine-patched-20261013
FROM ${RUNTIME_BASE_IMAGE}
USER 0:0
# Brotli 库固定为稳定仓库的修复版本，避免只更新命令行工具却遗漏实际解码库。
# 稳定仓库暂未发布 8.23；仅本次命令使用官方 edge 签名包，固定版本且不执行全局升级。
# 保留原镜像的工具范围：只有原本安装 curl 命令的镜像才升级该命令，其他镜像仅升级 libcurl。
RUN packages='libcurl=8.23.0-r0 brotli-libs=1.2.1-r0'; \
    if apk info -e curl >/dev/null 2>&1; then packages="$packages curl=8.23.0-r0"; fi; \
    apk add --no-cache --repository https://dl-cdn.alpinelinux.org/alpine/edge/main $packages
# 调用方显式恢复原服务使用的非 root 身份；运行环境不保留包安装所用的 root 身份。
ARG RUNTIME_USER=65532:65532
USER ${RUNTIME_USER}
