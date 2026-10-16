import { expect, test, type Page, type TestInfo } from "@playwright/test";

// 全站设计验收使用独立、只读业务夹具；任何未授权的写请求都拒绝，避免触碰真实员工和项目。
const stamp = "2026-10-16T02:00:00Z";
const user = { id: "taste-employee", username: "taste-review", displayName: "林晓岚", departmentId: "taste-dept", roles: ["SYSTEM_ADMIN"], permissions: ["workspace:view", "project:read", "project:manage", "resource:read", "resource:manage", "template:manage", "identity:manage", "audit:read", "race:read", "race:manage"], passwordChangeRequired: false, mfaRequired: false };
const modules = ["activities", "lecturers", "roster", "attendance", "evaluation"];
const definition = { modules, stages: [], milestones: [], tasks: [], indicators: [], materials: [], executionTypes: [], confirmationRole: "DEPARTMENT_MANAGER" };
const projectType = { id: "taste-type", code: "TRAINING", name: "企业培训", description: "产业交流与企业培训项目", status: "ACTIVE", sortOrder: 0, revision: 1, modules, confirmationRole: "DEPARTMENT_MANAGER" };
const member = { id: "taste-member", employeeId: user.id, displayName: user.displayName, departmentName: "项目运营部", employeeStatus: "ACTIVE", responsibility: "MANAGER", duties: "统筹项目实施与材料归档", joinedAt: stamp, leftAt: null };
const project = { id: "taste-project", code: "RS-2026-027", name: "福建数字贸易企业服务与人才培训", typeId: projectType.id, departmentId: user.departmentId, departmentName: "项目运营部", managerId: user.id, managerName: user.displayName, serviceUnit: "福建数字贸易促进中心", region: "福州", targetAudience: "跨境电商与数字服务企业", objective: "开展业务培训、企业交流及项目成果归档。", startDate: "2026-10-12T09:00", endDate: "2026-11-06T17:00", status: "ACTIVE", revision: 3, executionInitialized: true, enabledModules: modules, taskTotal: 7, taskCompleted: 3, progress: 43, canManage: true, members: [member], confirmerId: user.id, confirmerName: user.displayName, confirmedBy: user.id, confirmedAt: stamp, createdAt: stamp, updatedAt: stamp, snapshot: { source: "TYPE", typeId: projectType.id, typeCode: projectType.code, typeName: projectType.name, description: projectType.description, definition } };
const work = { id: "taste-task", projectId: project.id, kind: "TASK", name: "核对参会企业与活动交付材料", content: "确认企业名单、会务安排与课程资料。", ownerId: user.id, ownerName: user.displayName, collaboratorIds: [], collaboratorNames: "", priority: "NORMAL", startDate: "2026-10-16", dueDate: "2026-10-22", stageId: null, executionId: null, activityId: "taste-activity", enterpriseId: null, materialId: null, activityName: "数字贸易业务专题培训", enterpriseName: null, materialName: null, status: "IN_PROGRESS", progress: 40, result: "已完成首轮核对", revision: 1, updatedAt: stamp, overdue: false, dueSoon: false, canExecute: true };
const activity = { id: "taste-activity", name: "数字贸易业务专题培训", kind: "集中培训", delivery_mode: "OFFLINE", starts_at: "2026-10-22T01:00:00Z", ends_at: "2026-10-22T09:00:00Z", region: "福州", capacity: 80, roster_deadline: "2026-10-20T09:00:00Z", venue_id: null, venue_details: "海峡国际交流中心", logistics: "签到与会务安排", meeting_url: "", status: "PLANNED", result: "", revision: 1 };
const profile = { contact: "陈静", phone: "13800001027", address: "福州市台江区", industry: "数字贸易服务", businessStatus: "企业数字化与跨境业务服务", expertise: "", organization: "", resourceType: "", capacity: 0, facilities: "", logistics: "", notes: "" };
const resource = { id: "taste-resource", kind: "ENTERPRISE", name: "福建海峡数字贸易有限公司", region: "福州", creditCode: "", profile, status: "ACTIVE", revision: 1, coverId: null };
const identity = { departments: [{ id: user.departmentId, code: "OPS", name: "项目运营部", parentId: null, managerEmployeeId: user.id, status: "ACTIVE", sortOrder: 0, revision: 1 }], employees: [{ id: user.id, username: user.username, displayName: user.displayName, departmentId: user.departmentId, roleIds: ["taste-role"], status: "ACTIVE", revision: 1, passwordChangeRequired: false, mfaEnrolled: true }], roles: [{ id: "taste-role", code: "SYSTEM_ADMIN", name: "系统管理员", description: "组织与系统配置维护", systemRole: true, importantRole: true, status: "ACTIVE", revision: 1, permissionIds: ["taste-permission"] }], permissions: [{ id: "taste-permission", code: "identity:manage", description: "组织与权限管理" }] };
const audit = { id: "taste-audit", action: "EMPLOYEE_UPDATE", resourceType: "employee", resourceId: user.id, actorName: user.displayName, reason: "核对部门与账号资料", requestId: "taste-audit-request", beforeData: JSON.stringify({ displayName: "林晓岚", revision: 0 }), afterData: JSON.stringify({ displayName: "林晓岚", revision: 1 }), occurredAt: stamp };
const race = { id: "taste-race", name: "数字贸易业务知识竞赛", projectId: project.id, projectName: project.name, revision: 1, canManage: true, updatedAt: stamp, state: { phase: "ROUND2", teams: ["海峡先锋", "闽江竞锋", "丝路领航", "远航通关", "榕城奋进", "同心致远"].map((name, index) => ({ no: index + 1, name, round2Score: 60 - index * 10, round3Score: 0 })), finalists: [], finishers: [], leftBackground: null, rightBackground: null, reducedMotion: true } };
const envelope = (data: unknown) => ({ code: "OK", message: "成功", data, requestId: "taste-design-review", timestamp: stamp });
const paged = (items: unknown[]) => ({ items, total: items.length, page: 0 });

/** 明确区分数组与分页契约，未列出的请求直接报错，避免宽泛桩掩盖页面数据问题。 */
async function prepare(page: Page) {
  const unknown: string[] = [], writes: string[] = [];
  await page.addInitScript(id => localStorage.setItem("runshang.workspace-widgets.v1:" + id, JSON.stringify({ weather: false, calendar: true, updates: true })), user.id);
  await page.route("**/api/v1/**", route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    const reply = (data: unknown) => route.fulfill({ json: envelope(data) });
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) { writes.push(request.method() + " " + path); return route.fulfill({ status: 405, json: { code: "TEST_READ_ONLY", message: "设计验收仅允许只读操作" } }); }
    if (path.endsWith("/auth/me")) return reply(user);
    if (path.endsWith("/auth/csrf")) return reply({ headerName: "X-XSRF-TOKEN", token: "taste-test-csrf" });
    if (path === "/api/v1/projects") return reply(paged([project]));
    if (path.endsWith("/projects/catalog")) return reply({ types: [projectType], versions: [] });
    if (path.endsWith("/projects/options")) return reply({ employees: [{ id: user.id, displayName: user.displayName, departmentId: user.departmentId, canManage: true }], departments: identity.departments, administrator: true, employeeId: user.id, departmentId: user.departmentId });
    if (path.endsWith("/projects/notices")) return reply({ counts: [{ status: "IN_PROGRESS", total: 1 }], todos: paged([{ ...work, projectName: project.name, risk: "TODO", read: false }]) });
    if (path.endsWith("/projects/reports")) return reply({ summary: { projects: 1, enterprises: 13, activities: 2, formal_roster: 67, tasks: 7, completed_tasks: 3, materials: 9, completed_materials: 4, indicators: 3, achieved_indicators: 1 }, groups: [] });
    if (path.endsWith("/projects/taste-project")) return reply(project);
    if (path.endsWith("/confirmation") || path.endsWith("/closure")) return reply({ canConfirm: false, confirmers: [{ id: user.id, displayName: user.displayName }], eligibleEmployees: [], risks: [] });
    if (path.endsWith("/execution-overview")) return reply({ counts: [{ kind: "TASK", total: 7, completed: 3 }], risks: paged([]) });
    if (path.endsWith("/work-options")) return reply({ stages: [], executions: [], activities: [activity], materials: [] });
    if (path.endsWith("/work")) return reply(paged(url.searchParams.get("kind") === "TASK" ? [work] : []));
    if (path.endsWith("/activities")) return reply([activity]);
    if (path.endsWith("/activities/taste-activity")) return reply({ agenda: [], resources: [], materials: [] });
    if (path.endsWith("/materials")) return reply(paged([]));
    if (path.endsWith("/material-categories")) return reply([{ id: "taste-category", name: "过程记录", status: "ACTIVE", sortOrder: 0, revision: 1 }]);
    if (path.endsWith("/indicators")) return reply(paged([{ id: "taste-indicator", name: "培训参与人次", unit: "人次", target: 80, actual: 67, calculation: "按实际出席名单统计", explanation: "首场完成签到核对", revision: 1 }]));
    if (path.endsWith("/communications") || path.endsWith("/resource-usages")) return reply([]);
    if (path.endsWith("/admin/identity")) return reply(identity);
    if (path.endsWith("/admin/identity/audit")) return reply([audit]);
    if (path.endsWith("/audit")) return reply(paged([{ ...audit, action: "PROJECT_UPDATE", beforeData: { revision: 2 }, afterData: { revision: 3 } }]));
    if (path.endsWith("/admin/project-templates")) return reply({ types: [projectType], templates: [] });
    if (path === "/api/v1/resources") return reply(paged([{ ...resource, kind: url.searchParams.get("kind") || resource.kind }]));
    if (path.startsWith("/api/v1/resources/") && (path.endsWith("/files") || path.endsWith("/history"))) return reply([]);
    if (path.endsWith("/recycle-bin")) return reply(paged([{ id: "taste-recycled", name: "已取消的秋季企业走访项目", code: "RS-2026-019", revision: 1, status: "CANCELLED", deletedAt: stamp, deletedBy: user.displayName }]));
    if (path.endsWith("/races/file-policy")) return reply({ available: false, maxBytes: 10485760, maxImagePixels: 20000000, extensions: ["png", "jpg"] });
    if (path.endsWith("/races")) return reply(paged([race]));
    if (path.endsWith("/races/taste-race")) return reply(race);
    if (path.endsWith("/races/taste-race/history")) return reply([]);
    unknown.push(path); return route.fulfill({ status: 404, json: { code: "TEST_ROUTE_MISSING", message: "测试夹具缺少接口" } });
  });
  return { unknown, writes };
}

/** 先保存失败现场，再报告越界元素；表格内部滚动允许存在，页面根节点不得横向溢出。 */
async function capture(page: Page, info: TestInfo, name: string) {
  await page.screenshot({ path: info.outputPath(name + ".png"), fullPage: true, animations: "disabled" });
  const metrics = await page.evaluate(() => ({ width: innerWidth, page: document.documentElement.scrollWidth, offenders: [...document.querySelectorAll("body *")].filter(element => { const rect = element.getBoundingClientRect(), style = getComputedStyle(element); return style.position !== "fixed" && rect.width > 0 && rect.right > innerWidth + 1 && !element.closest(".identity-table-scroll,.project-module-strip,.project-group-strip,.project-linear-tabs,.race-engine"); }).slice(0, 12).map(element => ({ tag: element.tagName, class: element.className, text: element.textContent?.trim().slice(0, 45), right: Math.round(element.getBoundingClientRect().right) })) }));
  expect.soft(metrics.page, name + " 页面溢出：" + JSON.stringify(metrics.offenders)).toBeLessThanOrEqual(metrics.width + 1);
}

// 三种设备尺寸按同一数据契约遍历全站；截图由 --output 单独收集，不写入默认 test-results。
for (const width of [1440, 768, 390]) test(`全站简约设计在 ${width}px 的页面与操作覆盖`, async ({ page }, info) => {
  test.setTimeout(180000); page.setDefaultTimeout(12000); await page.setViewportSize({ width, height: 1000 }); await page.emulateMedia({ reducedMotion: "reduce" });
  const server = await prepare(page), errors: string[] = [];
  page.on("pageerror", error => { errors.push(error.message); console.error("页面运行错误：" + page.url() + " " + error.message); });
  const scene = async (path: string, title: string, name: string) => {
    await page.goto(path);
    try { await expect(page.getByRole("heading", { name: title, exact: true }).first()).toBeVisible(); }
    catch (cause) { await page.screenshot({ path: info.outputPath(name + "-failed-" + width + ".png"), fullPage: true }); throw new Error(path + " 页面未渲染；运行错误：" + errors.join("；") + "；" + String(cause)); }
    await expect(page.locator("html")).toHaveAttribute("data-appearance", "linear"); await capture(page, info, name + "-" + width);
  };
  await scene("/", "工作台", "dashboard");
  await expect(page.getByText(work.name, { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "新建项目", exact: true }).getByLabel("项目名称", { exact: true })).toBeVisible();
  await capture(page, info, "project-create-" + width); await page.keyboard.press("Escape");
  await scene("/projects", "项目管理", "projects");
  await page.getByRole("button", { name: "卡片视图", exact: true }).click(); await expect(page.getByRole("button", { name: "卡片视图", exact: true })).toHaveAttribute("aria-pressed", "true");
  await capture(page, info, "projects-cards-" + width);
  await scene("/resources", "共享资源", "resources");
  await page.getByRole("button", { name: "查看" + resource.name + "详情", exact: true }).click();
  await expect(page.getByRole("heading", { name: resource.name, exact: true })).toBeVisible(); await capture(page, info, "resource-detail-" + width); await page.keyboard.press("Escape");
  await scene("/projects/taste-project", project.name, "project-detail");
  await page.getByRole("button", { name: "项目更多操作", exact: true }).click(); await expect(page.getByRole("button", { name: "取消项目", exact: true })).toBeVisible(); await page.keyboard.press("Escape");
  await scene("/projects/taste-project?tab=tasks", project.name, "project-tasks");
  await expect(page.getByText(work.name, { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: work.name+'的更多操作', exact: true }).click();
  await page.getByRole("button", { name: "编辑计划", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();await capture(page,info,"task-edit-"+width);await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "新增任务", exact: true }).click(); await expect(page.getByRole("dialog")).toBeVisible(); await capture(page, info, "task-create-" + width); await page.keyboard.press("Escape");
  await scene("/projects/taste-project?tab=activities", project.name, "project-activities");
  await expect(page.getByText(activity.name, { exact: true }).first()).toBeVisible();
  await scene("/projects/taste-project?tab=materials", project.name, "project-materials");
  await expect(page.getByRole("button", { name: "新增材料项", exact: true })).toBeVisible();
  await scene("/projects/taste-project?tab=members", project.name, "project-members");
  await expect(page.getByRole("button", { name: "批量添加成员", exact: true })).toBeVisible();
  for(const [tab,name] of [["indicators","project-indicators"],["stages","project-stages"],["resources","project-resource-snapshots"],["communications","project-communications"]])await scene("/projects/taste-project?tab="+tab,project.name,name!);
  await scene("/settings", "系统设置", "settings");
  await page.getByRole("radio", { name: "经典外观", exact: true }).check(); await expect(page.locator("html")).toHaveAttribute("data-appearance", "classic");
  await capture(page, info, "settings-classic-" + width); await page.getByRole("radio", { name: "简约外观", exact: true }).check();
  await scene("/settings?section=workspace", "系统设置", "settings-workspace");
  await expect(page.getByRole("checkbox", { name: "日程日历", exact: true })).toBeVisible();
  await scene("/settings/security", "系统设置", "settings-security");
  await expect(page.getByLabel("当前密码", { exact: true })).toBeVisible();
  await scene("/admin/identity", "组织与权限", "identity");
  await page.getByRole("button", { name: "新建员工", exact: true }).click(); await expect(page.getByRole("dialog")).toBeVisible(); await capture(page, info, "identity-editor-" + width); await page.keyboard.press("Escape");
  await scene("/templates", "项目类型", "templates");
  await page.getByRole("button", { name: new RegExp("^(编辑类型|编辑" + projectType.name + ")$") }).click(); await expect(page.getByLabel("类型名称", { exact: true })).toHaveValue(projectType.name); await capture(page, info, "type-editor-" + width); await page.keyboard.press("Escape");
  await scene("/audit", "审计记录", "audit");
  await page.getByRole("button", { name: /^查看.*详情$/ }).click(); await expect(page.getByRole("dialog", { name: "操作详情", exact: true })).toBeVisible(); await capture(page, info, "audit-detail-" + width); await page.keyboard.press("Escape");
  await scene("/recycle-bin", "回收站", "recycle-bin"); await page.getByRole("button", { name: "刷新", exact: true }).click(); await expect(page.getByText("已取消的秋季企业走访项目", { exact: true })).toBeVisible();
  await scene("/races", "赛事大屏", "races");
  await page.getByRole("link", { name: "进入控制台", exact: true }).click(); await expect(page.getByRole("heading", { name: race.name, exact: true })).toBeVisible();
  await expect(page.locator(".race-score-row")).toHaveCount(6); await capture(page, info, "race-control-" + width);
  await page.getByRole("button", { name: "场次设置", exact: true }).click(); await expect(page.getByRole("dialog")).toBeVisible(); await capture(page, info, "race-editor-" + width); await page.keyboard.press("Escape");
  const consoleNav=page.getByRole("navigation",{name:"比赛控制分区"});
  for(const [section,name] of [["画面与播放","race-display-preview"],["背景素材","race-backgrounds"],["操作记录","race-history"]]){await consoleNav.getByRole("link",{name:section,exact:true}).click();await capture(page,info,name+"-"+width);}
  expect(errors, "浏览器运行错误").toEqual([]); expect(server.unknown, "缺少明确 API 夹具").toEqual([]); expect(server.writes, "视觉验收不应写业务接口").toEqual([]);
});

/** 同一业务页真实经历等待、失败、恢复为空，确保改版保留明确状态与可操作重试。 */
for (const width of [1440, 768, 390]) test(`共享等待失败与空状态在 ${width}px 可读可恢复`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 1000 }); await page.emulateMedia({ reducedMotion: "reduce" }); await prepare(page);
  let release: (() => void) | undefined; const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/admin/identity", async route => { await pending; return route.fulfill({ status: 503, json: { code: "UNAVAILABLE", message: "服务暂时不可用，请重试。" } }); });
  await page.goto("/admin/identity"); await expect(page.getByRole("heading", { name: "正在读取组织信息", exact: true })).toBeVisible(); await capture(page, info, "state-loading-" + width);
  release?.(); await expect(page.getByRole("heading", { name: "加载失败", exact: true })).toBeVisible(); await capture(page, info, "state-error-" + width);
  await page.route("**/api/v1/admin/identity", route => route.fulfill({ json: envelope({ departments: [], employees: [], roles: [], permissions: [] }) }));
  await page.getByRole("button", { name: "重新加载", exact: true }).click(); await expect(page.getByRole("heading", { name: "暂无符合条件的员工", exact: true })).toBeVisible(); await capture(page, info, "state-empty-" + width);
  await expect(page.getByRole("button", { name: "新建员工", exact: true })).toBeEnabled();
});
