# 保留现有 Redis 8.10.2 及其库，避免以低版本读取已有 RDB、AOF 和会话数据。
FROM redis:8-alpine@sha256:3811787313eba226a2ef38658c6ccb91cd5e110edc89c37767de373120a0e5a0

# 服务、客户端、配置挂载和健康检查均不依赖 BusyBox；卸载真实软件包及 shell，消除受影响组件。
# alpine-baselayout 依赖 /bin/sh，仅提供本镜像不使用的系统初始化布局，须一并卸载。
# 在移除 shell 前准备数据目录；数值 UID/GID 与原 redis 用户一致，避免依赖被卸载的账号文件。
# 先安装官方 Alpine 的 zlib 安全修复，再卸载 shell；不升级 Redis，确保既有持久化数据兼容。
RUN apk add --no-cache --repositories-file /dev/null \
    --repository https://dl-cdn.alpinelinux.org/alpine/v3.23/main 'zlib=1.3.2-r1' \
    && chown redis:redis /data && apk del --no-network alpine-baselayout busybox busybox-binsh
USER 999:1000

# 直接执行 Redis，替代依赖 shell 的原入口；数据卷由镜像准备，不在运行时提权。
ENTRYPOINT []
VOLUME ["/data"]
CMD ["redis-server"]
