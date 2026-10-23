// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

import { apiRequest } from "./runtime.js";
async function shared_w(l, r, a = 10, t = 25) {
  return shared_M(
    (o) => {
      const [s, c = ""] = l.split("?"),
        n = new URLSearchParams(c);
      return (n.set("page", String(o)), apiRequest(`${s}?${n}`));
    },
    r,
    a,
    t,
  );
}
async function shared_M(l, r, a, t = 25) {
  const o = r * a,
    s = Math.floor(o / t),
    c = await l(s),
    n = Math.min(Math.floor((o + a - 1) / t), Math.floor(Math.max(0, c.total - 1) / t)),
    h = await Promise.all(Array.from({ length: Math.max(0, n - s) }, (i, m) => l(s + m + 1))),
    f = o - s * t;
  return { items: [c, ...h].flatMap((i) => i.items).slice(f, f + a), total: c.total, page: r };
}
async function shared_x(l, r, a, t = 25) {
  const o = r * a,
    s = Math.floor(o / t),
    c = Math.floor((o + a) / t),
    n = [];
  for (let f = s; f <= c; f++) {
    const i = await l(f);
    if ((n.push(...i), i.length < t)) break;
  }
  const h = o - s * t;
  return { items: n.slice(h, h + a), page: r, hasNext: n.length > h + a };
}

export { shared_w, shared_M, shared_x };
export { shared_M as a };
export { shared_x as b };
export { shared_w as r };
