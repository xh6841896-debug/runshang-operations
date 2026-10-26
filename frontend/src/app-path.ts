/** 业务路由与授权始终留在公开入口；静态文件独立托管时不能把 API 或会话送到资源域名。 */
export function appBase(): string {
  return import.meta.env.MODE === "hwpx" ? "/hwpx/" : import.meta.env.BASE_URL;
}
export function appPath(path: string): string {
  return appBase() + path.replace(/^\/+/, "");
}
