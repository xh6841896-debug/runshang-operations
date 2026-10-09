# IP 线上试用：Spring MVC 两项扫描告警的影响判定

核验日期：2026-10-09。本记录只解释 CVE-2026-47884、CVE-2026-47890 在当前构建与部署中的触发条件，不代替其他漏洞检查、HTTPS 验收或备份恢复验证。

## 判定范围与结论

本次待部署产物为仓库上级 `local-runtime-4916cb8/server-106.55.4.200/package/artifacts/app.jar`，SHA-256：

```text
84ba269636630bd507164a1321e5b1e2297dbbbba46aea2eeec65180610f857a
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

- 源码与编译产物均有 **28 个 `@RestController`**；未定义普通 `@Controller` 业务视图控制器。示例：`backend/src/main/java/com/runshang/ops/project/ProjectController.java:12` 声明 REST 控制器，`:13` 固定 `/api/v1/projects` 路由，`:18` 至 `:27` 返回 `ApiResponse`。
- 统一响应由 `backend/src/main/java/com/runshang/ops/common/api/ApiResponse.java:9` 定义；异常处理器 `backend/src/main/java/com/runshang/ops/common/exception/GlobalExceptionHandler.java:19` 使用 `@RestControllerAdvice`，`:126` 明确按 JSON 返回框架错误。它不返回样式表或视图名称。
- 已检查非普通 JSON 的接口：`ProjectExportController.java:13` 至 `:15` 返回 XLSX 字节附件；`MaterialArchiveController.java:13` 至 `:15` 返回 ZIP 字节附件；`ParticipantController.java:45` 用 `ResponseEntity<Void>` 返回 303 和 Location，`:46` 仍返回 JSON。以上文件均位于 `backend/src/main/java/com/runshang/ops/project/`，均未使用 SSE 或视图渲染。
- `backend/pom.xml:55` 使用 Servlet REST 的 `spring-boot-starter-web`。待部署 JAR 不含 Jasper、Thymeleaf、FreeMarker 或 Spring WebFlux 依赖。不存在这些依赖只是辅助证据；核心证据仍是路由、返回类型及编译应用类未调用公告涉及的功能。
- 全部应用源码和编译类未引用 `XsltView`、`XsltViewResolver`、`ViewResolver`、`ModelAndView`、`SseEmitter`、`ResponseBodyEmitter`、`FragmentsRendering`、`StreamingResponseBody`、`text/event-stream`、`TEXT_EVENT_STREAM`；未定义 `addViewControllers` 或业务 `/**` 视图路由。框架安全配置中的 `/**` 权限匹配规则不属于视图路由。
- JAR 的 `BOOT-INF/classes` 没有 HTML、JSP、XSL、XSLT 文件，没有 `static`、`public`、`templates`、`webapp` 目录下的资源。这个检查针对编译产物，不只依赖仓库文本检索。
- `deploy/server-trial/Caddyfile:32` 至 `:34` 仅将 `/api`、`/api/*` 转发给后端；`:49` 使用 `/srv` 提供前端文件，`:58` 在网关执行 SPA 回退。Caddy 的 `try_files` 不会建立 Spring 的 `XsltView` 或 SSE 视图路由。
- `deploy/server-trial/compose.yml:64` 启用 `production`；`:77`、`:78` 显式关闭文件与微信能力。后端不发布宿主机端口。关闭这两个可选服务并不是上述 CVE 判定的理由。

## 产物检查复现方法

下面命令只读取 JAR，不解包到工作目录，不输出配置或密钥。使用 Python 3，在仓库根目录执行，并把第一个参数替换为本轮实际构建 JAR 路径：

```bash
python - "/path/to/package/artifacts/app.jar" <<'PY'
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

## 后续变更与运行记录

若引入 XSLT 视图、通配视图路由、服务端模板、SSE、FragmentsRendering，或修改 JAR、控制器/视图解析器、网关转发范围，必须撤销本次调用路径结论并重新评估。若以后使用受影响功能，应先采用受支持修复版本或取消公告中的危险配置，不能沿用此结论。

最终发布清单应保留原始扫描文件的路径与 SHA-256、镜像 ID/摘要、实际上传 JAR 的 SHA-256，以及这两项告警的逐项判定引用。目标环境的 HTTPS 验收、运行配置、隔离恢复测试由本轮部署记录另行填写；本文件不预先声称这些验收已通过。若最终清单中的 JAR 哈希不同，应重新运行本节检查并更新本记录。
