# 仅复制官方 Caddy 静态二进制和公共根证书，运行镜像不携带无用的 shell、zlib 或包管理器。
ARG CADDY_IMAGE=caddy:2-alpine
FROM ${CADDY_IMAGE} AS source
FROM scratch
COPY --from=source /usr/bin/caddy /usr/bin/caddy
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
