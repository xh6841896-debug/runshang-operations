<script>
/** VenueLayoutView 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../styles/online/VenueLayoutView.css";
import {
  apiRequest,
  defineComponent,
  createElementBlock,
  createElementVNode,
  createTextVNode,
  toDisplayString,
  Fragment,
  renderList,
  ref,
  computed,
  openBlock,
  normalizeClass,
  createCommentVNode,
  useAuthStore,
  onMounted,
  createVNode,
  withCtx,
  unref,
  RouterLink,
  withDirectives,
  vModelText,
  vModelSelect,
  vModelCheckbox,
  createBlock,
  defineAsyncComponent,
  useRoute,
  ApiError,
  normalizeStyle,
  preloadModule,
} from "../modules/runtime.js";
import { activityLocation, sectionLabels, useWorkspaceTrail, workspaceReturn, workspaceSection } from "../composables/useWorkspaceNavigation";
import { E as Qe } from "../modules/message-box.js";
import { p as Pt } from "../modules/project-api.js";
import { e as Ft } from "../modules/activity-api.js";
import { u as Xt } from "../modules/editor-state.js";
import { R as Ht } from "../modules/resource-picker.js";
import { _ as nt } from "../modules/component-options.js";
import VenuePlanCanvas from "../components/online/VenuePlanCanvas.vue";
import {
  shared_ae,
  shared_ee,
  shared_de,
  shared_Yt,
  shared_Ee,
  shared_$e,
  shared_j,
  shared_at,
  shared_qt,
  shared_Kt,
  shared_Jt,
  shared_Gt,
  shared__e,
  shared_et,
  shared_Me,
  shared_tt,
  shared_cl,
  shared_ml,
  shared_hl,
  shared_pl,
  shared_gl,
  shared_bl,
  shared_fl,
  shared_yl,
  shared_wl,
  shared_xl,
  shared_kl,
  shared_$l,
  shared_Ml,
  shared_El,
  shared_Cl,
  shared_Al,
  shared_Ul,
  shared_Nl,
  shared_Ol,
  shared_Il,
  shared_Rl,
  shared_Vl,
  shared_Tl,
  shared_Bl,
  shared_jl,
  shared_Ll,
  shared_Sl,
  shared__l,
  shared_Dl,
  shared_Pl,
  shared_Fl,
  shared_Xl,
  shared_Hl,
  shared_Yl,
  shared_zl,
  shared_ql,
  shared_Kl,
  shared_Jl,
  shared_Gl,
  shared_Wl,
  shared_Zl,
  shared_Ql,
  shared_en,
  shared_tn,
  shared_ln,
  shared_nn,
  shared_an,
  shared_on,
  shared_sn,
  shared_un,
  shared_rn,
  shared_dn,
  shared_vn,
  shared_cn,
  shared_mn,
  shared_hn,
  shared_pn,
  shared_gn,
  shared_bn,
  shared_fn,
  shared_yn,
  shared_wn,
  shared_xn,
  shared_kn,
  shared_$n,
  shared_Mn,
  shared_En,
  shared_Cn,
  shared_An,
  shared_Un,
  shared_Nn,
  shared_On,
  shared_In,
  shared_Rn,
  shared_Vn,
  shared_Tn,
  shared_Bn,
  shared_jn,
  shared_Ln,
  shared_Sn,
  shared__n,
  shared_Dn,
  shared_Pn,
  shared_Fn,
  shared_Xn,
  shared_Hn,
} from "../modules/venue-layout-view.js";
const VenueLayoutViewDefinition = defineComponent({
  __name: "VenueLayoutView",
  setup(i) {
    const a = defineAsyncComponent(() => (() => import("../components/venue/VenueThreePreview.vue"))()),
      r = useRoute(),
      v = useAuthStore(),
      s = String(r.params.project || ""),
      E = String(r.params.activity || ""),
      T = String(r.params.id || ""),
      U = !!s,
      o = ref(shared_Yt()),
      f = ref(),
      g = ref([]),
      b = ref(!1),
      S = ref(!0),
      C = ref(""),
      I = ref(""),
      x = ref(!1),
      y = ref(""),
      d = ref("room"),
      c = ref(!0),
      R = ref(!0),
      G = ref(!0),
      M = ref(null),
      oe = ref(""),
      W = ref(216),
      P = ref(1.5),
      ve = ref(""),
      Ae = ref("嘉宾"),
      q = ref(0.25),
      Z = ref(0.1),
      fe = ref(0.12),
      Ue = ref("#e1bb62"),
      Q = ref("TABLE"),
      K = ref(1),
      ce = ref(1.8),
      me = ref(0.6),
      he = ref(0.75),
      te = ref({
        pattern: "CLASSROOM",
        rows: 4,
        columns: 3,
        startX: 2,
        startY: 3,
        gapX: 1,
        gapY: 1.3,
        width: 1.8,
        length: 0.6,
        height: 0.75,
        chairs: 3,
      }),
      F = ref([]),
      le = ref([]);
    useWorkspaceTrail(() => U ? [{ label: sectionLabels[workspaceSection(r)] || "项目管理", to: workspaceReturn(r) }, { label: y.value || "活动", to: activityLocation(r, s, E) }, { label: "场地布置" }] : [{ label: "共享资源", to: "/resources?kind=VENUE" }, { label: "场地底图与布置" }]);
    let pe = "";
    const { dirty: ot, reset: it, confirmDiscard: Ne } = Xt(() => ({ venueId: M.value, document: o.value })),
      X = computed(() => o.value.objects.find((l) => l.id === g.value[0])),
      ie = computed(() => o.value.objects.filter((l) => g.value.includes(l.id))),
      ne = computed(() => shared_qt(o.value)),
      De = computed(() => shared_Gt(o.value)),
      Oe = computed(() => o.value.objects.reduce((l, e) => l + e.seats, 0)),
      ye = computed(() => o.value.objects.filter((l) => l.type === "NAMEPLATE")),
      Pe = computed(() => x.value && !!f.value && !!M.value && !b.value && !S.value),
      st = computed(() =>
        [o.value.room.width, o.value.room.length, o.value.room.height].every(
          (l) => Number.isFinite(l) && l >= 1 && l <= 300,
        ),
      ),
      Fe = computed(() => shared_j(o.value.room.width * o.value.room.length));
    function H() {
      (F.value.push(JSON.stringify(o.value)), F.value.length > 50 && F.value.shift(), (le.value = []));
    }
    function J(l) {
      !x.value || b.value || (H(), l());
    }
    function ut() {
      pe = JSON.stringify(o.value);
    }
    function rt(l) {
      if (!x.value) return;
      const e = new Map(l.map((t) => [t.id, t]));
      o.value.objects.forEach((t) => {
        const u = e.get(t.id);
        u && ((t.x = u.x), (t.y = u.y));
      });
    }
    function dt() {
      (pe &&
        pe !== JSON.stringify(o.value) &&
        (F.value.push(pe), F.value.length > 50 && F.value.shift(), (le.value = [])),
        (pe = ""));
    }
    function Xe() {
      if (!x.value || b.value) return;
      const l = F.value.pop();
      l &&
        (le.value.push(JSON.stringify(o.value)),
        (o.value = JSON.parse(l)),
        (g.value = g.value.filter((e) => o.value.objects.some((t) => t.id === e))));
    }
    function Ie() {
      if (!x.value || b.value) return;
      const l = le.value.pop();
      l && (F.value.push(JSON.stringify(o.value)), (o.value = JSON.parse(l)));
    }
    function Re(l) {
      ((f.value = l),
        (M.value = l.venueId),
        (o.value = shared_$e(l.document)),
        (g.value = []),
        (F.value = []),
        (le.value = []),
        it());
    }
    async function He() {
      ((S.value = !0), (C.value = ""));
      try {
        if (U) {
          const [l, e, t] = await Promise.all([shared_ae.activity(s, E), Pt.detail(s), Ft.list(s)]);
          Re(l);
          const u = t.find((O) => O.id === E);
          ((y.value = u?.name || "活动"), (x.value = e.canManage && e.status === "ACTIVE" && u?.status === "PLANNED"));
        } else (Re(await shared_ae.get(T)), (x.value = v.can("resource:manage")));
      } catch (l) {
        C.value = l instanceof ApiError ? l.message : "场地方案读取失败";
      } finally {
        S.value = !1;
      }
    }
    async function vt() {
      (await Ne()) && (await He());
    }
    async function Ye(l) {
      if (!l || b.value) return;
      const e = f.value?.venueId || null;
      if (((M.value = e), !(await Ne()))) {
        M.value = e;
        return;
      }
      if (f.value?.activitySnapshot)
        try {
          await Qe.confirm(
            "读取共享底图会替换当前活动的草稿；保存后才改变此活动，其他活动不受影响。",
            "从场地底图开始",
            { confirmButtonText: "读取底图", cancelButtonText: "取消" },
          );
        } catch {
          M.value = e;
          return;
        }
      await ge(async () => {
        const t = await shared_ae.activity(s, E, l),
          u = f.value;
        ((f.value = t),
          (M.value = l),
          (F.value = []),
          (le.value = []),
          (o.value = shared_$e(t.document)),
          (g.value = []),
          (I.value = "已读取共享底图，保存后关联到本活动"),
          u?.venueId || (d.value = "room"));
      });
    }
    async function ge(l) {
      if (!(b.value || S.value)) {
        ((b.value = !0), (C.value = ""), (I.value = ""));
        try {
          await l();
        } catch (e) {
          C.value = e instanceof ApiError || e instanceof Error ? e.message : "操作未完成";
        } finally {
          b.value = !1;
        }
      }
    }
    async function ct() {
      if (Pe.value) {
        if (ne.value.some((l) => l.blocking)) {
          ((C.value = "请先处理越界或无效尺寸，再保存方案。"), (d.value = "inventory"));
          return;
        }
        await ge(async () => {
          const l = U
            ? await shared_ae.saveActivity(s, E, M.value, f.value.revision, o.value)
            : await shared_ae.save(T, f.value.revision, o.value);
          (Re(l), (I.value = U ? "活动布置方案已保存，共享底图和其他活动保持不变" : "场地底图与默认布置已保存"));
        });
      }
    }
    async function mt() {
      if (!x.value || U || !M.value) return;
      let l;
      try {
        l = (
          await Qe.prompt("模板保存在当前场地下，桌签自动替换为占位文字，供后续活动复用。", "保存布局模板", {
            inputValidator: (t) => (!!t?.trim() && t.trim().length <= 100) || "请输入1至100字名称",
            confirmButtonText: "保存",
            cancelButtonText: "取消",
          })
        ).value.trim();
      } catch {
        return;
      }
      await ge(async () => {
        await shared_ae.template(M.value, l, o.value);
        const e = await shared_ae.get(T);
        ((f.value.templates = e.templates), (I.value = "场地布局模板已保存"));
      });
    }
    async function ht() {
      const l = f.value?.templates.find((e) => e.id === oe.value);
      (l &&
        (await Ne()) &&
        J(() => {
          ((o.value = shared_$e(l.document)), (g.value = []));
        }),
        (oe.value = ""));
    }
    function pt() {
      if (
        !Number.isFinite(W.value) ||
        W.value < 1 ||
        W.value > 9e4 ||
        !Number.isFinite(P.value) ||
        P.value < 0.1 ||
        P.value > 10
      ) {
        C.value = "请输入有效面积及长宽比（0.1至10）";
        return;
      }
      const l = shared_j(Math.sqrt(W.value / P.value)),
        e = shared_j(l * P.value);
      if (l < 1 || e < 1 || l > 300 || e > 300) {
        C.value = "生成的长宽必须在1至300米之间";
        return;
      }
      J(() => {
        ((o.value.room.width = l), (o.value.room.length = e), (o.value.room.estimated = !0));
      });
    }
    function gt(l) {
      Q.value = l;
      const e = shared_ee[l];
      ((ce.value = e.width), (me.value = e.length), (he.value = e.height));
    }
    function we(l) {
      return o.value.objects.length + l.length > 2e3
        ? ((C.value = "单方案最多2000个物品，请减少数量"), !1)
        : l.some((e) => shared_at(e, o.value) || e.height > o.value.room.height)
          ? ((C.value = "生成的物品超出场地或层高，请减少数量、调整尺寸和起点。当前方案未改变。"), !1)
          : (J(() => {
              (o.value.objects.push(...l), (g.value = l.map((e) => e.id)));
            }),
            (I.value = `已添加${l.length}件物品`),
            !0);
    }
    function bt() {
      if (
        ((C.value = ""),
        !Number.isInteger(K.value) ||
          K.value < 1 ||
          K.value > 300 ||
          ![ce.value, me.value, he.value].every((O) => Number.isFinite(O) && O >= 0.02))
      ) {
        C.value = "数量为1至300，长宽高须为有效正数";
        return;
      }
      const l = ce.value,
        e = Q.value === "ROUND_TABLE" ? l : me.value,
        t = Math.max(1, Math.floor((o.value.room.width - 0.5) / (l + 0.3))),
        u = Array.from({ length: K.value }, (O, w) =>
          shared_Ee(
            Q.value,
            shared_j(l / 2 + 0.25 + (w % t) * (l + 0.3)),
            shared_j(e / 2 + 0.25 + Math.floor(w / t) * (e + 0.3)),
            {
              width: l,
              length: e,
              height: he.value,
              label: K.value > 1 ? `${shared_ee[Q.value].label}${w + 1}` : shared_ee[Q.value].label,
            },
          ),
        );
      (we(u), (d.value = "object"));
    }
    function ft() {
      const l = te.value.pattern,
        t = shared_ee[l === "THEATER" ? "CHAIR" : l === "ROUND" ? "ROUND_TABLE" : l === "EXPO" ? "BOOTH" : "TABLE"];
      Object.assign(te.value, {
        width: t.width,
        length: t.length,
        height: t.height,
        gapX: l === "ROUND" ? 1.5 : l === "THEATER" ? 0.15 : 1,
        gapY: l === "ROUND" ? 1.5 : l === "THEATER" ? 0.4 : 1.3,
        chairs: l === "ROUND" ? 8 : 3,
      });
    }
    function yt() {
      C.value = "";
      try {
        we(shared_Jt(te.value));
      } catch (l) {
        C.value = l.message;
      }
    }
    function Ve(l) {
      ((g.value = l), l.length && (d.value = "object"));
    }
    function ze() {
      J(() => {
        ((o.value.objects = o.value.objects.filter((l) => !g.value.includes(l.id) || l.locked)), (g.value = []));
      });
    }
    function wt() {
      const l = new Map(),
        e = ie.value
          .filter((t) => !t.locked)
          .map(
            (t) => (
              t.groupId && !l.has(t.groupId) && l.set(t.groupId, shared_de()),
              {
                ...shared_$e(t),
                id: shared_de(),
                groupId: l.get(t.groupId) || "",
                x: shared_j(t.x + 0.3),
                y: shared_j(t.y + 0.3),
              }
            ),
          );
      e.length && we(e);
    }
    function xt() {
      const l = shared_de();
      J(() =>
        ie.value.forEach((e) => {
          e.groupId = l;
        }),
      );
    }
    function kt() {
      J(() =>
        ie.value.forEach((l) => {
          l.groupId = "";
        }),
      );
    }
    function $t(l) {
      const e = ie.value.filter((w) => !w.locked);
      if (!e.length) return;
      const t = e.reduce((w, _) => w + _.x, 0) / e.length,
        u = e.reduce((w, _) => w + _.y, 0) / e.length,
        O = (l * Math.PI) / 180;
      J(() =>
        e.forEach((w) => {
          const _ = w.x - t,
            N = w.y - u;
          ((w.x = shared_j(t + _ * Math.cos(O) - N * Math.sin(O))),
            (w.y = shared_j(u + _ * Math.sin(O) + N * Math.cos(O))),
            (w.rotation = shared_j((w.rotation + l) % 360)));
        }),
      );
    }
    function qe(l) {
      if (!X.value) return;
      const e = X.value[l];
      J(() =>
        ie.value
          .filter((t) => !t.locked)
          .forEach((t) => {
            t[l] = e;
          }),
      );
    }
    function Mt(l) {
      if (!(!x.value || b.value || l.target.closest("input,textarea,select,[contenteditable=true]"))) {
        if ((l.ctrlKey || l.metaKey) && l.key.toLowerCase() === "z") (l.preventDefault(), l.shiftKey ? Ie() : Xe());
        else if ((l.ctrlKey || l.metaKey) && l.key.toLowerCase() === "y") (l.preventDefault(), Ie());
        else if (l.key === "Delete" || l.key === "Backspace") (l.preventDefault(), ze());
        else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(l.key) && g.value.length) {
          l.preventDefault();
          const e = l.shiftKey ? 1 : o.value.room.grid;
          J(() =>
            ie.value
              .filter((t) => !t.locked)
              .forEach((t) => {
                ((t.x = shared_j(t.x + (l.key === "ArrowLeft" ? -e : l.key === "ArrowRight" ? e : 0))),
                  (t.y = shared_j(t.y + (l.key === "ArrowUp" ? -e : l.key === "ArrowDown" ? e : 0))));
              }),
          );
        }
      }
    }
    function Et() {
      const l = ve.value
        .split(
          `
`,
        )
        .map((w) => w.trim())
        .filter(Boolean);
      if (!l.length || l.length > 2e3) {
        C.value = "请每行填写一张桌签文字，最多2000张";
        return;
      }
      if (
        l.some((w) => w.length > 160) ||
        ![q.value, Z.value, fe.value].every((w) => Number.isFinite(w) && w >= 0.02)
      ) {
        C.value = "请检查桌签文字长度及尺寸";
        return;
      }
      const e = o.value.objects.filter((w) => ["TABLE", "ROUND_TABLE", "CHECKIN"].includes(w.type)),
        t = new Map();
      if (
        e.length &&
        l.some((w, _) => {
          const N = e[_ % e.length];
          return (
            Math.floor(_ / e.length) >= Math.floor(N.width / (q.value + 0.03)) * Math.floor(N.length / (Z.value + 0.02))
          );
        })
      ) {
        C.value = "桌面空间不足，请减少桌签、缩小尺寸或添加桌子后再生成。";
        return;
      }
      const u = new Map(),
        O = l.map((w, _) => {
          const N = e[_ % Math.max(1, e.length)];
          N && !N.groupId && !u.has(N.id) && u.set(N.id, shared_de());
          let be, se;
          if (N) {
            const ue = t.get(N.id) || 0;
            t.set(N.id, ue + 1);
            const Je = Math.max(1, Math.floor(N.width / (q.value + 0.03))),
              xe = (N.rotation * Math.PI) / 180,
              Ge = ((ue % Je) + 0.5) * (q.value + 0.03) - N.width / 2,
              We = (Math.floor(ue / Je) + 0.5) * (Z.value + 0.02) - N.length / 2;
            ((be = N.x + Ge * Math.cos(xe) - We * Math.sin(xe)), (se = N.y + Ge * Math.sin(xe) + We * Math.cos(xe)));
          } else {
            const ue = Math.max(1, Math.floor((o.value.room.width - 0.5) / (q.value + 0.1)));
            ((be = 0.25 + q.value / 2 + (_ % ue) * (q.value + 0.1)),
              (se = 0.25 + Z.value / 2 + Math.floor(_ / ue) * (Z.value + 0.1)));
          }
          return shared_Ee("NAMEPLATE", shared_j(be), shared_j(se), {
            label: w,
            width: q.value,
            length: Z.value,
            height: fe.value,
            color: Ue.value,
            rotation: N?.rotation || 0,
            groupId: N?.groupId || (N ? u.get(N.id) : "") || "",
          });
        });
      we(O) &&
        e.forEach((w) => {
          u.has(w.id) && (w.groupId = u.get(w.id));
        });
    }
    function Ct() {
      ve.value = Array.from({ length: Math.min(300, Math.max(1, K.value)) }, (l, e) => `${Ae.value}${e + 1}`).join(`
`);
    }
    async function At() {
      U &&
        (await ge(async () => {
          const l = [];
          let e = 0,
            t = 1;
          for (; l.length < t && e < 80; ) {
            const u = await apiRequest(`/projects/${s}/activities/${E}/roster?status=FORMAL&search=&page=${e++}`);
            if (((t = u.total), l.push(...u.items.map((O) => O.name)), !u.items.length)) break;
          }
          ((ve.value = l.join(`
`)),
            (I.value = `已读取${l.length}位正式名单姓名，请核对后生成桌签`));
        }));
    }
    function Ut() {
      const l = [
        ["物料", "宽(m)", "深(m)", "高(m)", "数量"],
        ...De.value.map((e) => [e.label, e.width, e.length, e.height, e.quantity]),
        ["可用座位", "", "", "", Oe.value],
      ];
      shared_Me(
        `${o.value.name}-物料清单.csv`,
        new Blob(
          [
            "\uFEFF" +
              l.map((e) => e.map(shared_tt).join(",")).join(`\r
`),
          ],
          { type: "text/csv;charset=utf-8" },
        ),
      );
    }
    function Nt() {
      const l = [
        ["桌签文字", "宽(m)", "深(m)", "高(m)"],
        ...ye.value.map((e) => [e.label, e.width, e.length, e.height]),
      ];
      shared_Me(
        `${o.value.name}-桌签.csv`,
        new Blob(
          [
            "\uFEFF" +
              l.map((e) => e.map(shared_tt).join(",")).join(`\r
`),
          ],
          { type: "text/csv;charset=utf-8" },
        ),
      );
    }
    async function Ke(l = !1) {
      if (!l) {
        shared_Me(`${o.value.name}-平面图.svg`, new Blob([shared_et(o.value)], { type: "image/svg+xml" }));
        return;
      }
      await ge(async () => {
        const e = URL.createObjectURL(new Blob([shared_et(o.value)], { type: "image/svg+xml" }));
        try {
          const t = new Image();
          ((t.src = e), await t.decode());
          const u = window.document.createElement("canvas"),
            O = Math.min(1, 4096 / Math.max(t.width, t.height));
          ((u.width = Math.round(t.width * O)), (u.height = Math.round(t.height * O)));
          const w = u.getContext("2d");
          if (!w) throw new Error("无法生成平面图");
          ((w.fillStyle = "#fff"), w.fillRect(0, 0, u.width, u.height), w.drawImage(t, 0, 0, u.width, u.height));
          const _ = await new Promise((N, be) =>
            u.toBlob((se) => (se ? N(se) : be(new Error("图片生成失败"))), "image/png"),
          );
          shared_Me(`${o.value.name}-平面图.png`, _);
        } finally {
          URL.revokeObjectURL(e);
        }
      });
    }
    function Ot() {
      const l = window.open("", "_blank");
      if (!l) {
        C.value = "请允许浏览器打开桌签打印窗口";
        return;
      }
      (l.document.write(
        `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>桌签打印</title><style>body{font-family:Arial,sans-serif;margin:10mm}.plate{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;border:1px dashed #aaa;margin:3mm;font-size:22pt;break-inside:avoid;overflow-wrap:anywhere;text-align:center}@page{size:A4 landscape;margin:10mm}@media print{button{display:none}}</style></head><body><button id="print-nameplates">打印桌签正面（按方案宽、高）</button><p>正面按方案宽、高生成；请按纸张设置打印比例，大尺寸可导出桌签清单交由制作。</p>${ye.value.map((e) => `<div class="plate" style="width:${e.width * 1e3}mm;height:${e.height * 1e3}mm">${shared__e(e.label)}</div>`).join("")}</body></html>`,
      ),
        l.document.close(),
        l.document.getElementById("print-nameplates")?.addEventListener("click", () => l.print()),
        (l.opener = null));
    }
    return (
      onMounted(He),
      (l, e) => (
        openBlock(),
        createElementBlock(
          "div",
          { class: "visual-editor venue-editor", tabindex: "-1", onKeydown: Mt },
          [
            createElementVNode("header", shared_cl, [
              createElementVNode("div", null, [
                createVNode(
                  unref(RouterLink),
                  {
                    to: unref(U)
                      ? activityLocation(r, s, E)
                      : "/resources?kind=VENUE",
                  },
                  {
                    default: withCtx(() => [
                      createTextVNode("← " + toDisplayString(unref(U) ? "返回活动" : "返回共享场地"), 1),
                    ]),
                    _: 1,
                  },
                  8,
                  ["to"],
                ),
                createElementVNode("h1", null, [
                  createTextVNode(toDisplayString(unref(U) ? "活动场地布置" : "场地底图与布置"), 1),
                  createElementVNode(
                    "span",
                    shared_ml,
                    toDisplayString(
                      unref(U) ? (f.value?.activitySnapshot ? "活动独立方案" : "未保存活动方案") : "共享底图",
                    ),
                    1,
                  ),
                ]),
                createElementVNode(
                  "p",
                  null,
                  toDisplayString(unref(U) ? y.value + " · " : "") +
                    toDisplayString(f.value?.venueName || "请先关联共享场地") +
                    " · " +
                    toDisplayString(Fe.value) +
                    "㎡ · " +
                    toDisplayString(o.value.objects.length) +
                    "件物品 · " +
                    toDisplayString(Oe.value) +
                    "席",
                  1,
                ),
              ]),
              createElementVNode("div", shared_hl, [
                unref(ot)
                  ? (openBlock(), createElementBlock("span", shared_pl, "有未保存修改"))
                  : createCommentVNode("", !0),
                createElementVNode(
                  "button",
                  { class: "secondary-action", disabled: b.value || S.value, onClick: vt },
                  "重新读取",
                  8,
                  shared_gl,
                ),
                createElementVNode(
                  "button",
                  {
                    class: "secondary-action",
                    "aria-pressed": c.value,
                    onClick: e[0] || (e[0] = (t) => (c.value = !c.value)),
                  },
                  toDisplayString(c.value ? "关闭三维" : "开启三维"),
                  9,
                  shared_bl,
                ),
                !unref(U) && x.value
                  ? (openBlock(),
                    createElementBlock(
                      "button",
                      { key: 1, class: "secondary-action", disabled: b.value, onClick: mt },
                      "保存为模板",
                      8,
                      shared_fl,
                    ))
                  : createCommentVNode("", !0),
                x.value
                  ? (openBlock(),
                    createElementBlock(
                      "button",
                      { key: 2, class: "primary-action", disabled: !Pe.value, onClick: ct },
                      toDisplayString(b.value ? "正在处理…" : unref(U) ? "保存活动方案" : "保存场地底图"),
                      9,
                      shared_yl,
                    ))
                  : createCommentVNode("", !0),
              ]),
            ]),
            C.value
              ? (openBlock(), createElementBlock("p", shared_wl, toDisplayString(C.value), 1))
              : createCommentVNode("", !0),
            I.value
              ? (openBlock(), createElementBlock("p", shared_xl, toDisplayString(I.value), 1))
              : createCommentVNode("", !0),
            !S.value && !x.value && f.value
              ? (openBlock(),
                createElementBlock(
                  "p",
                  shared_kl,
                  "当前方案只读。计划中活动由项目管理人员编辑，共享底图由资源管理人员编辑。",
                ))
              : createCommentVNode("", !0),
            S.value
              ? (openBlock(), createElementBlock("div", shared_$l, "正在读取场地方案…"))
              : f.value
                ? (openBlock(),
                  createElementBlock(
                    Fragment,
                    { key: 4 },
                    [
                      unref(U) && x.value
                        ? (openBlock(),
                          createElementBlock("div", shared_Ml, [
                            createVNode(
                              Ht,
                              {
                                modelValue: M.value,
                                "onUpdate:modelValue": e[1] || (e[1] = (t) => (M.value = t)),
                                "project-id": unref(s),
                                "selected-label": f.value.venueName,
                                kind: "VENUE",
                                label: "关联场地",
                                onSelected: e[2] || (e[2] = (t) => t && Ye(t.id)),
                              },
                              null,
                              8,
                              ["modelValue", "project-id", "selected-label"],
                            ),
                            f.value.venueId
                              ? (openBlock(),
                                createElementBlock(
                                  "button",
                                  {
                                    key: 0,
                                    class: "secondary-action",
                                    disabled: b.value,
                                    onClick: e[3] || (e[3] = (t) => Ye(f.value.venueId)),
                                  },
                                  "重新从共享底图开始",
                                  8,
                                  shared_El,
                                ))
                              : createCommentVNode("", !0),
                            e[36] ||
                              (e[36] = createElementVNode(
                                "small",
                                null,
                                "保存只影响本活动；底图后续变化不会改写本活动方案。",
                                -1,
                              )),
                          ]))
                        : createCommentVNode("", !0),
                      M.value
                        ? (openBlock(),
                          createElementBlock("div", shared_Cl, [
                            createElementVNode("aside", shared_Al, [
                              e[44] || (e[44] = createElementVNode("h2", null, "物品库", -1)),
                              createElementVNode(
                                "fieldset",
                                { disabled: !x.value || b.value },
                                [
                                  createElementVNode("div", shared_Nl, [
                                    (openBlock(!0),
                                    createElementBlock(
                                      Fragment,
                                      null,
                                      renderList(
                                        unref(shared_ee),
                                        (t, u) => (
                                          openBlock(),
                                          createElementBlock(
                                            "button",
                                            { key: u, "aria-pressed": Q.value === u, onClick: (O) => gt(u) },
                                            toDisplayString(t.label),
                                            9,
                                            shared_Ol,
                                          )
                                        ),
                                      ),
                                      128,
                                    )),
                                  ]),
                                  createElementVNode(
                                    "h3",
                                    null,
                                    toDisplayString(unref(shared_ee)[Q.value].label) + "尺寸",
                                    1,
                                  ),
                                  createElementVNode("div", shared_Il, [
                                    createElementVNode("label", shared_Rl, [
                                      e[37] || (e[37] = createTextVNode("宽(m)", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "input",
                                          {
                                            "onUpdate:modelValue": e[4] || (e[4] = (t) => (ce.value = t)),
                                            type: "number",
                                            min: ".02",
                                            max: "300",
                                            step: ".05",
                                          },
                                          null,
                                          512,
                                        ),
                                        [[vModelText, ce.value, void 0, { number: !0 }]],
                                      ),
                                    ]),
                                    createElementVNode("label", shared_Vl, [
                                      e[38] || (e[38] = createTextVNode("深(m)", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "input",
                                          {
                                            "onUpdate:modelValue": e[5] || (e[5] = (t) => (me.value = t)),
                                            disabled: Q.value === "ROUND_TABLE",
                                            type: "number",
                                            min: ".02",
                                            max: "300",
                                            step: ".05",
                                          },
                                          null,
                                          8,
                                          shared_Tl,
                                        ),
                                        [[vModelText, me.value, void 0, { number: !0 }]],
                                      ),
                                    ]),
                                    createElementVNode("label", shared_Bl, [
                                      e[39] || (e[39] = createTextVNode("高(m)", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "input",
                                          {
                                            "onUpdate:modelValue": e[6] || (e[6] = (t) => (he.value = t)),
                                            type: "number",
                                            min: ".02",
                                            max: "50",
                                            step: ".05",
                                          },
                                          null,
                                          512,
                                        ),
                                        [[vModelText, he.value, void 0, { number: !0 }]],
                                      ),
                                    ]),
                                    createElementVNode("label", shared_jl, [
                                      e[40] || (e[40] = createTextVNode("数量", -1)),
                                      withDirectives(
                                        createElementVNode(
                                          "input",
                                          {
                                            "onUpdate:modelValue": e[7] || (e[7] = (t) => (K.value = t)),
                                            type: "number",
                                            min: "1",
                                            max: "300",
                                            step: "1",
                                          },
                                          null,
                                          512,
                                        ),
                                        [[vModelText, K.value, void 0, { number: !0 }]],
                                      ),
                                    ]),
                                  ]),
                                  createElementVNode("button", { class: "primary-action", onClick: bt }, "添加物品"),
                                ],
                                8,
                                shared_Ul,
                              ),
                              createElementVNode("label", shared_Ll, [
                                e[42] || (e[42] = createTextVNode("场地布局模板", -1)),
                                withDirectives(
                                  createElementVNode(
                                    "select",
                                    {
                                      "onUpdate:modelValue": e[8] || (e[8] = (t) => (oe.value = t)),
                                      disabled: !x.value || b.value,
                                      onChange: ht,
                                    },
                                    [
                                      e[41] || (e[41] = createElementVNode("option", { value: "" }, "选择模板…", -1)),
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          f.value.templates,
                                          (t) => (
                                            openBlock(),
                                            createElementBlock(
                                              "option",
                                              { key: t.id, value: t.id },
                                              toDisplayString(t.name),
                                              9,
                                              shared__l,
                                            )
                                          ),
                                        ),
                                        128,
                                      )),
                                    ],
                                    40,
                                    shared_Sl,
                                  ),
                                  [[vModelSelect, oe.value]],
                                ),
                              ]),
                              f.value.templates.length
                                ? createCommentVNode("", !0)
                                : (openBlock(),
                                  createElementBlock("p", shared_Dl, "可在共享场地保存课桌、会议或展览等常用模板。")),
                              createElementVNode("h3", null, [
                                e[43] || (e[43] = createTextVNode("对象列表 ", -1)),
                                createElementVNode("small", null, toDisplayString(o.value.objects.length), 1),
                              ]),
                              createElementVNode("div", shared_Pl, [
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    o.value.objects,
                                    (t) => (
                                      openBlock(),
                                      createElementBlock(
                                        "button",
                                        {
                                          key: t.id,
                                          class: normalizeClass({ selected: g.value.includes(t.id) }),
                                          onClick: (u) => Ve([t.id]),
                                        },
                                        [
                                          createElementVNode(
                                            "span",
                                            { style: normalizeStyle({ background: t.color }) },
                                            null,
                                            4,
                                          ),
                                          createTextVNode(toDisplayString(t.label), 1),
                                          t.locked
                                            ? (openBlock(), createElementBlock("small", shared_Xl, "锁定"))
                                            : createCommentVNode("", !0),
                                        ],
                                        10,
                                        shared_Fl,
                                      )
                                    ),
                                  ),
                                  128,
                                )),
                              ]),
                            ]),
                            createElementVNode("section", shared_Hl, [
                              createElementVNode("div", shared_Yl, [
                                createElementVNode(
                                  "button",
                                  {
                                    class: "secondary-action",
                                    disabled: !x.value || !F.value.length || b.value,
                                    onClick: Xe,
                                  },
                                  "撤销",
                                  8,
                                  shared_zl,
                                ),
                                createElementVNode(
                                  "button",
                                  {
                                    class: "secondary-action",
                                    disabled: !x.value || !le.value.length || b.value,
                                    onClick: Ie,
                                  },
                                  "重做",
                                  8,
                                  shared_ql,
                                ),
                                createElementVNode("label", shared_Kl, [
                                  withDirectives(
                                    createElementVNode(
                                      "input",
                                      {
                                        "onUpdate:modelValue": e[9] || (e[9] = (t) => (R.value = t)),
                                        type: "checkbox",
                                      },
                                      null,
                                      512,
                                    ),
                                    [[vModelCheckbox, R.value]],
                                  ),
                                  e[45] || (e[45] = createTextVNode("网格吸附", -1)),
                                ]),
                                createElementVNode("label", shared_Jl, [
                                  withDirectives(
                                    createElementVNode(
                                      "input",
                                      {
                                        "onUpdate:modelValue": e[10] || (e[10] = (t) => (G.value = t)),
                                        type: "checkbox",
                                      },
                                      null,
                                      512,
                                    ),
                                    [[vModelCheckbox, G.value]],
                                  ),
                                  e[46] || (e[46] = createTextVNode("名称", -1)),
                                ]),
                                createElementVNode(
                                  "span",
                                  null,
                                  toDisplayString(g.value.length ? `已选${g.value.length}件` : "请选择或添加物品"),
                                  1,
                                ),
                              ]),
                              createVNode(
                                VenuePlanCanvas,
                                {
                                  document: o.value,
                                  selected: g.value,
                                  editable: x.value && !b.value,
                                  snap: R.value,
                                  labels: G.value,
                                  onSelect: Ve,
                                  onBegin: ut,
                                  onMove: rt,
                                  onEnd: dt,
                                },
                                null,
                                8,
                                ["document", "selected", "editable", "snap", "labels"],
                              ),
                              c.value && st.value
                                ? (openBlock(),
                                  createBlock(unref(a), { key: 0, document: o.value }, null, 8, ["document"]))
                                : createCommentVNode("", !0),
                            ]),
                            createElementVNode("aside", shared_Gl, [
                              createElementVNode("nav", shared_Wl, [
                                (openBlock(),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    { room: "底图", object: "物品", batch: "排布", names: "桌签", inventory: "清单" },
                                    (t, u) =>
                                      createElementVNode(
                                        "button",
                                        { key: u, "aria-pressed": d.value === u, onClick: (O) => (d.value = u) },
                                        toDisplayString(t),
                                        9,
                                        shared_Zl,
                                      ),
                                  ),
                                  64,
                                )),
                              ]),
                              d.value === "room"
                                ? (openBlock(),
                                  createElementBlock(
                                    "fieldset",
                                    { key: 0, disabled: !x.value || b.value },
                                    [
                                      e[55] || (e[55] = createElementVNode("legend", null, "场地底图", -1)),
                                      createElementVNode("label", shared_en, [
                                        e[47] || (e[47] = createTextVNode("方案名称", -1)),
                                        withDirectives(
                                          createElementVNode(
                                            "input",
                                            {
                                              "onUpdate:modelValue": e[11] || (e[11] = (t) => (o.value.name = t)),
                                              maxlength: "160",
                                              onFocus: H,
                                            },
                                            null,
                                            544,
                                          ),
                                          [[vModelText, o.value.name]],
                                        ),
                                      ]),
                                      createElementVNode("div", shared_tn, [
                                        createElementVNode("label", shared_ln, [
                                          e[48] || (e[48] = createTextVNode("实际宽(m)", -1)),
                                          withDirectives(
                                            createElementVNode(
                                              "input",
                                              {
                                                "onUpdate:modelValue":
                                                  e[12] || (e[12] = (t) => (o.value.room.width = t)),
                                                type: "number",
                                                min: "1",
                                                max: "300",
                                                step: ".1",
                                                onFocus: H,
                                              },
                                              null,
                                              544,
                                            ),
                                            [[vModelText, o.value.room.width, void 0, { number: !0 }]],
                                          ),
                                        ]),
                                        createElementVNode("label", shared_nn, [
                                          e[49] || (e[49] = createTextVNode("实际长(m)", -1)),
                                          withDirectives(
                                            createElementVNode(
                                              "input",
                                              {
                                                "onUpdate:modelValue":
                                                  e[13] || (e[13] = (t) => (o.value.room.length = t)),
                                                type: "number",
                                                min: "1",
                                                max: "300",
                                                step: ".1",
                                                onFocus: H,
                                              },
                                              null,
                                              544,
                                            ),
                                            [[vModelText, o.value.room.length, void 0, { number: !0 }]],
                                          ),
                                        ]),
                                        createElementVNode("label", shared_an, [
                                          e[50] || (e[50] = createTextVNode("层高(m)", -1)),
                                          withDirectives(
                                            createElementVNode(
                                              "input",
                                              {
                                                "onUpdate:modelValue":
                                                  e[14] || (e[14] = (t) => (o.value.room.height = t)),
                                                type: "number",
                                                min: "1",
                                                max: "50",
                                                step: ".1",
                                                onFocus: H,
                                              },
                                              null,
                                              544,
                                            ),
                                            [[vModelText, o.value.room.height, void 0, { number: !0 }]],
                                          ),
                                        ]),
                                        createElementVNode("label", shared_on, [
                                          e[51] || (e[51] = createTextVNode("吸附(m)", -1)),
                                          withDirectives(
                                            createElementVNode(
                                              "select",
                                              {
                                                "onUpdate:modelValue":
                                                  e[15] || (e[15] = (t) => (o.value.room.grid = t)),
                                                onFocus: H,
                                              },
                                              [
                                                (openBlock(),
                                                createElementBlock(
                                                  Fragment,
                                                  null,
                                                  renderList([0.01, 0.05, 0.1, 0.25, 0.5, 1], (t) =>
                                                    createElementVNode(
                                                      "option",
                                                      { key: t, value: t },
                                                      toDisplayString(t),
                                                      9,
                                                      shared_sn,
                                                    ),
                                                  ),
                                                  64,
                                                )),
                                              ],
                                              544,
                                            ),
                                            [[vModelSelect, o.value.room.grid, void 0, { number: !0 }]],
                                          ),
                                        ]),
                                      ]),
                                      createElementVNode("label", shared_un, [
                                        withDirectives(
                                          createElementVNode(
                                            "input",
                                            {
                                              "onUpdate:modelValue":
                                                e[16] || (e[16] = (t) => (o.value.room.estimated = t)),
                                              type: "checkbox",
                                              onFocus: H,
                                            },
                                            null,
                                            544,
                                          ),
                                          [[vModelCheckbox, o.value.room.estimated]],
                                        ),
                                        e[52] || (e[52] = createTextVNode("尺寸为估算值，需现场复核", -1)),
                                      ]),
                                      e[56] ||
                                        (e[56] = createElementVNode(
                                          "p",
                                          { class: "editor-hint" },
                                          "以实际测得的长宽建立矩形底图，柱子、固定设施和出入口通过物品库添加并锁定。仅有面积无法确定场地形状。",
                                          -1,
                                        )),
                                      e[57] || (e[57] = createElementVNode("h3", null, "仅知道面积时", -1)),
                                      createElementVNode("label", shared_rn, [
                                        e[53] || (e[53] = createTextVNode("面积(㎡)", -1)),
                                        withDirectives(
                                          createElementVNode(
                                            "input",
                                            {
                                              "onUpdate:modelValue": e[17] || (e[17] = (t) => (W.value = t)),
                                              type: "number",
                                              min: "1",
                                              max: "90000",
                                            },
                                            null,
                                            512,
                                          ),
                                          [[vModelText, W.value, void 0, { number: !0 }]],
                                        ),
                                      ]),
                                      createElementVNode("label", shared_dn, [
                                        e[54] || (e[54] = createTextVNode("长 / 宽比例", -1)),
                                        withDirectives(
                                          createElementVNode(
                                            "input",
                                            {
                                              "onUpdate:modelValue": e[18] || (e[18] = (t) => (P.value = t)),
                                              type: "number",
                                              min: ".1",
                                              max: "10",
                                              step: ".1",
                                            },
                                            null,
                                            512,
                                          ),
                                          [[vModelText, P.value, void 0, { number: !0 }]],
                                        ),
                                      ]),
                                      createElementVNode(
                                        "button",
                                        { class: "secondary-action", onClick: pt },
                                        "生成估算底图",
                                      ),
                                      e[58] ||
                                        (e[58] = createElementVNode(
                                          "p",
                                          { class: "editor-hint" },
                                          "生成后保留现有物品，越界项会提示调整。",
                                          -1,
                                        )),
                                    ],
                                    8,
                                    shared_Ql,
                                  ))
                                : d.value === "object" && X.value
                                  ? (openBlock(),
                                    createElementBlock(
                                      "fieldset",
                                      { key: 1, disabled: !x.value || b.value },
                                      [
                                        createElementVNode(
                                          "legend",
                                          null,
                                          toDisplayString(
                                            g.value.length > 1 ? `已选${g.value.length}件，属性编辑首件` : "物品属性",
                                          ),
                                          1,
                                        ),
                                        createElementVNode("label", shared_cn, [
                                          e[59] || (e[59] = createTextVNode("名称 / 桌签文字", -1)),
                                          withDirectives(
                                            createElementVNode(
                                              "input",
                                              {
                                                "onUpdate:modelValue": e[19] || (e[19] = (t) => (X.value.label = t)),
                                                maxlength: "160",
                                                onFocus: H,
                                              },
                                              null,
                                              544,
                                            ),
                                            [[vModelText, X.value.label]],
                                          ),
                                        ]),
                                        createElementVNode("div", shared_mn, [
                                          (openBlock(),
                                          createElementBlock(
                                            Fragment,
                                            null,
                                            renderList(
                                              {
                                                x: "横坐标(m)",
                                                y: "纵坐标(m)",
                                                width: "宽(m)",
                                                length: "深(m)",
                                                height: "高(m)",
                                                rotation: "旋转(°)",
                                                seats: "座位数",
                                              },
                                              (t, u) =>
                                                createElementVNode("label", { key: u, class: "editor-label" }, [
                                                  createTextVNode(toDisplayString(t), 1),
                                                  withDirectives(
                                                    createElementVNode(
                                                      "input",
                                                      {
                                                        "onUpdate:modelValue": (O) => (X.value[u] = O),
                                                        type: "number",
                                                        step: u === "seats" ? 1 : u === "rotation" ? 5 : 0.05,
                                                        min:
                                                          u === "rotation"
                                                            ? -360
                                                            : u === "width" || u === "length" || u === "height"
                                                              ? 0.02
                                                              : 0,
                                                        max:
                                                          u === "rotation"
                                                            ? 360
                                                            : u === "seats"
                                                              ? 100
                                                              : u === "height"
                                                                ? 50
                                                                : 300,
                                                        onFocus: H,
                                                      },
                                                      null,
                                                      40,
                                                      shared_hn,
                                                    ),
                                                    [[vModelText, X.value[u], void 0, { number: !0 }]],
                                                  ),
                                                ]),
                                            ),
                                            64,
                                          )),
                                        ]),
                                        createElementVNode("label", shared_pn, [
                                          e[60] || (e[60] = createTextVNode("颜色", -1)),
                                          withDirectives(
                                            createElementVNode(
                                              "input",
                                              {
                                                "onUpdate:modelValue": e[20] || (e[20] = (t) => (X.value.color = t)),
                                                type: "color",
                                                onFocus: H,
                                              },
                                              null,
                                              544,
                                            ),
                                            [[vModelText, X.value.color]],
                                          ),
                                        ]),
                                        createElementVNode("label", shared_gn, [
                                          withDirectives(
                                            createElementVNode(
                                              "input",
                                              {
                                                "onUpdate:modelValue": e[21] || (e[21] = (t) => (X.value.locked = t)),
                                                type: "checkbox",
                                                onFocus: H,
                                              },
                                              null,
                                              544,
                                            ),
                                            [[vModelCheckbox, X.value.locked]],
                                          ),
                                          e[61] || (e[61] = createTextVNode("锁定物品位置", -1)),
                                        ]),
                                        createElementVNode("div", shared_bn, [
                                          createElementVNode(
                                            "button",
                                            { class: "secondary-action", onClick: wt },
                                            "复制选中",
                                          ),
                                          createElementVNode(
                                            "button",
                                            { class: "secondary-action", onClick: e[22] || (e[22] = (t) => $t(90)) },
                                            "旋转90°",
                                          ),
                                          createElementVNode(
                                            "button",
                                            { class: "secondary-action", disabled: g.value.length < 2, onClick: xt },
                                            "编为一组",
                                            8,
                                            shared_fn,
                                          ),
                                          createElementVNode(
                                            "button",
                                            { class: "secondary-action", onClick: kt },
                                            "解除分组",
                                          ),
                                          createElementVNode(
                                            "button",
                                            {
                                              class: "secondary-action",
                                              disabled: g.value.length < 2,
                                              onClick: e[23] || (e[23] = (t) => qe("x")),
                                            },
                                            "左右居中",
                                            8,
                                            shared_yn,
                                          ),
                                          createElementVNode(
                                            "button",
                                            {
                                              class: "secondary-action",
                                              disabled: g.value.length < 2,
                                              onClick: e[24] || (e[24] = (t) => qe("y")),
                                            },
                                            "上下对齐",
                                            8,
                                            shared_wn,
                                          ),
                                          createElementVNode(
                                            "button",
                                            { class: "secondary-action danger-text", onClick: ze },
                                            "删除未锁定项",
                                          ),
                                        ]),
                                        e[62] ||
                                          (e[62] = createElementVNode(
                                            "p",
                                            { class: "editor-hint" },
                                            "按方向键微调，Shift以1米移动；Delete删除未锁定项，Ctrl+Z撤销。桌签放到桌面范围内会在三维中抬升到桌面。",
                                            -1,
                                          )),
                                      ],
                                      8,
                                      shared_vn,
                                    ))
                                  : d.value === "object"
                                    ? (openBlock(),
                                      createElementBlock(
                                        "p",
                                        shared_xn,
                                        "点击画布或对象列表选择物品。Shift点击可多选，整组拖动保持内部距离。",
                                      ))
                                    : d.value === "batch"
                                      ? (openBlock(),
                                        createElementBlock(
                                          "fieldset",
                                          { key: 3, disabled: !x.value || b.value },
                                          [
                                            e[64] || (e[64] = createElementVNode("legend", null, "批量生成排布", -1)),
                                            createElementVNode("label", shared_$n, [
                                              e[63] || (e[63] = createTextVNode("场景", -1)),
                                              withDirectives(
                                                createElementVNode(
                                                  "select",
                                                  {
                                                    "onUpdate:modelValue":
                                                      e[25] || (e[25] = (t) => (te.value.pattern = t)),
                                                    onChange: ft,
                                                  },
                                                  [
                                                    (openBlock(!0),
                                                    createElementBlock(
                                                      Fragment,
                                                      null,
                                                      renderList(
                                                        unref(shared_Kt),
                                                        (t, u) => (
                                                          openBlock(),
                                                          createElementBlock(
                                                            "option",
                                                            { key: u, value: u },
                                                            toDisplayString(t),
                                                            9,
                                                            shared_Mn,
                                                          )
                                                        ),
                                                      ),
                                                      128,
                                                    )),
                                                  ],
                                                  544,
                                                ),
                                                [[vModelSelect, te.value.pattern]],
                                              ),
                                            ]),
                                            createElementVNode("div", shared_En, [
                                              (openBlock(),
                                              createElementBlock(
                                                Fragment,
                                                null,
                                                renderList(
                                                  {
                                                    rows: "排数",
                                                    columns: "每排组数",
                                                    startX: "起点X(m)",
                                                    startY: "起点Y(m)",
                                                    gapX: "横向间隔(m)",
                                                    gapY: "纵向间隔(m)",
                                                    width: "桌 / 物品宽(m)",
                                                    length: "桌 / 物品深(m)",
                                                    height: "桌 / 物品高(m)",
                                                    chairs: "每组椅子",
                                                  },
                                                  (t, u) =>
                                                    createElementVNode("label", { key: u, class: "editor-label" }, [
                                                      createTextVNode(toDisplayString(t), 1),
                                                      withDirectives(
                                                        createElementVNode(
                                                          "input",
                                                          {
                                                            "onUpdate:modelValue": (O) => (te.value[u] = O),
                                                            type: "number",
                                                            step: ["rows", "columns", "chairs"].includes(u) ? 1 : 0.05,
                                                            min: "0",
                                                          },
                                                          null,
                                                          8,
                                                          shared_Cn,
                                                        ),
                                                        [[vModelText, te.value[u], void 0, { number: !0 }]],
                                                      ),
                                                    ]),
                                                ),
                                                64,
                                              )),
                                            ]),
                                            e[65] ||
                                              (e[65] = createElementVNode(
                                                "p",
                                                { class: "editor-hint" },
                                                "起点是第一组桌子或椅子的中心。U形及回字按边缘组生成，生成时保留已有物品；超出边界会整批拒绝。",
                                                -1,
                                              )),
                                            createElementVNode(
                                              "button",
                                              { class: "primary-action", onClick: yt },
                                              "添加批量布局",
                                            ),
                                          ],
                                          8,
                                          shared_kn,
                                        ))
                                      : d.value === "names"
                                        ? (openBlock(),
                                          createElementBlock(
                                            "fieldset",
                                            { key: 4, disabled: !x.value || b.value },
                                            [
                                              e[73] || (e[73] = createElementVNode("legend", null, "桌签配置", -1)),
                                              createElementVNode("label", shared_Un, [
                                                e[66] || (e[66] = createTextVNode("桌签文字（每行一张）", -1)),
                                                withDirectives(
                                                  createElementVNode(
                                                    "textarea",
                                                    {
                                                      "onUpdate:modelValue": e[26] || (e[26] = (t) => (ve.value = t)),
                                                      rows: "7",
                                                      placeholder: "张三\\n某某企业\\n嘉宾席",
                                                    },
                                                    null,
                                                    512,
                                                  ),
                                                  [[vModelText, ve.value]],
                                                ),
                                              ]),
                                              unref(U)
                                                ? (openBlock(),
                                                  createElementBlock(
                                                    "button",
                                                    { key: 0, class: "secondary-action", onClick: At },
                                                    "从正式名单读取姓名",
                                                  ))
                                                : createCommentVNode("", !0),
                                              createElementVNode("div", shared_Nn, [
                                                createElementVNode("label", shared_On, [
                                                  e[67] || (e[67] = createTextVNode("宽(m)", -1)),
                                                  withDirectives(
                                                    createElementVNode(
                                                      "input",
                                                      {
                                                        "onUpdate:modelValue": e[27] || (e[27] = (t) => (q.value = t)),
                                                        type: "number",
                                                        min: ".02",
                                                        max: "3",
                                                        step: ".01",
                                                      },
                                                      null,
                                                      512,
                                                    ),
                                                    [[vModelText, q.value, void 0, { number: !0 }]],
                                                  ),
                                                ]),
                                                createElementVNode("label", shared_In, [
                                                  e[68] || (e[68] = createTextVNode("深(m)", -1)),
                                                  withDirectives(
                                                    createElementVNode(
                                                      "input",
                                                      {
                                                        "onUpdate:modelValue": e[28] || (e[28] = (t) => (Z.value = t)),
                                                        type: "number",
                                                        min: ".02",
                                                        max: "3",
                                                        step: ".01",
                                                      },
                                                      null,
                                                      512,
                                                    ),
                                                    [[vModelText, Z.value, void 0, { number: !0 }]],
                                                  ),
                                                ]),
                                                createElementVNode("label", shared_Rn, [
                                                  e[69] || (e[69] = createTextVNode("高(m)", -1)),
                                                  withDirectives(
                                                    createElementVNode(
                                                      "input",
                                                      {
                                                        "onUpdate:modelValue": e[29] || (e[29] = (t) => (fe.value = t)),
                                                        type: "number",
                                                        min: ".02",
                                                        max: "3",
                                                        step: ".01",
                                                      },
                                                      null,
                                                      512,
                                                    ),
                                                    [[vModelText, fe.value, void 0, { number: !0 }]],
                                                  ),
                                                ]),
                                                createElementVNode("label", shared_Vn, [
                                                  e[70] || (e[70] = createTextVNode("背景色", -1)),
                                                  withDirectives(
                                                    createElementVNode(
                                                      "input",
                                                      {
                                                        "onUpdate:modelValue": e[30] || (e[30] = (t) => (Ue.value = t)),
                                                        type: "color",
                                                      },
                                                      null,
                                                      512,
                                                    ),
                                                    [[vModelText, Ue.value]],
                                                  ),
                                                ]),
                                              ]),
                                              createElementVNode(
                                                "button",
                                                { class: "primary-action", onClick: Et },
                                                "生成桌签",
                                              ),
                                              e[74] ||
                                                (e[74] = createElementVNode(
                                                  "p",
                                                  { class: "editor-hint" },
                                                  "有桌子时依次放在桌面，无桌子时排列在地面，可再拖动和改名。",
                                                  -1,
                                                )),
                                              e[75] || (e[75] = createElementVNode("h3", null, "批量编号文字", -1)),
                                              createElementVNode("label", shared_Tn, [
                                                e[71] || (e[71] = createTextVNode("前缀", -1)),
                                                withDirectives(
                                                  createElementVNode(
                                                    "input",
                                                    {
                                                      "onUpdate:modelValue": e[31] || (e[31] = (t) => (Ae.value = t)),
                                                      maxlength: "100",
                                                    },
                                                    null,
                                                    512,
                                                  ),
                                                  [[vModelText, Ae.value]],
                                                ),
                                              ]),
                                              createElementVNode("label", shared_Bn, [
                                                e[72] || (e[72] = createTextVNode("数量", -1)),
                                                withDirectives(
                                                  createElementVNode(
                                                    "input",
                                                    {
                                                      "onUpdate:modelValue": e[32] || (e[32] = (t) => (K.value = t)),
                                                      type: "number",
                                                      min: "1",
                                                      max: "300",
                                                    },
                                                    null,
                                                    512,
                                                  ),
                                                  [[vModelText, K.value, void 0, { number: !0 }]],
                                                ),
                                              ]),
                                              createElementVNode(
                                                "button",
                                                { class: "secondary-action", onClick: Ct },
                                                "生成文字列表",
                                              ),
                                            ],
                                            8,
                                            shared_An,
                                          ))
                                        : d.value === "inventory"
                                          ? (openBlock(),
                                            createElementBlock("section", shared_jn, [
                                              e[77] || (e[77] = createElementVNode("h2", null, "物料清单", -1)),
                                              createElementVNode(
                                                "p",
                                                shared_Ln,
                                                toDisplayString(Fe.value) +
                                                  "㎡ · " +
                                                  toDisplayString(Oe.value) +
                                                  "席 · " +
                                                  toDisplayString(ye.value.length) +
                                                  "张桌签。桌子的座位数默认为0，避免与椅子重复统计。",
                                                1,
                                              ),
                                              (openBlock(!0),
                                              createElementBlock(
                                                Fragment,
                                                null,
                                                renderList(
                                                  De.value,
                                                  (t, u) => (
                                                    openBlock(),
                                                    createElementBlock("div", { class: "venue-material", key: u }, [
                                                      createElementVNode(
                                                        "strong",
                                                        null,
                                                        toDisplayString(t.label) + " × " + toDisplayString(t.quantity),
                                                        1,
                                                      ),
                                                      createElementVNode(
                                                        "small",
                                                        null,
                                                        toDisplayString(t.width) +
                                                          " × " +
                                                          toDisplayString(t.length) +
                                                          " × " +
                                                          toDisplayString(t.height) +
                                                          "m",
                                                        1,
                                                      ),
                                                    ])
                                                  ),
                                                ),
                                                128,
                                              )),
                                              createElementVNode("div", shared_Sn, [
                                                createElementVNode(
                                                  "button",
                                                  { class: "secondary-action", onClick: Ut },
                                                  "导出物料CSV",
                                                ),
                                                createElementVNode(
                                                  "button",
                                                  { class: "secondary-action", onClick: Nt },
                                                  "导出桌签CSV",
                                                ),
                                                createElementVNode(
                                                  "button",
                                                  {
                                                    class: "secondary-action",
                                                    onClick: e[33] || (e[33] = (t) => Ke()),
                                                  },
                                                  "导出平面SVG",
                                                ),
                                                createElementVNode(
                                                  "button",
                                                  {
                                                    class: "secondary-action",
                                                    disabled: b.value,
                                                    onClick: e[34] || (e[34] = (t) => Ke(!0)),
                                                  },
                                                  "导出平面PNG",
                                                  8,
                                                  shared__n,
                                                ),
                                                createElementVNode(
                                                  "button",
                                                  {
                                                    class: "secondary-action",
                                                    disabled: !ye.value.length,
                                                    onClick: Ot,
                                                  },
                                                  "打印桌签",
                                                  8,
                                                  shared_Dn,
                                                ),
                                              ]),
                                              createElementVNode("h3", null, [
                                                e[76] || (e[76] = createTextVNode("布局提示 ", -1)),
                                                createElementVNode("span", null, toDisplayString(ne.value.length), 1),
                                              ]),
                                              ne.value.length
                                                ? createCommentVNode("", !0)
                                                : (openBlock(),
                                                  createElementBlock(
                                                    "p",
                                                    shared_Pn,
                                                    "未发现越界或明显重叠。通道宽度、疏散要求及现场设施仍需按实际条件核对。",
                                                  )),
                                              (openBlock(!0),
                                              createElementBlock(
                                                Fragment,
                                                null,
                                                renderList(
                                                  ne.value.slice(0, 100),
                                                  (t, u) => (
                                                    openBlock(),
                                                    createElementBlock(
                                                      "button",
                                                      {
                                                        key: u,
                                                        class: normalizeClass([
                                                          "venue-issue",
                                                          { blocking: t.blocking },
                                                        ]),
                                                        onClick: (O) => Ve([t.id, ...(t.other ? [t.other] : [])]),
                                                      },
                                                      toDisplayString(t.message),
                                                      11,
                                                      shared_Fn,
                                                    )
                                                  ),
                                                ),
                                                128,
                                              )),
                                            ]))
                                          : createCommentVNode("", !0),
                              ne.value.length && d.value !== "inventory"
                                ? (openBlock(),
                                  createElementBlock(
                                    "button",
                                    {
                                      key: 6,
                                      class: "venue-issue",
                                      onClick: e[35] || (e[35] = (t) => (d.value = "inventory")),
                                    },
                                    toDisplayString(ne.value.filter((t) => t.blocking).length) +
                                      "项需调整 · " +
                                      toDisplayString(ne.value.filter((t) => !t.blocking).length) +
                                      "项重叠提示，查看清单",
                                    1,
                                  ))
                                : createCommentVNode("", !0),
                              o.value.room.estimated
                                ? (openBlock(),
                                  createElementBlock("p", shared_Xn, "估算底图，请核对实际长宽和固定设施。"))
                                : createCommentVNode("", !0),
                            ]),
                          ]))
                        : (openBlock(),
                          createElementBlock(
                            "p",
                            shared_Hn,
                            toDisplayString(
                              x.value
                                ? "请先选择共享资源中的场地，再开始设计活动布置。"
                                : "此活动尚未关联场地布置方案。",
                            ),
                            1,
                          )),
                    ],
                    64,
                  ))
                : createCommentVNode("", !0),
          ],
          32,
        )
      )
    );
  },
});
const VenueLayoutView = nt(VenueLayoutViewDefinition, [["__scopeId", "data-v-07d178ab"]]);

export default VenueLayoutView;
</script>
