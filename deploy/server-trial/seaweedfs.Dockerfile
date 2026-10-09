# 固定现有 SeaweedFS 4.48 镜像，只修复其 Alpine 3.24 zlib 安全漏洞，保持私有对象存储协议和数据格式不变。
FROM chrislusf/seaweedfs:4.48@sha256:4e61d15fd35994cb1e43e1e553dff106794841fd9a99ade2fc8c8bfce4d7872d

# 从官方已签名仓库安装精确安全修订版；不整体升级底座或业务二进制。
RUN apk add --no-cache --repositories-file /dev/null \
    --repository https://dl-cdn.alpinelinux.org/alpine/v3.24/main 'zlib=1.3.2-r1'
