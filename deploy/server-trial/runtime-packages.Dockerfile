# 对已核实的运行底座做同发行分支安全修补；基础镜像 ID、签名 APK 摘要及候选 ID 由发布清单绑定。
# APK 来自官方仓库，构建前校验固定摘要，安装时继续验证原受信签名；临时挂载不残留安装包。
ARG POSTGRES_BASE
ARG REDIS_BASE
ARG BACKEND_BASE
ARG STORAGE_BASE
ARG SCANNER_BASE

FROM ${POSTGRES_BASE} AS postgres-fixed
RUN --mount=type=bind,source=packages/v3.23,target=/security,readonly \
    ["/sbin/apk","add","--no-network","--no-scripts","/security/musl-1.2.5-r24.apk","/security/zlib-1.4-r0.apk","/security/libxslt-1.1.43-r4.apk"]

FROM ${REDIS_BASE} AS redis-fixed
# Redis 底座已移除 shell，直接执行原包管理器；修补后恢复原非 root 身份，不改变 Redis 引擎或数据格式。
# 已安装的工具子包与 libc 同步修订，避免保留旧版本工具及其源包库存。
USER 0:0
RUN --mount=type=bind,source=packages/v3.23,target=/security,readonly \
    ["/sbin/apk","add","--no-network","--no-scripts","/security/musl-1.2.5-r24.apk","/security/musl-utils-1.2.5-r24.apk","/security/zlib-1.4-r0.apk"]
USER 999:1000

FROM ${BACKEND_BASE} AS backend-fixed
USER 0:0
# 后端底座没有包管理器；临时借用同分支已核验的安装工具及动态库，运行层不增加工具。
RUN --mount=type=bind,source=packages/v3.23,target=/security,readonly \
    --mount=type=bind,from=postgres-fixed,source=/sbin/apk,target=/patch-tools/apk,readonly \
    --mount=type=bind,from=postgres-fixed,source=/usr/lib,target=/patch-tools/lib,readonly \
    ["/lib/ld-musl-x86_64.so.1","--library-path","/patch-tools/lib","/patch-tools/apk","add","--no-network","--no-scripts","/security/musl-1.2.5-r24.apk"]
# 应用来自本轮已验证的精确 JAR；安全底座不能带入上一版本的业务代码。
COPY --chown=65532:65532 app.jar /app/app.jar
USER 65532:65532

FROM ${STORAGE_BASE} AS storage-fixed
USER 0:0
RUN --mount=type=bind,source=packages/v3.24,target=/security,readonly \
    ["/sbin/apk","add","--no-network","--no-scripts","/security/musl-1.2.6-r3.apk","/security/musl-utils-1.2.6-r3.apk","/security/zlib-1.4-r0.apk"]
# Go 依赖编入 weed 静态程序，必须同步替换经模块与摘要核验的新二进制。
COPY --chown=0:0 weed /usr/bin/weed
USER 1000:1000

FROM ${SCANNER_BASE} AS scanner-fixed
USER 0:0
RUN --mount=type=bind,source=packages/v3.24,target=/security,readonly \
    ["/sbin/apk","add","--no-network","--no-scripts","/security/musl-1.2.6-r3.apk","/security/musl-utils-1.2.6-r3.apk","/security/zlib-1.4-r0.apk"]
# 只修补 libc、同源工具与 zlib，原病毒引擎、签名库入口及 libxml2 已验证回补字节保持不变。
USER 65532:65532
