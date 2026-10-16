import { ElMessageBox } from "element-plus";
/** 仅在输入确实改变时提醒离开；内容只留在当前组件内，不把业务草稿写入浏览器存储。 */
export function useFormExit(value: () => unknown, close: () => void) {
  let baseline = JSON.stringify(value()), asking = false;
  function reset() { baseline = JSON.stringify(value()); }
  async function requestClose() {
    if (asking) return;
    if (baseline !== JSON.stringify(value())) {
      asking = true;
      try { await ElMessageBox.confirm("有尚未保存的内容，确定放弃吗？", "放弃修改", { confirmButtonText: "放弃修改", cancelButtonText: "继续填写", type: "warning" }); }
      catch { return; }
      finally { asking = false; }
    }
    close();
  }
  return { requestClose, reset };
}
