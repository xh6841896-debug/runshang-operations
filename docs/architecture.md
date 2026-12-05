# 架构与取舍

[返回项目首页](../README.md)

我把系统组织成一个 Vue 客户端和一个 Spring Boot 应用。项目、活动、资源、材料共享 PostgreSQL，按业务职责划分模块。跨模块写入依赖数据库事务，部署与排查也围绕这一套应用进行。

## 运行拓扑

```mermaid
flowchart TB
    U[浏览器 · Vue 3 / TypeScript] --> G[Caddy · HTTPS 与静态资源]
    G --> A[Spring Boot API]
    A --> P[(PostgreSQL · 业务 / 审计)]
    A --> R[(Redis · 会话 / 登录限流)]
    A --> V[ClamAV · 文件扫描]
    A --> S[私有 S3 兼容存储]
    A -. 鉴权后签发短期地址 .-> U
    U -. 签名下载 .-> S
```

基础开发模式由 Vite 代理 API，可先只启动 PostgreSQL 与 Redis。预发布和服务器配置使用 HTTPS 网关，并接入文件扫描与对象存储。两种环境的入口和信任配置分别维护，见 [deploy](../deploy)。

## 模块与数据归属

| 模块 | 职责 | 阅读入口 |
| --- | --- | --- |
| `identity` | 员工、部门、角色、登录、会话和授权范围 | [SessionSecurityFilter](../backend/src/main/java/com/runshang/ops/identity/security/SessionSecurityFilter.java)、[ProjectDirectory](../backend/src/main/java/com/runshang/ops/identity/management/ProjectDirectory.java) |
| `project` | 项目生命周期、活动执行、资源、材料和项目审计 | [ProjectService](../backend/src/main/java/com/runshang/ops/project/ProjectService.java)、[ProjectAudit](../backend/src/main/java/com/runshang/ops/project/ProjectAudit.java) |
| `audit` | 登录日志、通用审计记录与切面 | [AuditService](../backend/src/main/java/com/runshang/ops/audit/application/AuditService.java) |
| `common` | 统一响应、异常、请求编号和可信代理处理 | [common](../backend/src/main/java/com/runshang/ops/common) |
| `deployment` | 部署安全配置检查 | [deployment](../backend/src/main/java/com/runshang/ops/deployment) |

JPA 负责部分身份数据访问，项目模块使用 `JdbcTemplate` 表达业务查询与锁。Flyway 是数据库结构演进的入口，Hibernate 配置为 `validate`，不会在应用启动时自行改表。

## 并发写入

项目写入先锁定项目行，再读取当前状态、检查权限和修订号。客户端提交自己读到的 `revision`，服务端只接受当前版本；成功后递增修订号，并提交相应审计。

```mermaid
sequenceDiagram
    participant A as 使用者 A
    participant B as 使用者 B
    participant API as 项目服务
    participant DB as PostgreSQL
    A->>API: 保存，revision = 7
    API->>DB: 行锁、授权与修订校验
    DB-->>API: 当前 revision = 7
    API->>DB: 写入业务与审计，revision = 8
    API-->>A: 保存成功
    B->>API: 保存旧表单，revision = 7
    API->>DB: 行锁、授权与修订校验
    DB-->>API: 当前 revision = 8
    API-->>B: 409 REVISION_CONFLICT
```

示例中的数字仅说明修订流程。实际实现见 [ProjectService](../backend/src/main/java/com/runshang/ops/project/ProjectService.java) 与 [TemplateCatalogService.revision](../backend/src/main/java/com/runshang/ops/project/TemplateCatalogService.java)。共享资源写入在目录锁下校验修订号，见 [ResourceService](../backend/src/main/java/com/runshang/ops/project/ResourceService.java)。

项目和资源列表在进入页面、查询、翻页或本页保存后重新请求数据。当前没有为这些列表配置跨浏览器实时推送；另一台电脑重新查询或刷新后读取服务端的最新结果。多个终端共用同一部署的数据，独立部署的数据库各自保存数据。

## 配置快照与历史记录

创建项目时，把类型规则或已发布模板写入项目快照。管理员随后调整类型，只影响之后创建的项目。企业、讲师等资源关联到项目时也保存使用快照，保留当时的业务信息。

[ProjectAudit](../backend/src/main/java/com/runshang/ops/project/ProjectAudit.java) 要求已有业务事务，项目相关变更与审计共同提交。审计包含操作者、部门、项目、请求编号及脱敏后的前后数据；OpenID、个人令牌、存储对象键和签名地址不会照搬到审计中。

通用 [AuditService](../backend/src/main/java/com/runshang/ops/audit/application/AuditService.java) 使用独立事务。修改某项操作时，需要确认调用的是哪条审计路径，不能把不同事务语义当作同一种行为。

## 登录与权限变化

浏览器使用不透明会话 Cookie，会话状态保存在 Redis。已登录请求经过 `SessionSecurityFilter`，检查员工账号是否仍有效、当前 `securityVersion` 是否与登录时一致。账号安全状态改变后，旧会话在后续请求中被拒绝。

角色权限负责操作资格，项目范围负责具体数据的可见性和可写性。临时密码会话只能查询自身、改密和退出，业务 API 会拒绝其写入。前端路由与菜单根据权限显示入口，服务端继续执行完整校验。

同一账号允许多个终端保持会话；实际多人协作应使用各自的员工账号，审计才能区分操作者。普通退出结束当前会话，安全版本撤销覆盖旧版本会话。

## 文件处理

文件服务默认关闭。启用前须配置支持格式、容量、扫描器及私有桶，处理流程集中在 [FileSafety](../backend/src/main/java/com/runshang/ops/project/files/FileSafety.java)、[PrivateObjectStore](../backend/src/main/java/com/runshang/ops/project/files/PrivateObjectStore.java) 和 [MaterialFileService](../backend/src/main/java/com/runshang/ops/project/MaterialFileService.java)。

1. 检查文件名、扩展名、文件头、容量及 Office 容器结构。
2. 调用 ClamAV 扫描；感染、超时或服务不可用时拒绝接收。
3. 对 PNG/JPEG 重新编码并复扫，移除原始图片元数据。
4. 写入私有存储；提交文件版本引用前，再检查项目状态、权限和修订。
5. 下载时重新鉴权，签发受限时长的地址，默认有效期为 60 秒。

扫描和远程存储操作放在数据库事务外，避免长时间占锁。权限复核负责覆盖这段间隔中的状态变化；引用未提交的对象不能通过业务下载入口访问。

普通材料上传允许在 multipart 表单中传入可选的 `uploadRequestId`（UUID）。浏览器按上传队列条目生成并在重试时保留，同一上传者对同一材料重试可取回已经生成的文件版本。服务器先复核当前上传权限，再查询回执，新提交继续核对修订号。省略该字段的调用方沿用原有修订检查。

## 部署边界

运行账号与迁移账号分开。业务进程使用受限数据库身份，结构迁移由单独的迁移身份执行。正式 Compose 将后端和数据服务留在内部网络，由 Caddy 提供入口；可信代理配置用于限制转发头的来源。

本机预发布、服务器试用和正式模板各有独立配置。镜像摘要、实际配置、备份及恢复核验共同确定一次发布，Git 分支名本身不能证明正在运行的版本。验证步骤见[测试与发布](verification.md)。
