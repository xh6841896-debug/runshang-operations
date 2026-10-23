<script>
/** VenueSketch 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ResourcesView.css";
import {
  defineComponent,
  openBlock,
  createElementBlock,
  createElementVNode,
  unref,
  Fragment,
  renderList,
  createStaticVNode,
  toDisplayString,
  useId,
} from "../../modules/runtime.js";
import { _ as ve } from "../../modules/component-options.js";
import {
  shared_Ze,
  shared_Qe,
  shared_Xe,
  shared_es,
  shared_ss,
  shared_ts,
  shared_ls,
  shared_as,
  shared_rs,
  shared_os,
  shared_ns,
} from "../../modules/resources-view.js";
const VenueSketchDefinition = defineComponent({
  __name: "VenueSketch",
  props: { layout: {} },
  setup(n) {
    const q = useId();
    return (p, m) => (
      openBlock(),
      createElementBlock("div", shared_Ze, [
        (openBlock(),
        createElementBlock(
          "svg",
          { viewBox: "0 0 400 176", role: "img", "aria-label": n.layout + "场地布局示意，非实际照片" },
          [
            createElementVNode("defs", null, [
              createElementVNode(
                "pattern",
                { id: unref(q), width: "20", height: "20", patternUnits: "userSpaceOnUse" },
                [
                  ...(m[0] ||
                    (m[0] = [
                      createElementVNode(
                        "path",
                        { d: "M20 0H0V20", fill: "none", stroke: "currentColor", opacity: "0.06" },
                        null,
                        -1,
                      ),
                    ])),
                ],
                8,
                shared_Xe,
              ),
            ]),
            createElementVNode("rect", { width: "400", height: "176", fill: `url(#${unref(q)})` }, null, 8, shared_es),
            m[2] ||
              (m[2] = createElementVNode(
                "rect",
                {
                  x: "97",
                  y: "18",
                  width: "208",
                  height: "144",
                  rx: "4",
                  fill: "white",
                  stroke: "#b7c6d9",
                  "stroke-width": "1.5",
                },
                null,
                -1,
              )),
            m[3] ||
              (m[3] = createElementVNode(
                "rect",
                { x: "149", y: "22", width: "104", height: "7", rx: "2", fill: "#6e90be" },
                null,
                -1,
              )),
            m[4] ||
              (m[4] = createElementVNode(
                "rect",
                { x: "182", y: "39", width: "39", height: "13", rx: "2", fill: "#d8e4f3" },
                null,
                -1,
              )),
            n.layout === "围桌式"
              ? (openBlock(),
                createElementBlock("g", shared_ss, [
                  m[1] ||
                    (m[1] = createElementVNode(
                      "rect",
                      { x: "154", y: "64", width: "94", height: "58", rx: "17", fill: "#d8e4f3", stroke: "#aebfd6" },
                      null,
                      -1,
                    )),
                  (openBlock(),
                  createElementBlock(
                    Fragment,
                    null,
                    renderList(4, (E) =>
                      createElementVNode(
                        "rect",
                        { key: E, x: 144 + E * 22, y: "56", width: "14", height: "7", rx: "2", fill: "#97b0cf" },
                        null,
                        8,
                        shared_ts,
                      ),
                    ),
                    64,
                  )),
                  (openBlock(),
                  createElementBlock(
                    Fragment,
                    null,
                    renderList(4, (E) =>
                      createElementVNode(
                        "rect",
                        { key: "b" + E, x: 144 + E * 22, y: "125", width: "14", height: "7", rx: "2", fill: "#97b0cf" },
                        null,
                        8,
                        shared_ls,
                      ),
                    ),
                    64,
                  )),
                ]))
              : (openBlock(),
                createElementBlock("g", shared_as, [
                  (openBlock(),
                  createElementBlock(
                    Fragment,
                    null,
                    renderList(3, (E) =>
                      createElementVNode("g", { key: E }, [
                        (openBlock(),
                        createElementBlock(
                          Fragment,
                          null,
                          renderList(4, (x) =>
                            createElementVNode("g", { key: x }, [
                              createElementVNode(
                                "rect",
                                {
                                  x: 83 + x * 41,
                                  y: 43 + E * 28,
                                  width: "29",
                                  height: n.layout === "课桌式" ? 11 : 5,
                                  rx: "2",
                                  fill: "#dae4f1",
                                  stroke: "#a7bedb",
                                },
                                null,
                                8,
                                shared_rs,
                              ),
                              createElementVNode(
                                "rect",
                                { x: 92 + x * 41, y: 56 + E * 28, width: "11", height: "5", rx: "2", fill: "#779bc7" },
                                null,
                                8,
                                shared_os,
                              ),
                            ]),
                          ),
                          64,
                        )),
                      ]),
                    ),
                    64,
                  )),
                ])),
            m[5] ||
              (m[5] = createStaticVNode(
                '<path d="M270 163v-14h20v14" fill="#edf2f7" stroke="#b7c6d9" data-v-ebb6add7></path><path d="M310 68h14m-14 4h14m-14 4h14" stroke="#aec0d7" data-v-ebb6add7></path><text x="200" y="173" text-anchor="middle" fill="#586f8d" font-size="9" data-v-ebb6add7> ENTRANCE </text><circle cx="82" cy="37" r="10" fill="#cadae3" data-v-ebb6add7></circle><circle cx="320" cy="142" r="9" fill="#cadae3" data-v-ebb6add7></circle>',
                5,
              )),
          ],
          8,
          shared_Qe,
        )),
        createElementVNode("span", shared_ns, toDisplayString(n.layout) + " · 布局示意", 1),
      ])
    );
  },
});
const VenueSketch = ve(VenueSketchDefinition, [["__scopeId", "data-v-ebb6add7"]]);

export default VenueSketch;
</script>
