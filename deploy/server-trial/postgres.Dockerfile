# 固定官方 PostgreSQL 17.11/Alpine 3.24 基线；XML 补丁在隔离构建阶段编译，运行阶段不带编译工具。
ARG POSTGRES_BASE=postgres:17-alpine@sha256:b0f9560a2de083e2cc7382e75f808c7381a32852a7ec49117deedb300e552b24
FROM ${POSTGRES_BASE} AS xml-build
COPY libxml2-patch /vendor
# 保留 Alpine r2 已有的 parser.c 修复，再回补上游 valid.c 的两处边界检查；保持 libxml2.so.2 ABI。
RUN apk add --no-cache build-base xz-dev zlib-dev patch && \
    cd /tmp && wget -q -T 60 https://download.gnome.org/sources/libxml2/2.13/libxml2-2.13.9.tar.xz && \
    echo 'a2c9ae7b770da34860050c309f903221c67830c86e4a7e760692b803df95143a  libxml2-2.13.9.tar.xz' | sha256sum -c - && \
    echo '5e51f8dcadfe3294a15d9e8644d61e8d92bd5b9e72c10cf13ef010eccfbfa4df  /vendor/CVE-2026-86140.patch' | sha256sum -c - && \
    echo '42d45b35f36bf29229e39a9e5349d7347e51d92099573b5a509f448dbf0e34d7  /vendor/CVE-2026-6732.patch' | sha256sum -c - && \
    tar -xf libxml2-2.13.9.tar.xz && cd libxml2-2.13.9 && \
    patch -p1 --fuzz=0 -i /vendor/CVE-2026-6732.patch && \
    patch -p1 --fuzz=0 -i /vendor/CVE-2026-86140.patch && \
    ./configure --prefix=/usr --sysconfdir=/etc --enable-shared --disable-static --with-legacy --with-lzma --with-zlib --without-python && \
    make -j2 && make runtests && make DESTDIR=/out install && \
    { printf '#include <libxml/parser.h>\n#include <libxml/tree.h>\n#include <string.h>\n#include <assert.h>\nstatic void\n'; \
      sed -n '/^xmlSnprintfElements(char/,/^}/p' valid.c; cat /vendor/bounds-check-main.c; } > /tmp/bounds-check.c && \
    cc -Iinclude /tmp/bounds-check.c -L.libs -Wl,-rpath,/tmp/libxml2-2.13.9/.libs -lxml2 -o /tmp/bounds-check && /tmp/bounds-check && \
    sha256sum /out/usr/lib/libxml2.so.2.13.9
FROM ${POSTGRES_BASE}
LABEL runshang.security.libxml2.backport="CVE-2026-86140:d1686f91dbda141a752200419d35639fd6b38340;CVE-2026-6732:Alpine-2.13.9-r2"
# su-exec 保留官方入口切换到 postgres 用户的行为；移除旧 gosu 携带的 Go 运行库，zlib 必须包含修订 r1。
RUN apk add --no-cache su-exec 'zlib>=1.3.2-r1' && \
    test "$(grep -c 'exec gosu postgres' /usr/local/bin/docker-entrypoint.sh)" -eq 1 && \
    sed -i 's/exec gosu postgres/exec su-exec postgres/' /usr/local/bin/docker-entrypoint.sh && \
    rm -f /usr/local/bin/gosu /usr/bin/gosu && ! command -v gosu && \
    ! grep -q 'exec gosu' /usr/local/bin/docker-entrypoint.sh
# 只替换运行库；保留 Alpine 包版本记录以诚实反映原始版本，补丁来源和二进制哈希另行留证。
COPY --from=xml-build /out/usr/lib/libxml2.so.2.13.9 /usr/lib/libxml2.so.2.13.9
RUN ldd /usr/local/bin/postgres && sha256sum /usr/lib/libxml2.so.2.13.9 && postgres --version && su-exec postgres id
