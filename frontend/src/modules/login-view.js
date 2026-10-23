// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/LoginView.css";
import { openBlock, createElementBlock, createStaticVNode } from "./runtime.js";
import { _ as pe } from "./component-options.js";
const shared_he = {};
const shared_be = { class: "login-visual", "aria-hidden": "true" };
function shared_me(N, y) {
  return (
    openBlock(),
    createElementBlock("div", shared_be, [
      ...(y[0] ||
        (y[0] = [
          createStaticVNode(
            '<svg class="login-visual-art" viewBox="0 0 600 620" fill="none" xmlns="http://www.w3.org/2000/svg" data-v-152f0cc0><defs data-v-152f0cc0><linearGradient id="lv-orbit" x1="100" y1="180" x2="510" y2="480" gradientUnits="userSpaceOnUse" data-v-152f0cc0><stop stop-color="#9ADBD4" data-v-152f0cc0></stop><stop offset="1" stop-color="#BCD9EF" data-v-152f0cc0></stop></linearGradient><linearGradient id="lv-front" x1="189" y1="198" x2="410" y2="480" gradientUnits="userSpaceOnUse" data-v-152f0cc0><stop stop-color="#FFF" data-v-152f0cc0></stop><stop offset="1" stop-color="#E1F1F0" data-v-152f0cc0></stop></linearGradient><linearGradient id="lv-side" x1="408" y1="230" x2="458" y2="430" gradientUnits="userSpaceOnUse" data-v-152f0cc0><stop stop-color="#C4E5E1" data-v-152f0cc0></stop><stop offset="1" stop-color="#9BC9D2" data-v-152f0cc0></stop></linearGradient><linearGradient id="lv-top" x1="154" y1="130" x2="413" y2="260" gradientUnits="userSpaceOnUse" data-v-152f0cc0><stop stop-color="#FFF" data-v-152f0cc0></stop><stop offset="1" stop-color="#E1F5F0" data-v-152f0cc0></stop></linearGradient><linearGradient id="lv-green" x1="190" y1="300" x2="370" y2="400" gradientUnits="userSpaceOnUse" data-v-152f0cc0><stop stop-color="#4FAFA6" data-v-152f0cc0></stop><stop offset="1" stop-color="#73C8BB" data-v-152f0cc0></stop></linearGradient><linearGradient id="lv-blue" x1="129" y1="190" x2="230" y2="310" gradientUnits="userSpaceOnUse" data-v-152f0cc0><stop stop-color="#8CB8DC" data-v-152f0cc0></stop><stop offset="1" stop-color="#C8E2F2" data-v-152f0cc0></stop></linearGradient><radialGradient id="lv-floor" data-v-152f0cc0><stop stop-color="#A2CDC7" stop-opacity=".38" data-v-152f0cc0></stop><stop offset="1" stop-color="#A2CDC7" stop-opacity="0" data-v-152f0cc0></stop></radialGradient><filter id="lv-shadow" x="-30%" y="-30%" width="170%" height="170%" data-v-152f0cc0><feDropShadow dx="0" dy="16" stdDeviation="12" flood-color="#4C8A85" flood-opacity=".12" data-v-152f0cc0></feDropShadow></filter><filter id="lv-small-shadow" x="-40%" y="-40%" width="180%" height="200%" data-v-152f0cc0><feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#4C8A85" flood-opacity=".12" data-v-152f0cc0></feDropShadow></filter></defs><ellipse cx="305" cy="486" rx="228" ry="62" fill="url(#lv-floor)" data-v-152f0cc0></ellipse><g class="visual-orbit" data-v-152f0cc0><ellipse cx="303" cy="322" rx="248" ry="157" transform="rotate(-23 303 322)" stroke="url(#lv-orbit)" stroke-width="1.5" stroke-dasharray="4 8" data-v-152f0cc0></ellipse><ellipse cx="303" cy="322" rx="255" ry="174" transform="rotate(29 303 322)" stroke="url(#lv-orbit)" stroke-opacity=".6" data-v-152f0cc0></ellipse></g><g class="visual-workspace" filter="url(#lv-shadow)" data-v-152f0cc0><path d="M159 207 334 139 448 205 274 275Z" fill="url(#lv-top)" stroke="#FFF" stroke-width="2" data-v-152f0cc0></path><path d="m274 275 174-70v212l-174 72Z" fill="url(#lv-side)" stroke="#C2DDD9" stroke-width="1.5" data-v-152f0cc0></path><path d="m159 207 115 68v214l-115-67Z" fill="url(#lv-front)" stroke="#FFF" stroke-width="2" data-v-152f0cc0></path><path d="m177 251 78 45v14l-78-46Z" fill="#B8DDD5" data-v-152f0cc0></path><path d="m177 280 58 34v7l-58-34Z" fill="#D1E7E2" data-v-152f0cc0></path><path d="m177 302 68 40v7l-68-39Z" fill="#D1E7E2" data-v-152f0cc0></path><path d="m177 364 78 45v36l-78-45Z" fill="#E2F0E9" data-v-152f0cc0></path><path d="m187 386 12 7v-12l-12-7Z" fill="#71BBA9" data-v-152f0cc0></path><path d="m206 397 12 7v-21l-12-7Z" fill="#8CC9B9" data-v-152f0cc0></path><path d="m225 408 12 7v-31l-12-7Z" fill="#A6D7C7" data-v-152f0cc0></path><path d="m293 293 133-53v130l-133 53Z" fill="#F7FCFB" stroke="#DEEEEA" data-v-152f0cc0></path><path d="m309 308 64-26" stroke="#ADCFC9" stroke-width="6" stroke-linecap="round" data-v-152f0cc0></path><path d="m309 328 97-39" stroke="#E0EDE9" stroke-width="4" stroke-linecap="round" data-v-152f0cc0></path><path d="m309 350 97-39" stroke="#E0EDE9" stroke-width="10" stroke-linecap="round" data-v-152f0cc0></path><path class="visual-progress" d="m309 350 65-26" stroke="url(#lv-green)" stroke-width="10" stroke-linecap="round" data-v-152f0cc0></path><path d="m309 377 97-39" stroke="#E0EDE9" stroke-width="10" stroke-linecap="round" data-v-152f0cc0></path><path d="m309 377 38-15" stroke="#A8C9E2" stroke-width="10" stroke-linecap="round" data-v-152f0cc0></path><path d="m293 445 99-40" stroke="#D8EAE5" stroke-width="6" stroke-linecap="round" data-v-152f0cc0></path><path d="m293 461 55-22" stroke="#C5DFD8" stroke-width="4" stroke-linecap="round" data-v-152f0cc0></path><path d="m196 207 81 47 124-49-81-47Z" fill="#F0F8F4" data-v-152f0cc0></path><path d="m229 203 48 28 61-24-48-28Z" fill="#CEE8DF" data-v-152f0cc0></path><path d="m250 203 27 16 36-14-27-16Z" fill="#71BBA9" data-v-152f0cc0></path></g><g class="visual-note" filter="url(#lv-small-shadow)" data-v-152f0cc0><rect x="104" y="177" width="109" height="126" rx="17" transform="rotate(-12 104 177)" fill="#FFF" stroke="#E0EEEA" data-v-152f0cc0></rect><rect x="125" y="195" width="33" height="33" rx="9" transform="rotate(-12 125 195)" fill="url(#lv-blue)" data-v-152f0cc0></rect><path d="m134 209 5 5 9-13" stroke="#FFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" data-v-152f0cc0></path><path d="m135 248 56-12m-52 30 42-9" stroke="#CDDFE2" stroke-width="5" stroke-linecap="round" data-v-152f0cc0></path><circle cx="184" cy="278" r="9" fill="#EDF7F2" data-v-152f0cc0></circle><path d="m180 278 3 3 5-6" stroke="#6BAF95" stroke-width="1.5" stroke-linecap="round" data-v-152f0cc0></path></g><g class="visual-people" filter="url(#lv-small-shadow)" data-v-152f0cc0><rect x="379" y="343" width="126" height="76" rx="17" transform="rotate(9 379 343)" fill="#FFF" stroke="#E0EEEA" data-v-152f0cc0></rect><circle cx="402" cy="378" r="16" fill="#DCEFEB" data-v-152f0cc0></circle><circle cx="402" cy="373" r="4.5" fill="#79B5A8" data-v-152f0cc0></circle><path d="M393 385c0-9 18-9 18 0" fill="#79B5A8" data-v-152f0cc0></path><circle cx="432" cy="383" r="16" fill="#E3EDF7" data-v-152f0cc0></circle><circle cx="432" cy="378" r="4.5" fill="#8AAAC9" data-v-152f0cc0></circle><path d="M423 390c0-9 18-9 18 0" fill="#8AAAC9" data-v-152f0cc0></path><circle cx="462" cy="388" r="16" fill="#F5ECD9" data-v-152f0cc0></circle><circle cx="462" cy="383" r="4.5" fill="#C6AD76" data-v-152f0cc0></circle><path d="M453 395c0-9 18-9 18 0" fill="#C6AD76" data-v-152f0cc0></path></g><g class="visual-spark" data-v-152f0cc0><circle cx="442" cy="159" r="16" fill="#F4DBA8" data-v-152f0cc0></circle><circle cx="442" cy="159" r="7" fill="#FFF4D9" data-v-152f0cc0></circle><path d="M442 128v-8m0 78v-8m31-31h8m-78 0h8" stroke="#E8CEA0" stroke-width="2" stroke-linecap="round" data-v-152f0cc0></path></g><circle class="visual-dot visual-dot-one" cx="108" cy="411" r="7" fill="#87C9BC" data-v-152f0cc0></circle><circle class="visual-dot visual-dot-two" cx="493" cy="273" r="5" fill="#9BBEDC" data-v-152f0cc0></circle><circle class="visual-dot visual-dot-three" cx="260" cy="117" r="4" fill="#AFCFC6" data-v-152f0cc0></circle></svg>',
            1,
          ),
        ])),
    ])
  );
}
const shared_ge = pe(shared_he, [
  ["render", shared_me],
  ["__scopeId", "data-v-152f0cc0"],
]);
const shared_ye = ["data-motion"];
const shared_ke = { key: 0, class: "business-transition", role: "status", "aria-live": "polite" };
const shared_we = { class: "business-header" };
const shared_xe = { class: "business-brand", "aria-label": "润商网络项目管理系统" };
const shared__e = ["src"];
const shared_ze = { class: "business-stage" };
const shared_Ee = ["aria-busy"];
const shared_Fe = { class: "business-visual-panel" };
const shared_Ce = { class: "business-form-panel" };
const shared_De = { key: 0, id: "login-error", role: "alert", class: "business-error" };
const shared_Be = { key: 1, role: "status", class: "business-notice" };
const shared_Ae = { class: "business-field" };
const shared_Me = { class: "business-input" };
const shared_Se = ["aria-describedby"];
const shared_Ue = { class: "business-field" };
const shared_Ze = { class: "business-input" };
const shared_Ge = ["type", "aria-describedby"];
const shared_Te = ["aria-label", "aria-pressed"];
const shared_Ve = { viewBox: "0 0 24 24", "aria-hidden": "true" };
const shared_qe = { key: 0, d: "m3 3 18 18" };
const shared_Oe = { class: "business-verification" };
const shared_Pe = ["disabled"];
const shared_Le = { "aria-live": "polite" };
const shared_Ne = { class: "business-form-options" };
const shared_Ie = { class: "business-remember" };
const shared_Ke = ["aria-expanded"];
const shared_Re = { key: 2, id: "login-help", class: "business-notice", role: "status" };
const shared_We = ["disabled"];
const shared_$e = { id: "verification-hint", class: "business-sr-only" };
const shared_je = { class: "business-dialog-heading" };
const shared_He = { id: "puzzle-title" };
const shared_Je = ["aria-busy"];
const shared_Qe = { class: "business-puzzle-image" };
const shared_Xe = ["src"];
const shared_Ye = ["src"];
const shared_es = { key: 1, class: "business-puzzle-status", role: "status" };
const shared_ss = {
  key: 2,
  class: "business-puzzle-status business-puzzle-success",
  role: "status",
  "aria-live": "polite",
};
const shared_as = { key: 3, class: "business-puzzle-status" };
const shared_ts = { for: "login-slide" };
const shared_ls = ["disabled", "aria-valuetext", "onKeydown"];
const shared_is = { id: "puzzle-help", class: "business-sr-only" };
const shared_os = { key: 0, role: "alert", class: "business-error" };
const shared_rs = { class: "business-puzzle-actions" };
const shared_ns = ["disabled"];
const shared_ds = ["disabled"];
const shared_cs = 1400;

export {
  shared_he,
  shared_be,
  shared_me,
  shared_ge,
  shared_ye,
  shared_ke,
  shared_we,
  shared_xe,
  shared__e,
  shared_ze,
  shared_Ee,
  shared_Fe,
  shared_Ce,
  shared_De,
  shared_Be,
  shared_Ae,
  shared_Me,
  shared_Se,
  shared_Ue,
  shared_Ze,
  shared_Ge,
  shared_Te,
  shared_Ve,
  shared_qe,
  shared_Oe,
  shared_Pe,
  shared_Le,
  shared_Ne,
  shared_Ie,
  shared_Ke,
  shared_Re,
  shared_We,
  shared_$e,
  shared_je,
  shared_He,
  shared_Je,
  shared_Qe,
  shared_Xe,
  shared_Ye,
  shared_es,
  shared_ss,
  shared_as,
  shared_ts,
  shared_ls,
  shared_is,
  shared_os,
  shared_rs,
  shared_ns,
  shared_ds,
  shared_cs,
};
export { default as default } from "../views/LoginView.vue";
