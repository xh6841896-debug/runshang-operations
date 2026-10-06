# 加固 HTTPS 网关只包含静态产物与固定配置；证书由运行时数据卷管理。
FROM dhi.io/caddy:2-debian13@sha256:1b40b4f43bbfada63b22431ec6fec48b50e212abfc1cc5e645948483a656ddcc
COPY --chown=65532:65532 .tools/release/frontend/dist/ /srv/
COPY deploy/web/Caddyfile /etc/caddy/Caddyfile
USER 65532:65532
