# 线上试用使用独立构建产物，基础镜像由部署清单固定摘要并记录扫描结果，不覆盖本地运行 JAR。
ARG JAVA_IMAGE=eclipse-temurin:21-jre-alpine
FROM ${JAVA_IMAGE}
# 补齐部署检查发现的安全库修复；libexpat 保持同一 ABI，实际安装只升级此单包，不能把已知高危基础库带入公网容器。
RUN apk add --no-cache 'zlib>=1.3.2-r1' && \
    apk add --no-cache --repository https://dl-cdn.alpinelinux.org/alpine/edge/main 'libexpat=2.9.0-r0'
WORKDIR /app
COPY --chown=65532:65532 artifacts/app.jar /app/app.jar
USER 65532:65532
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=65 -Dfile.encoding=UTF-8 -Djava.awt.headless=true"
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
