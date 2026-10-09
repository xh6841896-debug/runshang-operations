# 保留已核验的官方初始化入口，不把原镜像中的易受影响二进制带入运行镜像。
FROM postgres:17-alpine@sha256:b0f9560a2de083e2cc7382e75f808c7381a32852a7ec49117deedb300e552b24 AS initialization

# Docker 官方加固底座固定摘要；dev 变体提供初始化所必需的 Bash 和用户切换工具。
FROM dhi.io/postgres:17-alpine3.23-dev@sha256:efd9184df0878185eb2a9931e76aeb718f4495e4168d3a3f3d30226d55791597

# 仅更新官方 Alpine 已修复 CVE-2026-85091 的 zlib 包，保持 PostgreSQL 17.11 及初始化行为不变。
RUN apk add --no-cache --repositories-file /dev/null \
    --repository https://dl-cdn.alpinelinux.org/alpine/v3.23/main 'zlib=1.3.2-r1'

# 保留 PostgreSQL 17 的原数据卷路径，避免更换镜像时初始化到另一目录。
ENV PGDATA=/var/lib/postgresql/data LANG=en_US.utf8
COPY --from=initialization /usr/local/bin/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

# 无外部初始化挂载时也必须能启动；保留官方镜像自动创建持久化数据卷的行为。
RUN mkdir -p /docker-entrypoint-initdb.d
VOLUME ["/var/lib/postgresql/data"]

# 初始化入口在准备目录后切换到 postgres 用户；数据库服务不得以 root 运行。
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["postgres"]
