<script>
/** PaginationControl 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/PaginationControl.css";
import {
  defineComponent,
  createElementBlock,
  createElementVNode,
  createTextVNode,
  Fragment,
  renderList,
  toDisplayString,
  computed,
  openBlock,
} from "../modules/runtime.js";
import { _ as f } from "../modules/component-options.js";
import {
  shared_x,
  shared_k,
  shared_z,
  shared_C,
  shared_B,
  shared_N,
  shared_P,
  shared_D,
  shared_F,
} from "../modules/pagination-control.js";
const PaginationControlDefinition = defineComponent({
  __name: "PaginationControl",
  props: { page: {}, pageSize: {}, total: {}, hasNext: { type: Boolean }, busy: { type: Boolean } },
  emits: ["change"],
  setup(e, { emit: b }) {
    const a = e,
      c = b,
      u = computed(() => Math.max(1, Math.ceil((a.total ?? 0) / a.pageSize))),
      r = computed(() => [...new Set([a.pageSize, 10, 20, 25, 50, 100])].sort((d, t) => d - t)),
      m = computed(() => (a.total === void 0 ? !a.hasNext : a.page + 1 >= u.value));
    function v(d) {
      c("change", 0, Number(d.target.value));
    }
    return (d, t) => (
      openBlock(),
      createElementBlock("nav", shared_x, [
        createElementVNode("label", shared_k, [
          t[2] || (t[2] = createTextVNode("每页", -1)),
          createElementVNode(
            "select",
            { value: e.pageSize, disabled: e.busy, "aria-label": "每页显示条数", onChange: v },
            [
              (openBlock(!0),
              createElementBlock(
                Fragment,
                null,
                renderList(
                  r.value,
                  (n) => (
                    openBlock(),
                    createElementBlock("option", { key: n, value: n }, toDisplayString(n) + " 条", 9, shared_C)
                  ),
                ),
                128,
              )),
            ],
            40,
            shared_z,
          ),
        ]),
        e.total !== void 0
          ? (openBlock(),
            createElementBlock(
              "span",
              shared_B,
              "共 " +
                toDisplayString(e.total) +
                " 条 · 第 " +
                toDisplayString(e.page + 1) +
                " / " +
                toDisplayString(u.value) +
                " 页",
              1,
            ))
          : (openBlock(), createElementBlock("span", shared_N, "第 " + toDisplayString(e.page + 1) + " 页", 1)),
        createElementVNode("span", shared_P, [
          createElementVNode(
            "button",
            {
              type: "button",
              class: "secondary-action",
              disabled: e.busy || e.page <= 0,
              onClick: t[0] || (t[0] = (n) => c("change", e.page - 1, e.pageSize)),
            },
            "上一页",
            8,
            shared_D,
          ),
          createElementVNode(
            "button",
            {
              type: "button",
              class: "secondary-action",
              disabled: e.busy || m.value,
              onClick: t[1] || (t[1] = (n) => c("change", e.page + 1, e.pageSize)),
            },
            "下一页",
            8,
            shared_F,
          ),
        ]),
      ])
    );
  },
});
const PaginationControl = f(PaginationControlDefinition, [["__scopeId", "data-v-cf35d2a6"]]);

export default PaginationControl;
</script>
