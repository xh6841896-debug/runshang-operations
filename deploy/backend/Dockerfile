# Java21 加固运行底座固定摘要；发布构建在宿主机隔离目录完成，不把源码或密钥打进镜像。
FROM dhi.io/eclipse-temurin:21-alpine3.23@sha256:b7c9a304975f6d826a3c620a364751cb8e46fb8e89ea9cba034168607cb5b8a4
WORKDIR /app
COPY --chown=65532:65532 .tools/release/backend/target/project-operations-0.1.0-SNAPSHOT.jar /app/app.jar
# 非 root 业务进程只写临时目录，内存上限随容器限制计算。
USER 65532:65532
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=65 -Dfile.encoding=UTF-8 -Djava.awt.headless=true"
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
