# Blender官方bpy发行包运行Cycles，无桌面环境；GPU驱动由FC注入，不将主机驱动打入镜像。
FROM python:3.11-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends libx11-6 libxi6 libxrender1 libxxf86vm1 libgl1 libegl1 libxfixes3 libxkbcommon0 libsm6 libgomp1 \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir --index-url https://pypi.org/simple bpy==4.4.0
WORKDIR /app
COPY contract.py render.py server.py /app/
# 进程只写临时作业目录；令牌通过FC环境变量或受限运行文件注入，不放入镜像层。
USER 65532:65532
ENV PYTHONUNBUFFERED=1 HOME=/tmp RENDER_REQUIRE_GPU=1 NVIDIA_DRIVER_CAPABILITIES=compute,utility
EXPOSE 9000
CMD ["python","/app/server.py"]
