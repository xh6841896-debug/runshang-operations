import { translateUi, uiLanguage } from "../locales";
import { nextTick, ref, watch, type ObjectDirective, type Ref } from "vue";
import { ApiError } from "../api/http";

type FieldErrors = Record<string, string>;
interface FormFeedback {
  errors: Ref<FieldErrors>;
  summary: Ref<string>;
  form: HTMLFormElement | null;
  focus: boolean;
  message: (cause: unknown, fallback: string) => string;
}
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const controls = (form: HTMLFormElement) => Array.from(form.querySelectorAll<Control>("input[name],select[name],textarea[name]"));

/** 请求字段名保留完整路径；仅兼容 details 包装和集合控件，避免把重复行错误标在主表字段。 */
function findControl(form: HTMLFormElement, name: string): Control | undefined {
  const fields = controls(form), exact = fields.filter(field => field.name === name);
  if (exact.length === 1 || (exact.length > 1 && exact.every(field => ["checkbox", "radio"].includes(field.type)))) return exact[0];
  // 一个控件可能承载整个集合（题目选项文本、角色复选框组），只允许去掉末尾数组下标。
  const collection = name.replace(/\[\d+\]$/, "");
  if (collection !== name) {
    const grouped = fields.filter(field => field.name === collection);
    if (grouped.length === 1 || grouped.every(field => ["checkbox", "radio"].includes(field.type))) return grouped[0];
  }
  // 项目创建把基本资料包装在 details 中；重复数组行必须使用完整路径，禁止误匹配主名称。
  const tail = name.startsWith("details.") && !name.includes("[") ? name.slice("details.".length) : undefined;
  const candidates = fields.filter(field => field.name === tail);
  return candidates.length === 1 ? candidates[0] : undefined;
}

/** 业务表单只保存字段提示，不保存输入值；权限、网络等非字段错误保留原有提示，并同步显示在当前表单保存区。 */
export function useFormFeedback(): FormFeedback {
  const feedback: FormFeedback = {
    errors: ref({}), summary: ref(""), form: null, focus: true,
    message(cause, fallback) {
      if (!(cause instanceof ApiError)) { feedback.summary.value=fallback; return fallback; }
      let errors: FieldErrors = {};
      if (cause.details && typeof cause.details === "object" && !Array.isArray(cause.details)) {
        errors = Object.fromEntries(Object.entries(cause.details).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
      }
      // 历史密码错误没有字段数据；仅根据明确错误码定位密码项，不解析或猜测服务端中文文案。
      if (!Object.keys(errors).length && feedback.form) {
        const name = cause.code === "PASSWORD_POLICY" ? ["newPassword", "initialPassword", "password"].find(key => findControl(feedback.form!, key))
          : ["CURRENT_PASSWORD_INVALID", "INVALID_CREDENTIALS"].includes(cause.code) ? "currentPassword" : cause.code === "PASSWORD_UNCHANGED" ? "newPassword" : undefined;
        if (name) errors[name] = cause.message;
      }
      feedback.focus = true; feedback.errors.value = errors;
      const unmatched = Object.entries(errors).filter(([name]) => !feedback.form || !findControl(feedback.form, name));
      const message=Object.keys(errors).length ? unmatched.map(([, text]) => text).join("；") : cause.message;
      feedback.summary.value=message;
      return message;
    },
  };
  return feedback;
}

/** 原生校验在具体字段显示本地化提示；不把浏览器语言、内部编码或无关输入值带入提醒。 */
function validityMessage(field: Control): string {
  const validity = field.validity;
  // 日期适配器保留原始文案键，切换语言后仍可重绘提示，其他自定义校验沿用原消息。
  if (validity.customError) return field.dataset.validationKey || field.validationMessage;
  if (validity.valueMissing) return field.tagName === "SELECT" || ["checkbox", "radio", "file"].includes(field.type) ? "请选择此项" : "请填写此项";
  if (validity.typeMismatch) return field.type === "email" ? "请输入有效的邮箱地址" : "请输入有效的网址";
  if (validity.rangeUnderflow) return `不能小于 ${field.getAttribute("min")}`;
  if (validity.rangeOverflow) return `不能大于 ${field.getAttribute("max")}`;
  if (validity.tooShort) return `至少填写 ${field.getAttribute("minlength")} 个字符`;
  if (validity.tooLong) return `最多填写 ${field.getAttribute("maxlength")} 个字符`;
  if (validity.patternMismatch) return field.title || "格式不正确，请检查此项";
  if (validity.stepMismatch || validity.badInput) return "请输入有效的数值或日期";
  return "请检查此项内容";
}

let messageId = 0;
const cleanup = new WeakMap<HTMLFormElement, () => void>();
/** 显式用于业务表单：关联服务端字段错误、原生约束与辅助读屏，并展开折叠区定位首个错误。 */
export const fieldErrorsDirective: ObjectDirective<HTMLFormElement, FormFeedback> = {
  mounted(form, binding) {
    const feedback = binding.value;
    const shown = new Map<Control, { hint: HTMLElement; described: string | null; invalid: string | null; host: HTMLElement }>();
    function clear(field: Control) {
      const item = shown.get(field); if (!item) return;
      item.hint.remove(); item.host.classList.remove("has-field-error");
      for (const [name, value] of [["aria-describedby", item.described], ["aria-invalid", item.invalid]]) {
        if (value === null) field.removeAttribute(name!); else field.setAttribute(name!, value!);
      }
      shown.delete(field);
    }
    function reset() { Array.from(shown.keys()).forEach(clear); }
    // 长表单在保存区再次显示失败原因，字段错误仍就地标注；不让用户反复回到顶部找提示。
    const summary=document.createElement("div");summary.className="form-feedback-summary";summary.setAttribute("role","alert");summary.hidden=true;
    const summaryText=document.createElement("span"),locate=document.createElement("button");locate.type="button";locate.className="identity-link";
    locate.onclick=()=>{const first=Array.from(shown.keys())[0];first?.focus({preventScroll:true});first?.scrollIntoView?.({block:"center",behavior:"smooth"});};
    summary.append(summaryText,locate);form.append(summary);
    const stopSummary=watch([feedback.errors,feedback.summary,uiLanguage],()=>{
      if(feedback.form!==form){summary.hidden=true;return;}
      const count=Object.keys(feedback.errors.value).length;
      summaryText.textContent=translateUi(feedback.summary.value || (count?"请检查标红的字段后再保存":""));
      locate.textContent=translateUi("查看首个错误");locate.hidden=!Object.keys(feedback.errors.value).some(name=>findControl(form,name));
      summary.hidden=!summaryText.textContent;
    },{flush:"post"});
    const stop = watch([feedback.errors, uiLanguage], async ([errors], [previousErrors]) => {
      reset(); if (feedback.form !== form) return;
      let first: Control | undefined;
      // 一个文本框可以承载多个集合元素；合并提示，避免后一个错误覆盖清理记录而残留红框或文案。
      const messages = new Map<Control, Set<string>>();
      for (const [name, text] of Object.entries(errors)) {
        const field = findControl(form, name); if (!field) continue;
        if (!messages.has(field)) messages.set(field, new Set());
        messages.get(field)!.add(text);
      }
      for (const [field, texts] of messages) {
        const group = controls(form).filter(control => control.name === field.name);
        const host = group.length > 1 && ["checkbox", "radio"].includes(field.type) ? field.closest("fieldset") || field
          : field.closest<HTMLElement>(".account-input,.region-picker,.art-date-picker,.art-input-group,.el-input,.el-select,.el-textarea") || field;
        const hint = document.createElement("small"); hint.id = `field-error-${++messageId}`;
        hint.className = "field-error-message"; hint.setAttribute("role", "alert"); hint.textContent = [...texts].map(text=>translateUi(text)).join(uiLanguage.value==='en'?'; ':'；');
        shown.set(field, { hint, described: field.getAttribute("aria-describedby"), invalid: field.getAttribute("aria-invalid"), host });
        field.setAttribute("aria-invalid", "true");
        field.setAttribute("aria-describedby", [field.getAttribute("aria-describedby"), hint.id].filter(Boolean).join(" "));
        host.classList.add("has-field-error"); host.after(hint); first ||= field;
      }
      // 切换语言仅更新提示；只有错误集合变化时才聚焦，避免打断正在编辑的字段。
      if (first && feedback.focus && errors !== previousErrors) {
        for (let parent = first.parentElement; parent && parent !== form; parent = parent.parentElement) {
          if (parent instanceof HTMLDetailsElement) parent.open = true;
        }
        await nextTick();
        if (first.isConnected && feedback.form === form) { first.focus({ preventScroll: true }); first.scrollIntoView?.({ block: "center", behavior: "smooth" }); }
      }
    }, { flush: "post" });
    function submit() { feedback.form = form; feedback.errors.value = {}; feedback.summary.value=""; reset(); }
    function invalid(event: Event) {
      const field = event.target as Control; if (!field.name) return;
      event.preventDefault(); feedback.form = form; feedback.focus = true;
      feedback.errors.value = { ...feedback.errors.value, [field.name]: validityMessage(field) };
    }
    function edited(event: Event) {
      const field = event.target as Control; if (!field.name) return;
      clear(field);
      const remaining = { ...feedback.errors.value };
      for (const key of Object.keys(remaining)) {
        const target = findControl(form, key);
        if (target === field || (target?.name === field.name && ["checkbox", "radio"].includes(field.type))) delete remaining[key];
      }
      // 用户修正内容时只清除当前字段，不重新聚焦其他错误项打断输入。
      feedback.focus = false; feedback.errors.value = remaining;
    }
    form.addEventListener("submit", submit, true); form.addEventListener("invalid", invalid, true);
    form.addEventListener("input", edited); form.addEventListener("change", edited);
    cleanup.set(form, () => {
      stop(); stopSummary(); summary.remove(); reset(); if (feedback.form === form) feedback.form = null;
      form.removeEventListener("submit", submit, true); form.removeEventListener("invalid", invalid, true);
      form.removeEventListener("input", edited); form.removeEventListener("change", edited);
    });
  },
  beforeUnmount(form) { cleanup.get(form)?.(); cleanup.delete(form); },
};
