import divisions from "../data/regions/china-divisions.json";

export interface RegionOption {
  [key: string]: unknown;
  value: string;
  label: string;
  children?: RegionOption[];
}

// 从固定的本地区划快照建立联动树；直辖市、省直管区县直接挂在省下，不虚构市级节点。
const nodes = new Map<string, RegionOption>(Object.entries(divisions).map(([value, label]) => [value, { value, label }]));
export const regionOptions: RegionOption[] = [];
for (const [code, node] of nodes) {
  if (code.endsWith("0000")) {
    regionOptions.push(node);
  } else {
    const cityCode = `${code.slice(0, 4)}00`;
    const parent = nodes.get(cityCode === code ? `${code.slice(0, 2)}0000` : cityCode) ?? nodes.get(`${code.slice(0, 2)}0000`);
    if (parent) (parent.children ??= []).push(node);
  }
}

const pathsByCode = new Map<string, string[]>();
const pathsByText = new Map<string, string[] | null>();
const textKey = (value: string) => value.trim().replace(/[\s/／>＞]+/g, "");

// 只有唯一名称才能映射旧的自由文本；“朝阳区”等重名地区不得猜测或覆盖。
function indexRegions(options: RegionOption[], ancestors: string[] = [], labels: string[] = []) {
  for (const option of options) {
    const path = [...ancestors, option.value];
    const names = [...labels, option.label];
    pathsByCode.set(option.value, path);
    for (const text of new Set([names.join(""), option.label])) {
      const key = textKey(text);
      if (pathsByText.has(key)) pathsByText.set(key, null);
      else pathsByText.set(key, path);
    }
    if (option.children) indexRegions(option.children, path, names);
  }
}
indexRegions(regionOptions);

/** 识别完整路径或唯一旧地名，仅用于回显；不因组件挂载自动改写原值。 */
export function regionPathForValue(value: string): string[] | null {
  return pathsByText.get(textKey(value)) ?? null;
}

/** 校验父子关系后生成中文完整路径，业务字段不暴露或依赖第三方区划编码。 */
export function formatRegionPath(path: string[]): string {
  if (!path.length) return "";
  const actual = pathsByCode.get(path[path.length - 1]!);
  if (!actual || actual.length !== path.length || actual.some((code, index) => code !== path[index])) return "";
  return path.map(code => nodes.get(code)!.label).join(" / ");
}

/** 导入等前端入口可规范已知地区；无法唯一识别的历史文字仍保留，不将其变成空值。 */
export function normalizeRegionValue(value: string): string {
  const path = regionPathForValue(value);
  return path ? formatRegionPath(path) : value.trim();
}
