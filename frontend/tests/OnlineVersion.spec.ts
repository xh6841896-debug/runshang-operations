import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RegistrationDesignerView from "../src/views/RegistrationDesignerView.vue";
import VenueLayoutView from "../src/views/VenueLayoutView.vue";
import SpreadsheetLayoutButton from "../src/components/online/SpreadsheetLayoutButton.vue";
import RaceScorePanel from "../src/components/races/RaceScorePanel.vue";
import RaceWall from "../src/components/races/RaceWall.vue";
import { d as registrationDefaults } from "../src/modules/registration-field-input.js";
import { shared_Yt as venueDefaults } from "../src/modules/venue-layout-view.js";

// 挂载真实重建组件，只替换传输和用户确认；不读取本机账号、不改动真实报名或比赛数据。
const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  confirm: vi.fn(),
  manage: true,
  params: {} as Record<string, string>,
}));
vi.mock("../src/api/http", async (original) => ({
  ...(await original<typeof import("../src/api/http")>()),
  apiRequest: mocks.request,
}));
vi.mock("../src/stores/auth", () => ({ useAuthStore: () => ({ can: () => mocks.manage }) }));
vi.mock("../src/modules/message-box.js", () => ({ E: { confirm: mocks.confirm } }));
vi.mock("vue-router", async (original) => ({
  ...(await original<typeof import("vue-router")>()),
  useRoute: () => ({ params: mocks.params }),
  onBeforeRouteLeave: vi.fn(),
  onBeforeRouteUpdate: vi.fn(),
}));
const stubs = {
  RouterLink: { template: "<a><slot /></a>" },
  ElDialog: { template: "<div><slot /></div>" },
  VenueThreePreview: true,
};
let wrapper: VueWrapper | undefined;
const button = (text: string) => wrapper!.findAll("button").find((b) => b.text() === text)!;
beforeEach(() => {
  vi.clearAllMocks();
  mocks.manage = true;
  mocks.params = { project: "project-1", activity: "activity-1" };
  mocks.confirm.mockResolvedValue(undefined);
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe("线上新版设计与现场操作", () => {
  function registration(canManage = true) {
    const page = { revision: 3, draft: registrationDefaults(), publishedVersion: 1, history: [] };
    mocks.request.mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === "/registration-page-templates") return [];
      if (path === "/projects/project-1") return { canManage, status: "ACTIVE" };
      if (path === "/projects/project-1/activities") return [{ id: "activity-1", name: "培训活动", status: "PLANNED" }];
      if (path.endsWith("/publish")) return { ...page, revision: 5, publishedVersion: 2 };
      if (options?.method === "PUT")
        return { ...page, revision: 4, draft: JSON.parse(String(options.body)).definition };
      return structuredClone(page);
    });
    wrapper = mount(RegistrationDesignerView, { global: { stubs } });
  }
  it("报名设计保存草稿，再以返回的新修订号发布", async () => {
    registration();
    await flushPromises();
    // 下拉框必须用 select 指令；验证实际用户改变资料分组后，新增字段进入选中的分组。
    const scope = wrapper!.findAll("select").find((s) => s.find('option[value="ENTERPRISE"]').exists())!;
    await scope.setValue("ENTERPRISE");
    await button("＋ 邮箱").trigger("click");
    await button("保存并发布").trigger("click");
    await flushPromises();
    const save = mocks.request.mock.calls.find(([, options]) => options?.method === "PUT")!;
    const payload = JSON.parse(save[1].body);
    expect(payload.revision).toBe(3);
    expect(payload.definition.fields.at(-1)).toMatchObject({ type: "EMAIL", scope: "ENTERPRISE" });
    expect(mocks.request).toHaveBeenCalledWith(
      "/projects/project-1/activities/activity-1/registration-page/publish",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ revision: 4 }) }),
    );
    expect(wrapper!.text()).toContain("已发布 V2");
  });
  it("只读项目不显示保存与发布入口", async () => {
    registration(false);
    await flushPromises();
    expect(wrapper!.findAll("button").some((b) => b.text() === "保存并发布")).toBe(false);
    expect(wrapper!.findAll("fieldset").every((f) => f.attributes("disabled") !== undefined)).toBe(true);
  });
  it("共享场地保存使用读取时的版本，保留物品和底图尺寸", async () => {
    mocks.params = { id: "venue-1" };
    const view = { venueId: "venue-1", venueName: "会议场地", revision: 7, document: venueDefaults(), templates: [] };
    mocks.request.mockResolvedValue(view);
    wrapper = mount(VenueLayoutView, { global: { stubs } });
    await flushPromises();
    await button("添加物品").trigger("click");
    await button("保存场地底图").trigger("click");
    await flushPromises();
    const call = mocks.request.mock.calls.find(([, options]) => options?.method === "PUT")!;
    expect(call[0]).toBe("/resources/venue-1/layout");
    expect(JSON.parse(call[1].body)).toMatchObject({
      revision: 7,
      document: { room: { width: 12, length: 18 }, objects: [{ type: "TABLE" }] },
    });
  });
  it("表格模板沿用账号当前业务类型和修订号，不能隐藏必需列", async () => {
    mocks.request.mockResolvedValue({
      revision: 8,
      fields: ["姓名", "手机号"],
      required: ["姓名"],
      configuration: { rowHeight: 30, headerHeight: 34, columns: [] },
    });
    wrapper = mount(SpreadsheetLayoutButton, { props: { kind: "ROSTER" }, global: { stubs } });
    await button("配置表格模板").trigger("click");
    await flushPromises();
    expect(wrapper!.findAll('input[type="checkbox"]')[0]!.attributes("disabled")).toBeDefined();
    await wrapper!.get("form").trigger("submit");
    await flushPromises();
    const call = mocks.request.mock.calls.find(([, options]) => options?.method === "PUT")!;
    expect(call[0]).toBe("/spreadsheet-layouts/ROSTER");
    expect(JSON.parse(call[1].body)).toMatchObject({
      revision: 8,
      configuration: {
        columns: [
          { key: "姓名", enabled: true },
          { key: "手机号", enabled: true },
        ],
      },
    });
  });
  const state = () => ({
    phase: "ROUND2",
    teams: Array.from({ length: 10 }, (_, i) => ({ no: i + 1, name: `队伍${i + 1}`, round2Score: 0, round3Score: 0 })),
    finalists: [],
    finishers: [],
    leftBackground: null,
    rightBackground: null,
    reducedMotion: false,
  });
  it("加分按队号固定绑定，左右屏在同一快照接收不同背景", async () => {
    const value = state();
    wrapper = mount(RaceScorePanel, { props: { session: { state: value }, disabled: false } });
    await wrapper.get('[data-team="3"] [aria-label$="加30分"]').trigger("click");
    expect(wrapper.emitted("command")?.[0]).toEqual([{ action: "SCORE", teamNo: 3, delta: 30 }]);
    expect(wrapper.find("select").exists()).toBe(false);
    wrapper.unmount();
    wrapper = mount(RaceWall, {
      props: { state: value, name: "竞赛", backgrounds: { left: "left.png", right: "right.png" }, revision: 4 },
    });
    const frame = wrapper.get("iframe").element as HTMLIFrameElement;
    Object.defineProperty(frame, "contentWindow", { value: window });
    const post = vi.spyOn(window, "postMessage").mockImplementation(() => {});
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: window.location.origin,
        source: window,
        data: { type: "race:engine-ready" },
      }),
    );
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "race:snapshot",
        snapshot: expect.objectContaining({
          revision: 4,
          backgrounds: { left: "left.png", right: "right.png" },
          state: expect.objectContaining({ reducedMotion: false }),
        }),
      }),
      window.location.origin,
    );
    post.mockRestore();
  });
});
