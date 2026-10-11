import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest, ApiError } from "../src/api/http";
import ResourceFilesDialog from "../src/components/projects/ResourceFilesDialog.vue";

vi.mock("../src/api/http", async original => ({ ...await original<typeof import("../src/api/http")>(), apiRequest: vi.fn() }));

/** 文件大小和扫描拒绝应紧邻文件输入展示，并保留原文件供用户核查或替换。 */
describe("资源文件上传错误定位", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiRequest).mockImplementation(async (path, options) => {
      if (path === "/resource-files/policy") return { available: true, maxBytes: 1024, maxImagePixels: 20_000_000, extensions: ["pdf", "png"] };
      if (options?.method === "POST") throw new ApiError(400, "FILE_REJECTED", "图片尺寸为 10000 × 3000（3000 万像素），超过 2000 万像素限制，请缩小图片尺寸后重试");
      return [];
    });
  });
  async function create() {
    const wrapper = mount(ResourceFilesDialog, { props: { resourceId: "resource-a", canEdit: true }, global: { stubs: { ElDialog: { template: "<div><slot /></div>" } } } });
    await flushPromises(); return wrapper;
  }
  async function choose(wrapper: Awaited<ReturnType<typeof create>>, file: File) {
    const input = wrapper.get<HTMLInputElement>('input[type="file"]');
    Object.defineProperty(input.element, "files", { configurable: true, value: [file] });
    await input.trigger("change");
  }
  it("选择超大文件时在文件输入下展示容量限制并标红", async () => {
    const wrapper = await create();
    await choose(wrapper, new File([new Uint8Array(2048)], "report.pdf", { type: "application/pdf" }));
    expect(wrapper.get('input[type="file"]').attributes("aria-invalid")).toBe("true");
    expect(wrapper.get(".file-drop [role=alert]").text()).toContain("限制");
    expect(wrapper.find(".identity-error").exists()).toBe(false);
    await choose(wrapper, new File(["%PDF-1.4"], "small.pdf", { type: "application/pdf" }));
    expect(wrapper.get('input[type="file"]').attributes("aria-invalid")).toBe("false");
    expect(wrapper.find(".file-drop [role=alert]").exists()).toBe(false); wrapper.unmount();
  });
  it("服务端扫描拒绝留在文件输入处，保留已选文件且可重试", async () => {
    const wrapper = await create();
    await choose(wrapper, new File(["%PDF-1.4"], "small.pdf", { type: "application/pdf" }));
    await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(wrapper.get(".file-drop [role=alert]").text()).toContain("10000 × 3000");
    expect(wrapper.get('input[type="file"]').attributes("aria-invalid")).toBe("true");
    expect(wrapper.get('input[maxlength="160"]').element).toHaveProperty("value", "small.pdf");
    expect(wrapper.get('button[type="submit"],button.primary-action').attributes("disabled")).toBeUndefined();
    expect(wrapper.find(".identity-error").exists()).toBe(false); wrapper.unmount();
  });

  it("资料名称为空时在该输入框下提示，修改后清除红框", async () => {
    const wrapper = await create();
    await choose(wrapper, new File(["%PDF-1.4"], "small.pdf", { type: "application/pdf" }));
    const name = wrapper.get('input[name="name"]');
    await name.setValue(""); await name.trigger("invalid"); await flushPromises();
    expect(name.attributes("aria-invalid")).toBe("true");
    expect(wrapper.get(".field-error-message").text()).toBe("请填写此项");
    expect(wrapper.find(".file-drop [role=alert]").exists()).toBe(false);
    await name.setValue("项目资料"); await flushPromises();
    expect(name.attributes("aria-invalid")).toBeUndefined();
    expect(wrapper.find(".field-error-message").exists()).toBe(false); wrapper.unmount();
  });

  it("服务端元数据错误定位资料名称，不将其标成文件扫描失败", async () => {
    const wrapper = await create();
    await choose(wrapper, new File(["%PDF-1.4"], "small.pdf", { type: "application/pdf" }));
    vi.mocked(apiRequest).mockRejectedValueOnce(new ApiError(400, "VALIDATION_FAILED", "请检查输入内容", undefined, { name: "资料名称不能超过 160 个字符" }));
    await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(wrapper.get('input[name="name"]').attributes("aria-invalid")).toBe("true");
    expect(wrapper.get(".field-error-message").text()).toBe("资料名称不能超过 160 个字符");
    expect(wrapper.get('input[type="file"]').attributes("aria-invalid")).toBe("false");
    expect(wrapper.find(".file-drop [role=alert]").exists()).toBe(false);
    expect(wrapper.find(".identity-error").exists()).toBe(false); wrapper.unmount();
  });
});
