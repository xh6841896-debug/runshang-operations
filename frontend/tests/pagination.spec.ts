import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { readArrayPage, readPage } from "../src/api/pagination";
import PaginationControl from "../src/components/PaginationControl.vue";

/** 验证显示页跨越既有服务端边界时不漏条、不重复，最后一页不会额外取空页。 */
describe("分页范围转换", () => {
  const rows = Array.from({ length: 63 }, (_, index) => index);
  function reader() { return vi.fn(async (page: number) => ({ items: rows.slice(page * 25, (page + 1) * 25), total: rows.length, page })); }
  it("跨服务端边界读取第二个20条显示页", async () => {
    const read = reader();
    expect(await readPage(read, 1, 20)).toEqual({ items: rows.slice(20, 40), total: 63, page: 1 });
    expect(read.mock.calls.map(call => call[0])).toEqual([0, 1]);
  });
  it("50条显示页最后仅返回剩余13条", async () => {
    const read = reader();
    expect((await readPage(read, 1, 50)).items).toEqual(rows.slice(50));
    expect(read).toHaveBeenCalledTimes(1);
  });
  it("空数据不继续请求其他服务端页", async () => {
    const read = vi.fn(async (page: number) => ({ items: [], total: 0, page }));
    expect((await readPage(read, 0, 100)).items).toEqual([]);
    expect(read).toHaveBeenCalledTimes(1);
  });
});

/** 控件调整条数必须回到首页，最后一页和加载过程禁止越界翻页。 */
describe("分页控件", () => {
  it("20条数据默认10条时可以翻到第二页", async () => {
    const wrapper = mount(PaginationControl, { props: { page: 0, pageSize: 10, total: 20 } });
    const buttons = wrapper.findAll("button");
    expect(buttons[0]!.attributes("disabled")).toBeDefined();
    await buttons[1]!.trigger("click");
    expect(wrapper.emitted("change")).toEqual([[1, 10]]);
    await wrapper.setProps({ page: 1 });
    expect(wrapper.findAll("button")[1]!.attributes("disabled")).toBeDefined();
    await wrapper.find("select").setValue("20");
    expect(wrapper.emitted("change")?.[1]).toEqual([0, 20]);
  });
});

// 固定服务端页边界上的预读只用于判断下一页，不会出现在当前显示页。
describe("无总数接口分页", () => {
  for (const total of [0, 10, 25, 26, 50, 63]) {
    it(`完整浏览 ${total} 条记录无空页和重复`, async () => {
      const rows = Array.from({ length: total }, (_, index) => index), seen: number[] = [];
      let page = 0, next = true;
      while (next) {
        const result = await readArrayPage(async index => rows.slice(index * 25, (index + 1) * 25), page++, 10);
        seen.push(...result.items); next = result.hasNext;
        expect(page).toBeLessThanOrEqual(Math.max(1, Math.ceil(total / 10)));
      }
      expect(seen).toEqual(rows);
    });
  }
  it("审计50条服务端页转换100条显示页并预读", async () => {
    const rows = Array.from({ length: 101 }, (_, index) => index);
    const first = await readArrayPage(async index => rows.slice(index * 50, (index + 1) * 50), 0, 100, 50);
    expect(first.items).toEqual(rows.slice(0, 100)); expect(first.hasNext).toBe(true);
    const last = await readArrayPage(async index => rows.slice(index * 50, (index + 1) * 50), 1, 100, 50);
    expect(last.items).toEqual([100]); expect(last.hasNext).toBe(false);
  });
  it("无总数控件遵循真实下一页结果且加载时禁用", async () => {
    const wrapper = mount(PaginationControl, { props: { page: 1, pageSize: 10, hasNext: false } });
    expect(wrapper.text()).not.toContain("共");
    expect(wrapper.findAll("button")[1]!.attributes("disabled")).toBeDefined();
    await wrapper.setProps({ hasNext: true, busy: true });
    expect(wrapper.findAll("button").every(button => button.attributes("disabled") !== undefined)).toBe(true);
  });
});
