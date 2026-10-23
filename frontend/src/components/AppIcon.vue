<script>
/** AppIcon 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */

import { defineComponent, createElementBlock, Fragment, createElementVNode, openBlock } from "../modules/runtime.js";
import {
  shared_u,
  shared_h,
  shared_m,
  shared_y,
  shared_k,
  shared_v,
  shared_r,
  shared_x,
  shared_s,
  shared_a,
  shared_o,
  shared_g,
  shared_w,
  shared_f,
  shared_Z,
  shared_V,
  shared_L,
  shared_H,
} from "../modules/app-icon.js";
const AppIcon = defineComponent({
  __name: "AppIcon",
  props: { name: {}, size: { default: 20 } },
  setup(n) {
    return (b, l) => (
      openBlock(),
      createElementBlock(
        "svg",
        {
          class: "app-icon",
          width: n.size,
          height: n.size,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          "stroke-width": "1.8",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "aria-hidden": "true",
        },
        [
          n.name === "grid"
            ? (openBlock(),
              createElementBlock(
                Fragment,
                { key: 0 },
                [
                  l[0] ||
                    (l[0] = createElementVNode("rect", { x: "3", y: "3", width: "7", height: "7", rx: "1" }, null, -1)),
                  l[1] ||
                    (l[1] = createElementVNode(
                      "rect",
                      { x: "14", y: "3", width: "7", height: "7", rx: "1" },
                      null,
                      -1,
                    )),
                  l[2] ||
                    (l[2] = createElementVNode(
                      "rect",
                      { x: "3", y: "14", width: "7", height: "7", rx: "1" },
                      null,
                      -1,
                    )),
                  l[3] ||
                    (l[3] = createElementVNode(
                      "rect",
                      { x: "14", y: "14", width: "7", height: "7", rx: "1" },
                      null,
                      -1,
                    )),
                ],
                64,
              ))
            : n.name === "trash"
              ? (openBlock(), createElementBlock("path", shared_h))
              : n.name === "folder"
                ? (openBlock(),
                  createElementBlock(
                    Fragment,
                    { key: 2 },
                    [
                      l[4] ||
                        (l[4] = createElementVNode(
                          "path",
                          { d: "M3 7h7l2 2h9v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" },
                          null,
                          -1,
                        )),
                      l[5] || (l[5] = createElementVNode("path", { d: "M3 7V5a2 2 0 0 1 2-2h5l2 2h5" }, null, -1)),
                    ],
                    64,
                  ))
                : n.name === "layers"
                  ? (openBlock(),
                    createElementBlock(
                      Fragment,
                      { key: 3 },
                      [
                        l[6] || (l[6] = createElementVNode("path", { d: "m12 3 9 5-9 5-9-5 9-5Z" }, null, -1)),
                        l[7] || (l[7] = createElementVNode("path", { d: "m3 12 9 5 9-5M3 16l9 5 9-5" }, null, -1)),
                      ],
                      64,
                    ))
                  : n.name === "users"
                    ? (openBlock(),
                      createElementBlock(
                        Fragment,
                        { key: 4 },
                        [
                          l[8] || (l[8] = createElementVNode("circle", { cx: "9", cy: "8", r: "4" }, null, -1)),
                          l[9] ||
                            (l[9] = createElementVNode(
                              "path",
                              { d: "M2.5 21c0-4 2.7-7 6.5-7s6.5 3 6.5 7M17 9a3 3 0 1 0 0-6M17 14c3 0 5 2 5 5" },
                              null,
                              -1,
                            )),
                        ],
                        64,
                      ))
                    : n.name === "shield"
                      ? (openBlock(),
                        createElementBlock(
                          Fragment,
                          { key: 5 },
                          [
                            l[10] ||
                              (l[10] = createElementVNode(
                                "path",
                                { d: "M12 3 20 6v6c0 5-3 8-8 10-5-2-8-5-8-10V6l8-3Z" },
                                null,
                                -1,
                              )),
                            l[11] || (l[11] = createElementVNode("path", { d: "m8.5 12 2.2 2.2L16 9" }, null, -1)),
                          ],
                          64,
                        ))
                      : n.name === "logout"
                        ? (openBlock(), createElementBlock("path", shared_m))
                        : n.name === "menu"
                          ? (openBlock(), createElementBlock("path", shared_y))
                          : n.name === "close"
                            ? (openBlock(), createElementBlock("path", shared_k))
                            : n.name === "bell"
                              ? (openBlock(), createElementBlock("path", shared_v))
                              : n.name === "search"
                                ? (openBlock(),
                                  createElementBlock(
                                    Fragment,
                                    { key: 10 },
                                    [
                                      l[12] ||
                                        (l[12] = createElementVNode(
                                          "circle",
                                          { cx: "10.5", cy: "10.5", r: "6.5" },
                                          null,
                                          -1,
                                        )),
                                      l[13] || (l[13] = createElementVNode("path", { d: "m15.5 15.5 5 5" }, null, -1)),
                                    ],
                                    64,
                                  ))
                                : n.name === "arrow"
                                  ? (openBlock(), createElementBlock("path", shared_r))
                                  : n.name === "eye"
                                    ? (openBlock(),
                                      createElementBlock(
                                        Fragment,
                                        { key: 12 },
                                        [
                                          l[14] ||
                                            (l[14] = createElementVNode(
                                              "path",
                                              { d: "M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" },
                                              null,
                                              -1,
                                            )),
                                          l[15] ||
                                            (l[15] = createElementVNode(
                                              "circle",
                                              { cx: "12", cy: "12", r: "2.5" },
                                              null,
                                              -1,
                                            )),
                                        ],
                                        64,
                                      ))
                                    : n.name === "eye-off"
                                      ? (openBlock(), createElementBlock("path", shared_x))
                                      : n.name === "lock"
                                        ? (openBlock(),
                                          createElementBlock(
                                            Fragment,
                                            { key: 14 },
                                            [
                                              l[16] ||
                                                (l[16] = createElementVNode(
                                                  "rect",
                                                  { x: "5", y: "10", width: "14", height: "11", rx: "2" },
                                                  null,
                                                  -1,
                                                )),
                                              l[17] ||
                                                (l[17] = createElementVNode(
                                                  "path",
                                                  { d: "M8 10V7a4 4 0 0 1 8 0v3" },
                                                  null,
                                                  -1,
                                                )),
                                            ],
                                            64,
                                          ))
                                        : n.name === "check"
                                          ? (openBlock(), createElementBlock("path", shared_s))
                                          : n.name === "clock"
                                            ? (openBlock(),
                                              createElementBlock(
                                                Fragment,
                                                { key: 16 },
                                                [
                                                  l[18] ||
                                                    (l[18] = createElementVNode(
                                                      "circle",
                                                      { cx: "12", cy: "12", r: "9" },
                                                      null,
                                                      -1,
                                                    )),
                                                  l[19] ||
                                                    (l[19] = createElementVNode(
                                                      "path",
                                                      { d: "M12 7v5l3 2" },
                                                      null,
                                                      -1,
                                                    )),
                                                ],
                                                64,
                                              ))
                                            : n.name === "alert"
                                              ? (openBlock(),
                                                createElementBlock(
                                                  Fragment,
                                                  { key: 17 },
                                                  [
                                                    l[20] ||
                                                      (l[20] = createElementVNode(
                                                        "path",
                                                        { d: "M12 3 2.8 20h18.4L12 3Z" },
                                                        null,
                                                        -1,
                                                      )),
                                                    l[21] ||
                                                      (l[21] = createElementVNode(
                                                        "path",
                                                        { d: "M12 9v4M12 17h.01" },
                                                        null,
                                                        -1,
                                                      )),
                                                  ],
                                                  64,
                                                ))
                                              : n.name === "inbox"
                                                ? (openBlock(),
                                                  createElementBlock(
                                                    Fragment,
                                                    { key: 18 },
                                                    [
                                                      l[22] ||
                                                        (l[22] = createElementVNode(
                                                          "path",
                                                          { d: "M4 5h16l2 10v4H2v-4L4 5Z" },
                                                          null,
                                                          -1,
                                                        )),
                                                      l[23] ||
                                                        (l[23] = createElementVNode(
                                                          "path",
                                                          { d: "M2 15h6l2 2h4l2-2h6" },
                                                          null,
                                                          -1,
                                                        )),
                                                    ],
                                                    64,
                                                  ))
                                                : n.name === "refresh"
                                                  ? (openBlock(),
                                                    createElementBlock(
                                                      Fragment,
                                                      { key: 19 },
                                                      [
                                                        l[24] ||
                                                          (l[24] = createElementVNode(
                                                            "path",
                                                            { d: "M20 7v5h-5M4 17v-5h5" },
                                                            null,
                                                            -1,
                                                          )),
                                                        l[25] ||
                                                          (l[25] = createElementVNode(
                                                            "path",
                                                            {
                                                              d: "M18.5 9A7 7 0 0 0 6.7 6.7L4 10m16 4-2.7 3.3A7 7 0 0 1 5.5 15",
                                                            },
                                                            null,
                                                            -1,
                                                          )),
                                                      ],
                                                      64,
                                                    ))
                                                  : n.name === "chevron"
                                                    ? (openBlock(), createElementBlock("path", shared_a))
                                                    : n.name === "chevron-left"
                                                      ? (openBlock(), createElementBlock("path", shared_o))
                                                      : n.name === "more"
                                                        ? (openBlock(),
                                                          createElementBlock(
                                                            Fragment,
                                                            { key: 22 },
                                                            [
                                                              l[26] ||
                                                                (l[26] = createElementVNode(
                                                                  "circle",
                                                                  { cx: "5", cy: "12", r: "1" },
                                                                  null,
                                                                  -1,
                                                                )),
                                                              l[27] ||
                                                                (l[27] = createElementVNode(
                                                                  "circle",
                                                                  { cx: "12", cy: "12", r: "1" },
                                                                  null,
                                                                  -1,
                                                                )),
                                                              l[28] ||
                                                                (l[28] = createElementVNode(
                                                                  "circle",
                                                                  { cx: "19", cy: "12", r: "1" },
                                                                  null,
                                                                  -1,
                                                                )),
                                                            ],
                                                            64,
                                                          ))
                                                        : n.name === "qr"
                                                          ? (openBlock(),
                                                            createElementBlock(
                                                              Fragment,
                                                              { key: 23 },
                                                              [
                                                                l[29] ||
                                                                  (l[29] = createElementVNode(
                                                                    "rect",
                                                                    {
                                                                      x: "3",
                                                                      y: "3",
                                                                      width: "6",
                                                                      height: "6",
                                                                      rx: ".7",
                                                                    },
                                                                    null,
                                                                    -1,
                                                                  )),
                                                                l[30] ||
                                                                  (l[30] = createElementVNode(
                                                                    "rect",
                                                                    {
                                                                      x: "15",
                                                                      y: "3",
                                                                      width: "6",
                                                                      height: "6",
                                                                      rx: ".7",
                                                                    },
                                                                    null,
                                                                    -1,
                                                                  )),
                                                                l[31] ||
                                                                  (l[31] = createElementVNode(
                                                                    "rect",
                                                                    {
                                                                      x: "3",
                                                                      y: "15",
                                                                      width: "6",
                                                                      height: "6",
                                                                      rx: ".7",
                                                                    },
                                                                    null,
                                                                    -1,
                                                                  )),
                                                                l[32] ||
                                                                  (l[32] = createElementVNode(
                                                                    "path",
                                                                    {
                                                                      d: "M4 12h3M12 3v3M12 9v3h3M18 12h3v3M12 15v6h3M16 16h2v2h3v3h-3",
                                                                    },
                                                                    null,
                                                                    -1,
                                                                  )),
                                                              ],
                                                              64,
                                                            ))
                                                          : n.name === "calendar"
                                                            ? (openBlock(),
                                                              createElementBlock(
                                                                Fragment,
                                                                { key: 24 },
                                                                [
                                                                  l[33] ||
                                                                    (l[33] = createElementVNode(
                                                                      "rect",
                                                                      {
                                                                        x: "3",
                                                                        y: "5",
                                                                        width: "18",
                                                                        height: "16",
                                                                        rx: "2",
                                                                      },
                                                                      null,
                                                                      -1,
                                                                    )),
                                                                  l[34] ||
                                                                    (l[34] = createElementVNode(
                                                                      "path",
                                                                      {
                                                                        d: "M7 3v4M17 3v4M3 10h18M7 14h2M13 14h2M7 18h2",
                                                                      },
                                                                      null,
                                                                      -1,
                                                                    )),
                                                                ],
                                                                64,
                                                              ))
                                                            : n.name === "sun"
                                                              ? (openBlock(),
                                                                createElementBlock(
                                                                  Fragment,
                                                                  { key: 25 },
                                                                  [
                                                                    l[35] ||
                                                                      (l[35] = createElementVNode(
                                                                        "circle",
                                                                        { cx: "12", cy: "12", r: "4" },
                                                                        null,
                                                                        -1,
                                                                      )),
                                                                    l[36] ||
                                                                      (l[36] = createElementVNode(
                                                                        "path",
                                                                        {
                                                                          d: "M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5",
                                                                        },
                                                                        null,
                                                                        -1,
                                                                      )),
                                                                  ],
                                                                  64,
                                                                ))
                                                              : n.name === "settings"
                                                                ? (openBlock(),
                                                                  createElementBlock(
                                                                    Fragment,
                                                                    { key: 26 },
                                                                    [
                                                                      l[37] ||
                                                                        (l[37] = createElementVNode(
                                                                          "path",
                                                                          {
                                                                            d: "m9.5 3-.6 2.4-1.5.9-2.4-.7-2.5 4.3 1.8 1.7v1.8l-1.8 1.7 2.5 4.3 2.4-.7 1.5.9.6 2.4h5l.6-2.4 1.5-.9 2.4.7 2.5-4.3-1.8-1.7v-1.8l1.8-1.7-2.5-4.3-2.4.7-1.5-.9L14.5 3Z",
                                                                          },
                                                                          null,
                                                                          -1,
                                                                        )),
                                                                      l[38] ||
                                                                        (l[38] = createElementVNode(
                                                                          "circle",
                                                                          { cx: "12", cy: "12", r: "3" },
                                                                          null,
                                                                          -1,
                                                                        )),
                                                                    ],
                                                                    64,
                                                                  ))
                                                                : n.name === "file"
                                                                  ? (openBlock(),
                                                                    createElementBlock(
                                                                      Fragment,
                                                                      { key: 27 },
                                                                      [
                                                                        l[39] ||
                                                                          (l[39] = createElementVNode(
                                                                            "path",
                                                                            {
                                                                              d: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z",
                                                                            },
                                                                            null,
                                                                            -1,
                                                                          )),
                                                                        l[40] ||
                                                                          (l[40] = createElementVNode(
                                                                            "path",
                                                                            { d: "M14 2v6h6M8 13h8M8 17h5" },
                                                                            null,
                                                                            -1,
                                                                          )),
                                                                      ],
                                                                      64,
                                                                    ))
                                                                  : n.name === "user"
                                                                    ? (openBlock(),
                                                                      createElementBlock(
                                                                        Fragment,
                                                                        { key: 28 },
                                                                        [
                                                                          l[41] ||
                                                                            (l[41] = createElementVNode(
                                                                              "circle",
                                                                              { cx: "12", cy: "8", r: "4" },
                                                                              null,
                                                                              -1,
                                                                            )),
                                                                          l[42] ||
                                                                            (l[42] = createElementVNode(
                                                                              "path",
                                                                              { d: "M4 21v-1a8 8 0 0 1 16 0v1" },
                                                                              null,
                                                                              -1,
                                                                            )),
                                                                        ],
                                                                        64,
                                                                      ))
                                                                    : n.name === "building"
                                                                      ? (openBlock(),
                                                                        createElementBlock(
                                                                          Fragment,
                                                                          { key: 29 },
                                                                          [
                                                                            l[43] ||
                                                                              (l[43] = createElementVNode(
                                                                                "rect",
                                                                                {
                                                                                  x: "5",
                                                                                  y: "3",
                                                                                  width: "14",
                                                                                  height: "18",
                                                                                  rx: "1",
                                                                                },
                                                                                null,
                                                                                -1,
                                                                              )),
                                                                            l[44] ||
                                                                              (l[44] = createElementVNode(
                                                                                "path",
                                                                                {
                                                                                  d: "M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3",
                                                                                },
                                                                                null,
                                                                                -1,
                                                                              )),
                                                                          ],
                                                                          64,
                                                                        ))
                                                                      : n.name === "pin"
                                                                        ? (openBlock(),
                                                                          createElementBlock(
                                                                            Fragment,
                                                                            { key: 30 },
                                                                            [
                                                                              l[45] ||
                                                                                (l[45] = createElementVNode(
                                                                                  "path",
                                                                                  {
                                                                                    d: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z",
                                                                                  },
                                                                                  null,
                                                                                  -1,
                                                                                )),
                                                                              l[46] ||
                                                                                (l[46] = createElementVNode(
                                                                                  "circle",
                                                                                  { cx: "12", cy: "10", r: "3" },
                                                                                  null,
                                                                                  -1,
                                                                                )),
                                                                            ],
                                                                            64,
                                                                          ))
                                                                        : n.name === "phone"
                                                                          ? (openBlock(),
                                                                            createElementBlock("path", shared_g))
                                                                          : n.name === "briefcase"
                                                                            ? (openBlock(),
                                                                              createElementBlock(
                                                                                Fragment,
                                                                                { key: 32 },
                                                                                [
                                                                                  l[47] ||
                                                                                    (l[47] = createElementVNode(
                                                                                      "rect",
                                                                                      {
                                                                                        x: "3",
                                                                                        y: "7",
                                                                                        width: "18",
                                                                                        height: "14",
                                                                                        rx: "2",
                                                                                      },
                                                                                      null,
                                                                                      -1,
                                                                                    )),
                                                                                  l[48] ||
                                                                                    (l[48] = createElementVNode(
                                                                                      "path",
                                                                                      {
                                                                                        d: "M8 7V3h8v4M3 12a25 25 0 0 0 18 0M10 12v3h4v-3",
                                                                                      },
                                                                                      null,
                                                                                      -1,
                                                                                    )),
                                                                                ],
                                                                                64,
                                                                              ))
                                                                            : n.name === "plus"
                                                                              ? (openBlock(),
                                                                                createElementBlock("path", shared_w))
                                                                              : n.name === "chart"
                                                                                ? (openBlock(),
                                                                                  createElementBlock("path", shared_f))
                                                                                : n.name === "flag"
                                                                                  ? (openBlock(),
                                                                                    createElementBlock(
                                                                                      "path",
                                                                                      shared_Z,
                                                                                    ))
                                                                                  : n.name === "list"
                                                                                    ? (openBlock(),
                                                                                      createElementBlock(
                                                                                        "path",
                                                                                        shared_V,
                                                                                      ))
                                                                                    : n.name === "check-square"
                                                                                      ? (openBlock(),
                                                                                        createElementBlock(
                                                                                          Fragment,
                                                                                          { key: 37 },
                                                                                          [
                                                                                            l[49] ||
                                                                                              (l[49] =
                                                                                                createElementVNode(
                                                                                                  "rect",
                                                                                                  {
                                                                                                    x: "3",
                                                                                                    y: "3",
                                                                                                    width: "18",
                                                                                                    height: "18",
                                                                                                    rx: "3",
                                                                                                  },
                                                                                                  null,
                                                                                                  -1,
                                                                                                )),
                                                                                            l[50] ||
                                                                                              (l[50] =
                                                                                                createElementVNode(
                                                                                                  "path",
                                                                                                  {
                                                                                                    d: "m7 12 3 3 7-7",
                                                                                                  },
                                                                                                  null,
                                                                                                  -1,
                                                                                                )),
                                                                                          ],
                                                                                          64,
                                                                                        ))
                                                                                      : n.name === "home"
                                                                                        ? (openBlock(),
                                                                                          createElementBlock(
                                                                                            Fragment,
                                                                                            { key: 38 },
                                                                                            [
                                                                                              l[51] ||
                                                                                                (l[51] =
                                                                                                  createElementVNode(
                                                                                                    "path",
                                                                                                    {
                                                                                                      d: "m3 10 9-7 9 7v11H3V10Z",
                                                                                                    },
                                                                                                    null,
                                                                                                    -1,
                                                                                                  )),
                                                                                              l[52] ||
                                                                                                (l[52] =
                                                                                                  createElementVNode(
                                                                                                    "path",
                                                                                                    {
                                                                                                      d: "M9 21v-8h6v8",
                                                                                                    },
                                                                                                    null,
                                                                                                    -1,
                                                                                                  )),
                                                                                            ],
                                                                                            64,
                                                                                          ))
                                                                                        : n.name === "message"
                                                                                          ? (openBlock(),
                                                                                            createElementBlock(
                                                                                              Fragment,
                                                                                              { key: 39 },
                                                                                              [
                                                                                                l[53] ||
                                                                                                  (l[53] =
                                                                                                    createElementVNode(
                                                                                                      "path",
                                                                                                      {
                                                                                                        d: "M21 11a8 8 0 0 1-8 8H6l-4 3V11a9 9 0 0 1 19 0Z",
                                                                                                      },
                                                                                                      null,
                                                                                                      -1,
                                                                                                    )),
                                                                                                l[54] ||
                                                                                                  (l[54] =
                                                                                                    createElementVNode(
                                                                                                      "path",
                                                                                                      {
                                                                                                        d: "M7 10h10M7 14h6",
                                                                                                      },
                                                                                                      null,
                                                                                                      -1,
                                                                                                    )),
                                                                                              ],
                                                                                              64,
                                                                                            ))
                                                                                          : n.name === "sparkle"
                                                                                            ? (openBlock(),
                                                                                              createElementBlock(
                                                                                                "path",
                                                                                                shared_L,
                                                                                              ))
                                                                                            : n.name === "graduation"
                                                                                              ? (openBlock(),
                                                                                                createElementBlock(
                                                                                                  "path",
                                                                                                  shared_H,
                                                                                                ))
                                                                                              : (openBlock(),
                                                                                                createElementBlock(
                                                                                                  Fragment,
                                                                                                  { key: 42 },
                                                                                                  [
                                                                                                    l[55] ||
                                                                                                      (l[55] =
                                                                                                        createElementVNode(
                                                                                                          "circle",
                                                                                                          {
                                                                                                            cx: "12",
                                                                                                            cy: "12",
                                                                                                            r: "9",
                                                                                                          },
                                                                                                          null,
                                                                                                          -1,
                                                                                                        )),
                                                                                                    l[56] ||
                                                                                                      (l[56] =
                                                                                                        createElementVNode(
                                                                                                          "path",
                                                                                                          {
                                                                                                            d: "M12 8v4m0 4h.01",
                                                                                                          },
                                                                                                          null,
                                                                                                          -1,
                                                                                                        )),
                                                                                                  ],
                                                                                                  64,
                                                                                                )),
        ],
        8,
        shared_u,
      )
    );
  },
});

export default AppIcon;
</script>
