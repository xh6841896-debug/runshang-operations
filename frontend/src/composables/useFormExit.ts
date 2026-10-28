
import { translateUi } from "../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。
import { ElMessageBox } from "element-plus";
/** 仅在输入确实改变时提醒离开；内容只留在当前组件内，不把业务草稿写入浏览器存储。 */
export function useFormExit(value: () => unknown, close: () => void) {
  let baseline = JSON.stringify(value()), asking = false;
  function reset() { baseline = JSON.stringify(value()); }
  async function requestClose() {
    if (asking) return false;
    if (baseline !== JSON.stringify(value())) {
      asking = true;
      try { await ElMessageBox.confirm(translateUi("有尚未保存的内容，确定放弃吗？"), translateUi("放弃修改"), { confirmButtonText: translateUi("放弃修改"), cancelButtonText: translateUi("继续填写"), type: "warning" }); }
      catch { return false; }
      finally { asking = false; }
    }
    close(); return true;
  }
  return { requestClose, reset };
}
