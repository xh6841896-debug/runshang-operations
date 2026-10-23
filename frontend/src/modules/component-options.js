// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

const shared_s = (t, r) => {
  const o = t.__vccOpts || t;
  for (const [c, e] of r) o[c] = e;
  return o;
};

export { shared_s };
export { shared_s as _ };
