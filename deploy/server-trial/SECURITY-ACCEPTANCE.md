# IP 线上试用：运行依赖与镜像安全门禁

## 2026-10-13 修复版本

后端已改用 Spring Boot 4.0.8、Framework 7.0.9、Tomcat 11.0.27、Jackson 2.21.7 / 3.1.7；不再沿用下方 Spring 6.2.19 的调用路径影响判定作为发布依据。实际发布 JAR 必须通过 `scripts/audit-runtime-dependencies.py`，六个实际发布镜像必须通过 `scripts/check-release-images.ps1`。门禁保存镜像身份、完整软件包清单及原始告警；扫描失败不能记为零漏洞。

ClamAV 使用官方 1.5.4 引擎和非 root 更新入口，libxml2 2.13.9-r2 保留真实包版本并回补上游容量边界修复。门禁只在 CVE、精确包坐标、补丁 SHA 和实际运行库 SHA 同时匹配时采用 `VERIFIED_BINARY_BACKPORT`；其他高危仍阻断。补丁与容量边界测试在 `libxml2-patch/` 和 `postgres.Dockerfile` 中维护。SeaweedFS 仍采用 4.48 的存储格式，与 Caddy 一并通过修复后的 Go 工具链重编译；数据库入口改用 su-exec，移除旧 gosu 携带的 Go 运行库。

下列记录保留旧版本的历史判定，不代表当前运行产物；每次部署仍须按 [README.md](README.md) 比对服务器实际镜像与发布制品。

## 2026-10-12 赛事版本复核

服务器后端现使用 `runshang/backend:race-20261012-0b0a24a`，实际运行 JAR 的 SHA-256 为 `a2d967fc8b9331d7cfc8c761e7ca3989a70e0ef582f425daccb765a8f1f4bace`。本次再次核对运行 JAR 与交付包完全一致，并逐个比较依赖 JAR 的名称、大小与 SHA-256；依赖内容与更新前的服务器版本一致。

已对本次精确产物重新执行下文的应用类与资源检查：30 个 REST 控制器；列出的十项视图及 SSE 符号引用为空；应用视图资源及模板、WebFlux 依赖为空。赛事接口使用普通 JSON 与原文件服务，没有新增 XSLT 视图或 SSE 视图片段路径。网关继续只将 API 路径转发到后端，新增的同源 iframe 例外只适用于静态动画入口。

本次沿用以下既有影响判定和已验收运行底座，不宣称依赖升级或扫描零告警。后续影片准备及同页下载复用修复只更新静态网关镜像，未改变本节后端产物。复用缓存只接受固定的公开原影片地址，不缓存员工凭据、计分快照或签名背景。精确检查结果保存在维护工作区的 `.tools/race-display/server-java-callpath.json`；发布与备份记录见同目录 [README.md](README.md)。

核验日期：2026-10-09。本记录只解释 CVE-2026-47884、CVE-2026-47890 在当前构建与部署中的触发条件，不代替其他漏洞检查、HTTPS 验收或备份恢复验证。

## 判定范围与结论

本轮选用的发布产物为源码根目录 `.tools/release/backend/target/project-operations-0.1.0-SNAPSHOT.jar`，由 `runshang/backend:staging-20261009-redesign-1942` 打包到 `/app/app.jar`。本轮已核对服务器实际运行 JAR 与发布 JAR 哈希一致；后续离线导入或更新仍须重新比对，不能沿用另一台电脑的构建记录。发布 JAR 的 SHA-256：

```text
a384c45af21e0f47d7a3934faab1684a8e5e52e229020608c02c58e5bcf260e3
```

该 JAR 包含 `BOOT-INF/lib/spring-webmvc-6.2.19.jar`，版本确实仍在两项公告的受影响范围内。库内 `XsltView`、`XsltViewResolver`、`SseEmitter`、`FragmentsRendering` 类仍然存在。本轮没有升级 Spring 大版本，也没有购买或使用商业补丁，不能把此记录表述为“库已修复”或“扫描零告警”。

针对上述精确产物，源代码、编译后应用类、应用资源和网关路由的联合检查表明：当前应用不使用 XSLT 视图，也不使用 SSE 发送视图片段。两项漏洞要求的功能调用路径在本次部署中不存在。此结论属于有证据的配置与调用路径影响判定，不是删除或忽略扫描结果；更换产物或增加相关能力后必须重新评估。

## 上游公告与必要条件

| 告警 | 官方公告中的触发条件 | 当前部署对应情况 |
| --- | --- | --- |
| CVE-2026-47884 | Spring MVC 使用 `XsltView`，存在导致视图渲染的 `/**` 映射，并且未明确指定视图名称。攻击者可能影响所加载的样式表，造成 SSRF/RCE。 | 业务接口均为 REST 控制器；没有 XSLT 视图、相关解析器或业务视图回退映射；页面与 SPA 回退由 Caddy 负责。 |
| CVE-2026-47890 | Spring MVC/WebFlux 使用 SSE 向客户端发送视图片段，并且攻击者可控制发送给其他用户的数据。 | 未定义 SSE 接口、事件流响应或视图片段渲染；普通 JSON、下载附件和 HTTP 重定向不经过该功能。 |

官方来源：[CVE-2026-47884](https://spring.io/security/cve-2026-47884/)、[CVE-2026-47890](https://spring.io/security/cve-2026-47890/)。官方当前列出的修复版本为开源 7.0.9，以及商业支持的 6.2.20 等版本；6.2.19 未修复。扫描器和上游的严重度评级可以不同，原始扫描评级应原样保留。

根据公告条件，单纯关闭 Spring 的静态资源映射不能当作这两项的补丁。当前边界依赖于实际未使用 XSLT 视图和 SSE 视图片段，而不是请求是否需要登录、文件服务是否关闭，或仅仅没有 JSP 文件。

## 可复核的应用与路由证据

源码检查范围为 `backend/src/main`；实际产物检查范围为上述 JAR 的 `BOOT-INF/classes`，不把依赖库自带的功能类与应用使用情况混淆。

- 源码与编译产物均有 **28 个 `@RestController`**；未定义普通 `@Controller` 业务视图控制器。示例：`backend/src/main/java/com/runshang/ops/project/ProjectController.java` 声明 REST 控制器，固定 `/api/v1/projects` 路由，业务方法返回 `ApiResponse`。
- 统一响应由 `backend/src/main/java/com/runshang/ops/common/api/ApiResponse.java` 定义；`backend/src/main/java/com/runshang/ops/common/exception/GlobalExceptionHandler.java` 使用 `@RestControllerAdvice`，框架错误明确按 JSON 返回，不返回样式表或视图名称。
- 已检查非普通 JSON 的接口：`ProjectExportController.export` 返回 XLSX 字节附件，`MaterialArchiveController.export` 返回 ZIP 字节附件，`ParticipantController.redirect` 用 `ResponseEntity<Void>` 返回 303 和 Location，`ParticipantController.result` 返回 JSON。以上文件均位于 `backend/src/main/java/com/runshang/ops/project/`，均未使用 SSE 或视图渲染。
- `backend/pom.xml` 使用 Servlet REST 的 `spring-boot-starter-web`。发布 JAR 不含 Jasper、Thymeleaf、FreeMarker 或 Spring WebFlux 依赖。不存在这些依赖只是辅助证据；核心证据仍是路由、返回类型及编译应用类未调用公告涉及的功能。
- 全部应用源码和编译类未引用 `XsltView`、`XsltViewResolver`、`ViewResolver`、`ModelAndView`、`SseEmitter`、`ResponseBodyEmitter`、`FragmentsRendering`、`StreamingResponseBody`、`text/event-stream`、`TEXT_EVENT_STREAM`；未定义 `addViewControllers` 或业务 `/**` 视图路由。框架安全配置中的 `/**` 权限匹配规则不属于视图路由。
- JAR 的 `BOOT-INF/classes` 没有 HTML、JSP、XSL、XSLT 文件，没有 `static`、`public`、`templates`、`webapp` 目录下的资源。这个检查针对编译产物，不只依赖仓库文本检索。
- `deploy/server-trial/Caddyfile` 的 `@api` 仅将 `/api`、`/api/*` 转发给后端；`@storage` 将指定私有桶路径原样代理给 SeaweedFS；其余前端文件与 `try_files` SPA 回退由 Caddy 的 `/srv` 提供。S3 与 SPA 路由均不会建立 Spring 的 `XsltView` 或 SSE 视图路由。
- `deploy/server-trial/compose.yml` 启用 `production`，明确启用私有文件服务、存储审批及 ClamAV 扫描，仅关闭未接入的微信能力。后端不发布宿主机端口。文件服务开关并不是这两项 CVE 判定的理由。

## 产物检查复现方法

下面命令只读取 JAR，不解包到工作目录，不输出配置或密钥。使用 Python 3，在仓库根目录执行，并把第一个参数替换为本轮实际构建 JAR 路径：

```bash
python - ".tools/release/backend/target/project-operations-0.1.0-SNAPSHOT.jar" <<'PY'
from pathlib import Path
from zipfile import ZipFile
import hashlib, re, sys

jar = Path(sys.argv[1])
with jar.open("rb") as stream:
    print("sha256:", hashlib.file_digest(stream, "sha256").hexdigest())
with ZipFile(jar) as archive:
    names = archive.namelist()
    app = [name for name in names if name.startswith("BOOT-INF/classes/")]
    classes = [name for name in app if name.endswith(".class")]
    annotation = b"Lorg/springframework/web/bind/annotation/RestController;"
    print("REST controllers:", sum(annotation in archive.read(name) for name in classes))
    print("MVC library:", [name for name in names if re.search(r"spring-webmvc-.*jar$", name)])
    resource_pattern = r"(\.xslt?$|\.jsp$|\.html$|/(static|public|templates|webapp)/)"
    print("application view resources:", [name for name in app if re.search(resource_pattern, name, re.I)])
    for symbol in ("XsltView", "XsltViewResolver", "ViewResolver", "ModelAndView",
                   "SseEmitter", "ResponseBodyEmitter", "FragmentsRendering",
                   "StreamingResponseBody", "text/event-stream", "TEXT_EVENT_STREAM"):
        hits = [name for name in classes if symbol.encode() in archive.read(name)]
        print(symbol, hits)
    print("view/reactive dependencies:", [name for name in names
          if re.search(r"(jasper|thymeleaf|freemarker|spring-webflux)-", name)])
PY
```

本轮结果：上述 SHA-256；REST 控制器 28 个；MVC 库 6.2.19；应用视图资源、相关类引用及上述视图/响应式依赖均为空。该命令须结合前面的源码路由和返回类型审查，不能单独用零匹配推导全系统安全。

本轮维护工作区归档的 `.tools/server-deploy/106.55.4.200/image-scans/backend-callpath-check.json` 记录了相同 JAR 哈希和逐项空引用；`backend.sarif.json` 保留两项原始 CRITICAL 告警。该证据目录不包含运行凭据，也不应与源码下载或服务器运行状态混为一谈。

ClamAV 的独立限定影响记录为同目录 `clamav-impact-acceptance.json`：只针对镜像 ID `sha256:1855c439eaf718147e0f464189156254c83e8768f294a8ef32e6099efbdb992c`，分别结合 SASL 插件清单及精确供应商 VEX 包匹配。供应商公钥签名验证通过，但透明日志验证未通过，不能宣称完成透明日志可信验证。PostgreSQL、Redis、SeaweedFS 已另外生成 20261009 修复镜像并复扫消除 zlib HIGH；这与本文两项 Spring MVC 的调用路径判定是独立证据，不能相互替代或表述为所有库零告警。

## 后续变更与运行记录

若引入 XSLT 视图、通配视图路由、服务端模板、SSE、FragmentsRendering，或修改 JAR、控制器/视图解析器、网关转发范围，必须撤销本次调用路径结论并重新评估。若以后使用受影响功能，应先采用受支持修复版本或取消公告中的危险配置，不能沿用此结论。

最终发布清单应保留原始扫描文件的路径与 SHA-256、镜像 ID/摘要、实际上传 JAR 的 SHA-256，以及这两项告警的逐项判定引用。若最终清单中的 JAR 哈希不同，应重新运行本节检查并更新本记录。

2026-10-09 已取得服务器公信 HTTPS、本机/网关/后端网络命名空间严格 TLS、六个长期服务运行和迁移退出 0 的证据。维护工作区的 `storage-acceptance.json` 记录私有桶、加密、版本化、最小权限及签名/匿名下载边界通过；`first-login-result.json` 记录真实滑块首次登录、管理员角色、安全 Cookie、强制改密及前后端拒绝绕过通过，且没有修改密码或业务数据。前者明确 `throughSshTunnel=true`，后者明确 `transport=ssh-socks`。`gateway-result.json` 的 13 项检查通过，并确认实际运行 JAR 哈希相同；其传输方式为 `SERVER_PUBLIC_IP_LOOPBACK`。

`backup-result.json` 记录完整备份与真实隔离库 V28 恢复、核心表、三份卷及密钥/systemd 配置归档核验通过。隔离库已清理，没有覆盖业务卷，备份后服务恢复且迁移任务未重新启动。加密包 SHA-256 为 `b47a6572582a8e34474690547015dfde6c79c7d1836032c98aacd14956fa4132`；该结果不代表已经做过完整异机服务恢复。

公网 443 直连仍超时，需管理员核查云安全组及实例防火墙，不能把回环或 SSH 隧道检查表述为外网直连验收通过。临时密码仍待账号持有人首次更换，改密后的业务流程尚未操作，不能声称部署整体全部验收完成。这些运行结果也不改变本文对受影响库版本和透明日志验证限制的说明。
