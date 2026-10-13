# 从已通过 runtests 与容量边界测试的 PostgreSQL 构建结果复用同 ABI 安全库；不在运行镜像内加入编译工具。
# 对应源码和测试位于 postgres.Dockerfile、libxml2-patch/；下方二进制 SHA 固定实际回补产物。
FROM runshang/postgres:17.11-hardened-20261013 AS xml-donor
# 固定官方 ClamAV 1.5.4/Alpine 底座，保留官方引擎及其正常签名更新能力。
FROM clamav/clamav:1.5.4_base@sha256:96b28b83eb72fb497c2400a94229844226e5fe4da9061fad1988092d9fcd88f3
COPY --from=xml-donor /usr/lib/libxml2.so.2.13.9 /usr/lib/libxml2.so.2.13.9
LABEL runshang.security.libxml2.backport="CVE-2026-86140:d1686f91dbda141a752200419d35639fd6b38340;CVE-2026-6732:Alpine-2.13.9-r2" \
      runshang.security.libxml2.sha256="596a325cc288fee2e1ccb1262d45746abebe80298ab9ffca192e8a2cbcd0f895"
# 原始 APK 版本保持不变，漏洞扫描仍能看到原告警；以真实库哈希及补丁测试处置，禁止改版本字符串消警。
RUN echo '596a325cc288fee2e1ccb1262d45746abebe80298ab9ffca192e8a2cbcd0f895  /usr/lib/libxml2.so.2.13.9' | sha256sum -c - && \
    ldd /usr/bin/clamscan && ldd /usr/sbin/clamd && clamscan --version && clamd --version
# 沿用正式签名卷的 65532 身份，构建时准备目录权限；启动时无需 root，也不修改只读挂载的 clamd.conf。
RUN test "$(id -u clamav)" -eq 100 && test "$(id -g clamav)" -eq 101 && \
    sed -i 's/^clamav:x:100:101:/clamav:x:65532:65532:/' /etc/passwd && \
    sed -i 's/^clamav:x:101:/clamav:x:65532:/' /etc/group && \
    mkdir -p /etc/clamav /var/log/clamav /run/clamav /var/lib/clamav && \
    chown -R 65532:65532 /etc/clamav /var/log/clamav /run/clamav /var/lib/clamav && \
    test "$(id -u clamav)" -eq 65532 && test "$(id -g clamav)" -eq 65532
# 官方非 root 入口同时启动 clamd 与 freshclam；正式环境每日更新 12 次，隔离测试可显式关闭更新进程。
ENV FRESHCLAM_CHECKS=12
USER 65532:65532
ENTRYPOINT ["/init-unprivileged"]
