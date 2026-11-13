#!/usr/bin/env bash
# 在已有ACR权限的构建环境运行；只发布镜像，不修改FC规格、认证或并发，也不调用GPU。
set -euo pipefail
cd -- "$(dirname -- "$0")"
registry=crpi-svz9yyqmz15hu3ag.cn-hangzhou.personal.cr.aliyuncs.com
revision=$(cat contract.py render.py server.py | sha256sum | cut -c1-12)
image="$registry/runshang-ops/venue-render:studio-$revision"
# 交互凭据只交给Docker登录，不写入脚本、源码、构建参数或镜像层。
docker login "$registry"
docker build --pull=false -f Dockerfile.upgrade -t "$image" .
docker run --rm --network=none --entrypoint python "$image" -X pycache_prefix=/tmp/pycache -m py_compile /app/contract.py /app/render.py /app/server.py
docker push "$image"
printf '\n镜像已推送：%s\n在FC函数 runshang 的基础配置中，只替换镜像地址并保存。保留GPU、端口9000、启动命令、令牌与并发配置。\n' "$image"
