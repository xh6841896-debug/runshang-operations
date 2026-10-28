
import { dateLocale } from "../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。
/** 清单仅由当前已授权读取的行生成，不另取隐藏字段；防止文本被表格软件当作公式执行。 */
export function tableCsv(headers: string[], rows: unknown[][], metadata?: { generatedAt: string; filters: string; range: string }) {
  const cell = (value: unknown) => {
    let text = value == null ? "" : String(value);
    if (/^[\s\uFEFF]*[=+\-@\t\r]/u.test(text) || /^[\t\r]/u.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const information = metadata ? [["生成时间", metadata.generatedAt], ["筛选条件", metadata.filters], ["数据口径", metadata.range], []] : [];
  return "\uFEFF" + [...information, headers, ...rows].map(row => row.map(cell).join(",")).join("\r\n");
}
export function downloadTableCsv(name: string, headers: string[], rows: unknown[][], context: { filters: string; range: string }) {
  const generatedAt = new Date().toLocaleString(dateLocale(), { timeZone: "Asia/Shanghai", hour12: false });
  const url = URL.createObjectURL(new Blob([tableCsv(headers, rows, { ...context, generatedAt })], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = `${name}.csv`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
