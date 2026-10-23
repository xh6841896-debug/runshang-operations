<script>
/** PersonalSessions 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/SettingsView.css";
import {
  defineComponent,
  onMounted,
  openBlock,
  createElementBlock,
  createElementVNode,
  createCommentVNode,
  toDisplayString,
  Fragment,
  renderList,
  ref,
  apiRequest,
} from "../../modules/runtime.js";
import { _ as z } from "../../modules/component-options.js";
import {
  shared_ne,
  shared_ae,
  shared_oe,
  shared_ie,
  shared_le,
  shared_re,
  shared_ue,
  shared_ce,
} from "../../modules/settings-view.js";
const PersonalSessionsDefinition = defineComponent({
  __name: "PersonalSessions",
  setup(j) {
    const k = ref([]),
      i = ref(!1),
      l = ref(""),
      _ = ref(""),
      f = ref("");
    async function h() {
      ((i.value = !0), (_.value = ""));
      try {
        k.value = await apiRequest("/auth/sessions");
      } catch (d) {
        _.value = d instanceof Error ? d.message : "登录设备读取失败，请重试。";
      } finally {
        i.value = !1;
      }
    }
    async function V(d) {
      if (
        !(l.value || !window.confirm(`退出「${d.device}」的登录？该设备正在打开的后台或赛事播放页将失去访问权限。`))
      ) {
        ((l.value = d.id), (_.value = ""), (f.value = ""));
        try {
          (await apiRequest(`/auth/sessions/${d.id}`, { method: "DELETE" }), (f.value = "已退出该设备。"), await h());
        } catch (g) {
          _.value = g instanceof Error ? g.message : "退出失败，请刷新核对。";
        } finally {
          l.value = "";
        }
      }
    }
    const r = (d) => new Date(d).toLocaleString("zh-CN", { hour12: !1 });
    return (
      onMounted(h),
      (d, g) => (
        openBlock(),
        createElementBlock("div", shared_ne, [
          createElementVNode("div", shared_ae, [
            createElementVNode(
              "button",
              { class: "secondary-action", disabled: i.value || !!l.value, onClick: h },
              "刷新设备",
              8,
              shared_oe,
            ),
          ]),
          i.value ? (openBlock(), createElementBlock("p", shared_ie, "正在读取登录设备…")) : createCommentVNode("", !0),
          _.value
            ? (openBlock(), createElementBlock("p", shared_le, toDisplayString(_.value), 1))
            : createCommentVNode("", !0),
          f.value
            ? (openBlock(), createElementBlock("p", shared_re, toDisplayString(f.value), 1))
            : createCommentVNode("", !0),
          g[0] ||
            (g[0] = createElementVNode(
              "p",
              { class: "identity-muted" },
              "仅显示当前有效会话。退出播放电脑会中断赛事画面，请先与现场人员确认。",
              -1,
            )),
          createElementVNode("ul", null, [
            (openBlock(!0),
            createElementBlock(
              Fragment,
              null,
              renderList(
                k.value,
                (p) => (
                  openBlock(),
                  createElementBlock("li", { key: p.id }, [
                    createElementVNode("div", null, [
                      createElementVNode("strong", null, toDisplayString(p.device), 1),
                      p.current
                        ? (openBlock(), createElementBlock("span", shared_ue, "当前设备"))
                        : createCommentVNode("", !0),
                      createElementVNode("small", null, "登录：" + toDisplayString(r(p.createdAt)), 1),
                      createElementVNode("small", null, "最近活动：" + toDisplayString(r(p.lastAccessedAt)), 1),
                    ]),
                    p.current
                      ? createCommentVNode("", !0)
                      : (openBlock(),
                        createElementBlock(
                          "button",
                          { key: 0, class: "secondary-action", disabled: !!l.value || i.value, onClick: (C) => V(p) },
                          toDisplayString(l.value === p.id ? "正在退出…" : "退出此设备"),
                          9,
                          shared_ce,
                        )),
                  ])
                ),
              ),
              128,
            )),
          ]),
        ])
      )
    );
  },
});
const PersonalSessions = z(PersonalSessionsDefinition, [["__scopeId", "data-v-5775364f"]]);

export default PersonalSessions;
</script>
