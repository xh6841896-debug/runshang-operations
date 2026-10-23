// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/races.css";
import { apiRequest } from "./runtime.js";
const shared_u = () => ({ width: 1280, height: 1152, fit: "CONTAIN", zoom: 100, offsetX: 0, offsetY: 0 });
const shared_l = { ROUND2: "第二环节", QUALIFIED: "晋级展示", ROUND3: "第三环节", AWARDS: "颁奖展示" };
const shared_n = (e) => ({ body: JSON.stringify(e) });
function shared_d() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const e = crypto.getRandomValues(new Uint8Array(16));
  ((e[6] = (e[6] & 15) | 64), (e[8] = (e[8] & 63) | 128));
  const r = Array.from(e, (a) => a.toString(16).padStart(2, "0")).join("");
  return `${r.slice(0, 8)}-${r.slice(8, 12)}-${r.slice(12, 16)}-${r.slice(16, 20)}-${r.slice(20)}`;
}
const shared_p = {
  layouts: (e, r, a, s) =>
    apiRequest(`/races/${e}/layouts`, { method: "PUT", ...shared_n({ revision: r, left: a, right: s }) }),
  playbackStatus: (e) => apiRequest(`/races/${e}/playback`),
  reportPlayback: (e, r) => apiRequest(`/races/${e}/playback`, { method: "POST", ...shared_n(r) }),
  list: (e, r) => apiRequest(`/races?${new URLSearchParams({ search: e, page: String(r) })}`),
  detail: (e, r) => apiRequest(`/races/${e}`, { signal: r, cache: "no-store" }),
  history: (e) => apiRequest(`/races/${e}/history`),
  create: (e) => apiRequest("/races", { method: "POST", ...shared_n(e) }),
  update: (e, r) => apiRequest(`/races/${e}`, { method: "PUT", ...shared_n(r) }),
  viewers: (e) => apiRequest(`/races/${e}/viewers`, { cache: "no-store" }),
  saveViewers: (e, r, a) =>
    apiRequest(`/races/${e}/viewers`, { method: "PUT", ...shared_n({ revision: r, employeeIds: a }) }),
  remove: (e, r) => apiRequest(`/races/${e}`, { method: "DELETE", ...shared_n({ revision: r }) }),
  command: (e, r, a, s = shared_d()) =>
    apiRequest(`/races/${e}/commands`, { method: "POST", ...shared_n({ ...a, revision: r, commandId: s }) }),
  policy: () => apiRequest("/races/file-policy"),
  upload: (e, r, a, s) => {
    const c = new FormData();
    return (
      c.append("file", s),
      c.append("revision", String(a)),
      apiRequest(`/races/${e}/backgrounds/${r}`, { method: "POST", body: c })
    );
  },
  clearBackground: (e, r, a) => apiRequest(`/races/${e}/backgrounds/${r}?revision=${a}`, { method: "DELETE" }),
  preview: (e, r) => apiRequest(`/races/${e}/backgrounds/${r}/preview`, { method: "POST" }),
};
function shared_f(e) {
  const r = ["ROUND3", "AWARDS"].includes(e.phase);
  return [...(e.phase === "ROUND2" ? e.teams : e.teams.filter((s) => e.finalists.includes(s.no)))].sort((s, c) => {
    if (r) {
      const t = e.finishers.indexOf(s.no),
        i = e.finishers.indexOf(c.no);
      if (t >= 0 || i >= 0) return (t < 0 ? 99 : t) - (i < 0 ? 99 : i);
    }
    return (r ? c.round3Score - s.round3Score : c.round2Score - s.round2Score) || s.no - c.no;
  });
}

export { shared_u, shared_l, shared_n, shared_d, shared_p, shared_f };
export { shared_l as a };
export { shared_f as b };
export { shared_u as d };
export { shared_p as r };
