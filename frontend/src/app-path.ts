/** 站内资源、API 与授权入口共用构建基路径；调用方只传本站路径，避免子目录部署跳到域名根目录。 */
export function appPath(path: string): string {
  return import.meta.env.BASE_URL + path.replace(/^\/+/, "");
}
