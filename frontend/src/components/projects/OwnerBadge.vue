<script>
/** OwnerBadge 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/OwnerBadge.css";
import { _ as c } from "../../modules/app-icon.js";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  createElementVNode,
  Fragment,
  createTextVNode,
  toDisplayString,
  createBlock,
  computed,
} from "../../modules/runtime.js";
import { _ as l } from "../../modules/component-options.js";
import { shared_f, shared_u } from "../../modules/owner-badge.js";
const OwnerBadgeDefinition = defineComponent({
  __name: "OwnerBadge",
  props: { name: {} },
  setup(a) {
    const r = a,
      s = computed(() => Array.from(r.name?.trim() || "")[0] || "");
    return (g, k) => (
      openBlock(),
      createElementBlock("span", shared_f, [
        createElementVNode("span", shared_u, [
          s.value
            ? (openBlock(),
              createElementBlock(Fragment, { key: 0 }, [createTextVNode(toDisplayString(s.value), 1)], 64))
            : (openBlock(), createBlock(c, { key: 1, name: "user", size: 13 })),
        ]),
        createElementVNode("span", null, toDisplayString(a.name || "未指定"), 1),
      ])
    );
  },
});
const OwnerBadge = l(OwnerBadgeDefinition, [["__scopeId", "data-v-35786436"]]);

export default OwnerBadge;
</script>
