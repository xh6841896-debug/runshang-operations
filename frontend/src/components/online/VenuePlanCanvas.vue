<script>
/** VenuePlanCanvas 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/VenueLayoutView.css";
import {
  defineComponent,
  watch,
  createElementBlock,
  createElementVNode,
  createTextVNode,
  toDisplayString,
  withModifiers,
  Fragment,
  renderList,
  ref,
  computed,
  openBlock,
  normalizeClass,
  createCommentVNode,
} from "../../modules/runtime.js";
import { _ as nt } from "../../modules/component-options.js";
import {
  shared_j,
  shared_Wt,
  shared_Zt,
  shared_Qt,
  shared_el,
  shared_tl,
  shared_ll,
  shared_nl,
  shared_al,
  shared_ol,
  shared_il,
  shared_sl,
  shared_ul,
  shared_rl,
} from "../../modules/venue-layout-view.js";
const VenuePlanCanvasDefinition = defineComponent({
  __name: "VenuePlanCanvas",
  props: {
    document: {},
    selected: {},
    editable: { type: Boolean },
    snap: { type: Boolean },
    labels: { type: Boolean },
  },
  emits: ["select", "begin", "move", "end"],
  setup(i, { emit: a }) {
    const r = i,
      v = a,
      s = ref(),
      E = ref(1),
      T = ref({ x: 0, y: 0 }),
      U = computed(() => {
        const y = (r.document.room.width + 2) / E.value,
          d = (r.document.room.length + 2) / E.value;
        return { x: -1 + T.value.x, y: -1 + T.value.y, w: y, h: d };
      }),
      o = computed(() => `${U.value.x} ${U.value.y} ${U.value.w} ${U.value.h}`);
    let f;
    function g(y) {
      const d = s.value.createSVGPoint();
      ((d.x = y.clientX), (d.y = y.clientY));
      const c = s.value.getScreenCTM(),
        R = c ? d.matrixTransform(c.inverse()) : d;
      return [R.x, R.y];
    }
    function b(y, d) {
      if (y.button > 2) return;
      y.preventDefault();
      const c = g(y);
      if (y.button !== 0 || !d)
        (y.button === 0 && v("select", []),
          (f = { pointer: y.pointerId, start: c, positions: [], pan: { ...T.value } }));
      else {
        let R = r.selected;
        if (y.shiftKey) {
          ((R = R.includes(d.id) ? R.filter((M) => M !== d.id) : [...R, d.id]), v("select", R));
          return;
        }
        if (
          (R.includes(d.id) ||
            ((R =
              d.groupId && !y.altKey
                ? [d.id, ...r.document.objects.filter((M) => M.groupId === d.groupId && M.id !== d.id).map((M) => M.id)]
                : [d.id]),
            v("select", R)),
          !r.editable || d.locked)
        )
          return;
        const G = r.document.objects
          .filter((M) => R.includes(M.id) && !M.locked)
          .map((M) => ({ id: M.id, x: M.x, y: M.y }));
        (v("begin"), (f = { pointer: y.pointerId, start: c, positions: G }));
      }
      s.value?.setPointerCapture(y.pointerId);
    }
    function S(y) {
      if (!f || y.pointerId !== f.pointer) return;
      const [d, c] = g(y),
        R = d - f.start[0],
        G = c - f.start[1];
      if (f.pan) {
        T.value = { x: T.value.x - R, y: T.value.y - G };
        return;
      }
      const M = r.snap ? r.document.room.grid : 0.001,
        oe = Math.round(R / M) * M,
        W = Math.round(G / M) * M;
      v(
        "move",
        f.positions.map((P) => ({ id: P.id, x: shared_j(P.x + oe), y: shared_j(P.y + W) })),
      );
    }
    function C(y) {
      f?.pointer === y.pointerId &&
        (f.pan || v("end"),
        (f = void 0),
        s.value?.hasPointerCapture(y.pointerId) && s.value.releasePointerCapture(y.pointerId));
    }
    function I(y) {
      E.value = Math.min(8, Math.max(0.3, E.value * y));
    }
    function x() {
      ((E.value = 1), (T.value = { x: 0, y: 0 }));
    }
    return (
      watch(() => `${r.document.room.width}:${r.document.room.length}`, x),
      (y, d) => (
        openBlock(),
        createElementBlock("div", shared_Wt, [
          createElementVNode("div", shared_Zt, [
            d[5] ||
              (d[5] = createElementVNode(
                "strong",
                null,
                [createTextVNode("二维编辑 "), createElementVNode("small", null, "单位：米")],
                -1,
              )),
            createElementVNode("div", null, [
              createElementVNode(
                "button",
                { type: "button", "aria-label": "缩小画布", onClick: d[0] || (d[0] = (c) => I(0.8)) },
                "−",
              ),
              createElementVNode("span", null, toDisplayString(Math.round(E.value * 100)) + "%", 1),
              createElementVNode(
                "button",
                { type: "button", "aria-label": "放大画布", onClick: d[1] || (d[1] = (c) => I(1.25)) },
                "＋",
              ),
              createElementVNode("button", { type: "button", onClick: x }, "适合画布"),
            ]),
          ]),
          (openBlock(),
          createElementBlock(
            "svg",
            {
              ref_key: "svg",
              ref: s,
              class: "plan-svg",
              viewBox: o.value,
              role: "img",
              "aria-label": "场地二维编辑画布，点击选择，拖动摆放；可在右侧输入精确尺寸和坐标",
              onPointerdown: d[2] || (d[2] = (c) => b(c)),
              onPointermove: S,
              onPointerup: C,
              onPointercancel: C,
              onContextmenu: d[3] || (d[3] = withModifiers(() => {}, ["prevent"])),
              onWheel: d[4] || (d[4] = withModifiers((c) => I(c.deltaY > 0 ? 0.9 : 1.1), ["prevent"])),
            },
            [
              d[6] ||
                (d[6] = createElementVNode(
                  "defs",
                  null,
                  [
                    createElementVNode(
                      "pattern",
                      { id: "venue-meter-grid", width: "1", height: "1", patternUnits: "userSpaceOnUse" },
                      [
                        createElementVNode("path", {
                          d: "M 1 0 L 0 0 0 1",
                          fill: "none",
                          stroke: "#e4eaf0",
                          "stroke-width": ".015",
                        }),
                      ],
                    ),
                  ],
                  -1,
                )),
              createElementVNode(
                "rect",
                {
                  x: "0",
                  y: "0",
                  width: i.document.room.width,
                  height: i.document.room.length,
                  fill: "white",
                  stroke: "#8e9caa",
                  "stroke-width": ".04",
                },
                null,
                8,
                shared_el,
              ),
              createElementVNode(
                "rect",
                {
                  x: "0",
                  y: "0",
                  width: i.document.room.width,
                  height: i.document.room.length,
                  fill: "url(#venue-meter-grid)",
                },
                null,
                8,
                shared_tl,
              ),
              createElementVNode(
                "text",
                { x: i.document.room.width / 2, y: "-.35", "text-anchor": "middle", class: "plan-dimension" },
                toDisplayString(i.document.room.width) + "m",
                9,
                shared_ll,
              ),
              createElementVNode(
                "text",
                {
                  x: "-.35",
                  y: i.document.room.length / 2,
                  transform: `rotate(-90 -.35 ${i.document.room.length / 2})`,
                  "text-anchor": "middle",
                  class: "plan-dimension",
                },
                toDisplayString(i.document.room.length) + "m",
                9,
                shared_nl,
              ),
              (openBlock(!0),
              createElementBlock(
                Fragment,
                null,
                renderList(
                  i.document.objects,
                  (c) => (
                    openBlock(),
                    createElementBlock(
                      "g",
                      {
                        key: c.id,
                        transform: `translate(${c.x} ${c.y}) rotate(${c.rotation})`,
                        class: normalizeClass([
                          "plan-object",
                          { selected: i.selected.includes(c.id), locked: c.locked },
                        ]),
                        onPointerdown: withModifiers((R) => b(R, c), ["stop"]),
                      },
                      [
                        createElementVNode(
                          "title",
                          null,
                          toDisplayString(c.label) +
                            " · " +
                            toDisplayString(c.width) +
                            " × " +
                            toDisplayString(c.length) +
                            " × " +
                            toDisplayString(c.height) +
                            "m" +
                            toDisplayString(c.locked ? " · 已锁定" : ""),
                          1,
                        ),
                        c.type === "ROUND_TABLE"
                          ? (openBlock(),
                            createElementBlock(
                              "ellipse",
                              { key: 0, rx: c.width / 2, ry: c.length / 2, fill: c.color },
                              null,
                              8,
                              shared_ol,
                            ))
                          : (openBlock(),
                            createElementBlock(
                              "rect",
                              {
                                key: 1,
                                x: -c.width / 2,
                                y: -c.length / 2,
                                width: c.width,
                                height: c.length,
                                rx: c.type === "CHAIR" ? 0.04 : 0,
                                fill: c.color,
                              },
                              null,
                              8,
                              shared_il,
                            )),
                        c.type === "CHAIR"
                          ? (openBlock(),
                            createElementBlock(
                              "path",
                              {
                                key: 2,
                                d: `M ${-c.width / 2} ${c.length / 2 - 0.04} h ${c.width}`,
                                stroke: "#34485c",
                                "stroke-width": ".07",
                              },
                              null,
                              8,
                              shared_sl,
                            ))
                          : createCommentVNode("", !0),
                        i.selected.includes(c.id)
                          ? (openBlock(),
                            createElementBlock(
                              "rect",
                              {
                                key: 3,
                                x: -c.width / 2 - 0.04,
                                y: -c.length / 2 - 0.04,
                                width: c.width + 0.08,
                                height: c.length + 0.08,
                                fill: "none",
                                stroke: "#1267a7",
                                "stroke-width": ".035",
                                "stroke-dasharray": ".09 .05",
                              },
                              null,
                              8,
                              shared_ul,
                            ))
                          : createCommentVNode("", !0),
                        i.labels || c.type === "NAMEPLATE"
                          ? (openBlock(),
                            createElementBlock(
                              "text",
                              {
                                key: 4,
                                "text-anchor": "middle",
                                dy: ".04",
                                "font-size": Math.max(0.06, Math.min(0.18, c.width / Math.max(2, c.label.length))),
                                fill: "#172638",
                              },
                              toDisplayString(c.label),
                              9,
                              shared_rl,
                            ))
                          : createCommentVNode("", !0),
                      ],
                      42,
                      shared_al,
                    )
                  ),
                ),
                128,
              )),
            ],
            40,
            shared_Qt,
          )),
          d[7] ||
            (d[7] = createElementVNode(
              "p",
              { class: "plan-help" },
              "拖动物品摆放 · 同组一起移动 · Shift 多选 · 拖动空白平移 · 滚轮缩放 · 右侧可精确输入",
              -1,
            )),
        ])
      )
    );
  },
});
const VenuePlanCanvas = nt(VenuePlanCanvasDefinition, [["__scopeId", "data-v-f1d3169b"]]);

export default VenuePlanCanvas;
</script>
