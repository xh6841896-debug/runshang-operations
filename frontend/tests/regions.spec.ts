import { describe, expect, it } from "vitest";
import divisions from "../src/data/regions/china-divisions.json";
import { formatRegionPath, normalizeRegionValue, regionOptions, regionPathForValue, type RegionOption } from "../src/utils/regions";

// 检查整份快照都可在树中访问，避免遗漏直辖市、省直管县或港澳台等特殊层级。
describe("地区数据与历史文字兼容", () => {
  it("完整覆盖数据快照且父子路径均可回显", () => {
    const found: string[] = [];
    function visit(options: RegionOption[], parent: string[] = []) {
      for (const option of options) {
        const path = [...parent, option.value];
        found.push(option.value);
        expect(regionPathForValue(formatRegionPath(path))).toEqual(path);
        if (option.children) visit(option.children, path);
      }
    }
    visit(regionOptions);
    expect(regionOptions).toHaveLength(34);
    expect(found.sort()).toEqual(Object.keys(divisions).sort());
  });

  it("支持省、市、区县及无虚构中间层级的地区", () => {
    expect(formatRegionPath(["350000"])).toBe("福建省");
    expect(formatRegionPath(["350000", "350100"])).toBe("福建省 / 福州市");
    expect(formatRegionPath(["350000", "350100", "350102"])).toBe("福建省 / 福州市 / 鼓楼区");
    expect(formatRegionPath(["110000", "110101"])).toBe("北京市 / 东城区");
    expect(formatRegionPath(["420000", "429004"])).toBe("湖北省 / 仙桃市");
    expect(formatRegionPath(["810000", "810101"])).toBe("香港特别行政区 / 中西区");
  });

  it("仅规范可唯一识别的文字，不猜测重名或未知地区", () => {
    expect(normalizeRegionValue("福建省／福州市／鼓楼区")).toBe("福建省 / 福州市 / 鼓楼区");
    expect(normalizeRegionValue("福州市")).toBe("福建省 / 福州市");
    expect(normalizeRegionValue("朝阳区")).toBe("朝阳区");
    expect(normalizeRegionValue("自定义服务区域")).toBe("自定义服务区域");
    expect(normalizeRegionValue("")).toBe("");
  });

  it("拒绝跨省拼接或未收录的编码路径", () => {
    expect(formatRegionPath(["110000", "350100", "350102"])).toBe("");
    expect(formatRegionPath(["missing"])).toBe("");
  });
});
