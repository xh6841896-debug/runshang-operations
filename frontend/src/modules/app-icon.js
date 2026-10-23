// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

const shared_u = ["width", "height"];
const shared_h = { key: 1, d: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" };
const shared_m = { key: 6, d: "M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M15 8l4 4-4 4M8 12h11" };
const shared_y = { key: 7, d: "M4 7h16M4 12h16M4 17h16" };
const shared_k = { key: 8, d: "m6 6 12 12M18 6 6 18" };
const shared_v = { key: 9, d: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" };
const shared_r = { key: 11, d: "M5 12h14m-5-5 5 5-5 5" };
const shared_x = {
  key: 13,
  d: "m3 3 18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M9.9 5.2A10.6 10.6 0 0 1 12 5c6 0 9.5 7 9.5 7a16 16 0 0 1-2.2 3.1M6.2 6.3C3.8 8 2.5 12 2.5 12s3.5 7 9.5 7c1.2 0 2.3-.3 3.3-.7",
};
const shared_s = { key: 15, d: "m5 12 4 4L19 6" };
const shared_a = { key: 20, d: "m9 18 6-6-6-6" };
const shared_o = { key: 21, d: "m15 18-6-6 6-6" };
const shared_g = { key: 31, d: "m6 3 3 4-2 3a15 15 0 0 0 7 7l3-2 4 3-1 3C10 23 1 14 3 4Z" };
const shared_w = { key: 33, d: "M12 5v14M5 12h14" };
const shared_f = { key: 34, d: "M3 3v18h18M7 16v-4M12 16V7M17 16v-7" };
const shared_Z = { key: 35, d: "M5 22V3c5-4 9 4 14 0v11c-5 4-9-4-14 0" };
const shared_V = { key: 36, d: "M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01" };
const shared_L = { key: 40, d: "m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z" };
const shared_H = { key: 41, d: "m2 9 10-6 10 6-10 6-10-6ZM6 12v6c4 3 8 3 12 0v-6M22 9v8" };

export {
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
};
export { default as _ } from "../components/AppIcon.vue";
