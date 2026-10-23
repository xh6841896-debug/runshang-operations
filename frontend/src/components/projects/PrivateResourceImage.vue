<script>
/** PrivateResourceImage 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ResourceFilesDialog.css";
import {
  defineComponent,
  ref,
  watch,
  openBlock,
  createElementBlock,
  createElementVNode,
  toDisplayString,
  apiRequest,
  ApiError,
} from "../../modules/runtime.js";
import { _ as z } from "../../modules/component-options.js";
import { shared_ze, shared_Ge, shared_He, shared_Je } from "../../modules/resource-files-dialog.js";
const PrivateResourceImageDefinition = defineComponent({
  __name: "PrivateResourceImage",
  props: { root: {}, fileId: {}, alt: {} },
  setup(I) {
    const $ = I,
      b = ref(""),
      o = ref(""),
      y = ref(!1);
    let r = 0;
    async function f() {
      const n = ++r;
      ((y.value = !0), (o.value = ""), (b.value = ""));
      try {
        const d = await apiRequest(`${$.root}/${$.fileId}/preview`, { method: "POST" });
        n === r && (b.value = d.url);
      } catch (d) {
        n === r && (o.value = d instanceof ApiError ? d.message : "图片加载失败");
      } finally {
        n === r && (y.value = !1);
      }
    }
    return (
      watch(() => [$.root, $.fileId], f, { immediate: !0 }),
      (n, d) => (
        openBlock(),
        createElementBlock("div", shared_ze, [
          b.value && !o.value
            ? (openBlock(),
              createElementBlock(
                "img",
                {
                  key: 0,
                  src: b.value,
                  alt: I.alt,
                  referrerpolicy: "no-referrer",
                  onError: d[0] || (d[0] = (s) => (o.value = "图片已过期或暂不可用")),
                },
                null,
                40,
                shared_Ge,
              ))
            : y.value
              ? (openBlock(), createElementBlock("span", shared_He, "图片加载中…"))
              : (openBlock(),
                createElementBlock("div", shared_Je, [
                  createElementVNode("span", null, toDisplayString(o.value), 1),
                  createElementVNode("button", { type: "button", class: "identity-link", onClick: f }, "重新加载"),
                ])),
        ])
      )
    );
  },
});
const PrivateResourceImage = z(PrivateResourceImageDefinition, [["__scopeId", "data-v-a17b88f6"]]);

export default PrivateResourceImage;
</script>
