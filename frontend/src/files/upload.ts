/** 同一队列供资源、项目材料、课件及历史导入使用；文件字节只保留在内存，结果清单不包含凭据。 */
export interface FilePolicy {
  available: boolean; maxBytes: number; extensionMaxBytes?: Record<string,number>; extensions: string[]; previewExtensions?: string[];
  maxImagePixels?: number; imageResize?: { maxSourcePixels: number; maxSourceEdge: number; extensions: string[] };
}
// 按服务端公开策略使用格式上限；未提供新版策略时保持旧服务端的容量限制，不能假报 200 MB 可用。
export function uploadLimit(name:string,policy?:FilePolicy){return policy?.extensionMaxBytes?.[name.split('.').pop()?.toLowerCase()||'']??policy?.maxBytes??50*1024**2;}
/** 文件清单统一显示可读容量，保留小文件的字节单位。 */
export function formatFileSize(bytes:number,locale:string) {
  const unit=bytes>=1024**3?"GB":bytes>=1024**2?"MB":bytes>=1024?"KB":"B";
  const divisor=unit==="GB"?1024**3:unit==="MB"?1024**2:unit==="KB"?1024:1;
  return new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(bytes/divisor)+" "+unit;
}
/** 来源路径单独留存，上传副本统一清理保留符号和不可见字符，不修改用户本机原文件。 */
export function safeUploadFilename(name:string){
 const clean=name.normalize('NFKC').replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu,'_').replace(/^\.+/,'').trim().replace(/[. ]+$/,'');
 const dot=clean.lastIndexOf('.'),extension=dot>=0?clean.slice(dot):'',base=dot>=0?clean.slice(0,dot):clean;
 return (base||'归档文件').slice(0,Math.max(1,160-extension.length))+extension;
}
export interface UploadEntry {
  id: string; file: File; path: string; name: string; category: string; projectId: string; activityId: string;
  sha256: string; status: "ready" | "uploading" | "saved" | "failed" | "cancelled" | "duplicate";
  percent: number; error: string; result?: unknown;
}
export type UploadAction = (entry: UploadEntry, progress: (percent: number) => void, signal: AbortSignal) => Promise<unknown>;
export const fileExtensions = "pdf,doc,docx,xls,xlsx,csv,ppt,pptx,jpg,jpeg,png,webp,gif,bmp,tif,tiff,mp3,wav,m4a,mp4,mov,webm,txt,md,zip,rar,7z".split(",");
// 普通上传和智能归档在读取或提交文件前显示同一份服务端规则及修正办法。
export function uploadPolicyIssue(name:string,size:number,policy?:FilePolicy,locale='zh-CN') {
  const ext=name.includes('.')?name.split('.').pop()!.toLowerCase():'';
  if (!(policy?.extensions??fileExtensions).includes(ext)) {
    const target = ext==='doc'?'DOCX':ext==='xls'?'XLSX':ext==='ppt'?'PPTX':'';
    if (target) return `当前不支持 .${ext}，请转换为 ${target} 后替换文件。`;
    return ext?`当前不支持此格式（.${ext}），请转换后替换文件。`:'文件没有扩展名，请重新导出为支持的格式。';
  }
  if (!size) return '文件为空，请选择有内容的文件。';
  const limit=uploadLimit(name,policy);
  return size>limit?`文件超过 ${formatFileSize(limit,locale)} 的上传上限，请缩小文件后替换。`:'';
}
export function fileKind(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  return /^(jpg|jpeg|png|webp|gif|bmp|tif|tiff)$/.test(ext) ? "图片" : /^(mp3|wav|m4a)$/.test(ext) ? "音频" : /^(mp4|mov|webm)$/.test(ext) ? "视频" : /^(zip|rar|7z)$/.test(ext) ? "压缩包" : /^(xls|xlsx|csv)$/.test(ext) ? "表格" : /^(ppt|pptx)$/.test(ext) ? "演示文稿" : "文档";
}
export async function fingerprint(file: File) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))].map(v => v.toString(16).padStart(2, "0")).join(""); }
export function safeRelativePath(path: string) { return path.length <= 1000 && !/^[\\/]|^[a-z]:|[\\\u0000-\u001f\u007f]/i.test(path) && path.split("/").every(part => part && part !== "." && part !== ".."); }
