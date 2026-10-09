# 保留 Redis 数据格式及官方二进制，补齐高危库修复后去掉服务不需要的 shell。
ARG REDIS_BASE=redis:8-alpine
FROM ${REDIS_BASE}
RUN chown redis:redis /data && apk add --no-cache 'zlib>=1.3.2-r1' && apk del --no-network alpine-baselayout busybox busybox-binsh
USER 999:1000
ENTRYPOINT []
CMD ["redis-server"]
