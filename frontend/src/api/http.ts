import { appPath } from "../app-path";
/** 后端统一响应外壳；业务数据位于 data，requestId 用于关联服务端日志。 */
export interface ApiEnvelope<T> {
  code: string;
  message: string;
  data: T;
  timestamp: string;
  requestId: string;
}

/** 服务端签发的 CSRF 令牌及其提交方式。令牌只保存在内存中，不写入本地存储。 */
interface CsrfView {
  headerName: string;
  parameterName: string;
  token: string;
}

/**
 * 可被页面统一识别的接口异常。
 * 除 HTTP 状态外保留业务错误码和请求编号，便于展示友好提示及排查问题。
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, requestId?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

// 当前会话的 CSRF 上下文；登出或会话失效时必须清空。
let csrf: CsrfView | null = null;

/** 只对已失效的会话广播退出事件；密码输入错误与 MFA 挑战仍留在当前表单。 */
export const SESSION_EXPIRED_EVENT = "runshang:session-expired";

// 代理故障可能只有空响应或 HTML；按 HTTP 状态提示，避免误报业务数据格式错误。
const httpErrorMessages: Record<number, string> = {
  400: "请检查请求参数",
  401: "请先登录",
  403: "当前账号无权执行此操作",
  404: "请求的页面或接口不存在",
  405: "该接口不支持此请求方式",
  429: "请求过于频繁，请稍后重试",
  500: "系统暂时无法处理该请求，请稍后重试",
  502: "暂时无法连接服务，请稍后重试",
  503: "服务暂时不可用，请稍后重试",
  504: "服务响应超时，请稍后重试",
};

/** 把所有 HTTP 响应还原成统一格式，并将非成功响应转换为 ApiError。 */
async function parseEnvelope<T>(response: Response): Promise<ApiEnvelope<T>> {
  let envelope: ApiEnvelope<T> | undefined;
  try {
    envelope = (await response.json()) as ApiEnvelope<T>;
  } catch {
    if (!response.ok) {
      throw new ApiError(response.status, "HTTP_ERROR", httpErrorMessages[response.status] || "请求失败，请稍后重试");
    }
    throw new ApiError(response.status, "INVALID_RESPONSE", "服务响应格式不正确");
  }
  if (!response.ok) {
    throw new ApiError(
      response.status,
      envelope?.code || "REQUEST_FAILED",
      envelope?.message || httpErrorMessages[response.status] || "请求失败",
      envelope?.requestId,
      envelope?.data,
    );
  }
  return envelope;
}

/** 从服务端刷新当前登录会话的 CSRF 令牌。 */
export async function refreshCsrf(signal?:AbortSignal): Promise<void> {
  const response = await fetch(appPath("api/v1/auth/csrf"), { credentials: "include",signal });
  const envelope = await parseEnvelope<CsrfView>(response);
  csrf = envelope.data;
}

/**
 * 前端唯一的业务请求入口：自动携带会话 Cookie，并为会改变数据的请求附加 CSRF 令牌。
 * 登录接口用于建立会话，因此它是唯一不要求已有 CSRF 令牌的写请求。
 */
export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  // 多部分文件上传由浏览器生成 boundary，仍使用同一 CSRF 和会话处理入口。
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(method) && path !== "/auth/login") {
    if (!csrf) await refreshCsrf();
    if (csrf) headers.set(csrf.headerName, csrf.token);
  }

  const response = await fetch(appPath(`api/v1${path}`), {
    ...init,
    headers,
    credentials: "include",
  });
  try {
    const envelope = await parseEnvelope<T>(response);
    return envelope.data;
  } catch (error) {
    if (path !== "/auth/login" && error instanceof ApiError && error.status === 401
      && ["AUTHENTICATION_REQUIRED", "SESSION_REVOKED"].includes(error.code)) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    throw error;
  }
}

/** 清除与旧会话绑定的安全信息，避免登出后误用旧令牌。 */
export function clearSecurityContext(): void {
  csrf = null;
}

/** 私有内容只经带会话/CSRF 的同源接口读取；错误仍触发既有撤权退出，不缓存签名或持久化文件字节。 */
export async function readPrivateContent(path:string,signal?:AbortSignal):Promise<Blob> {
  if(!csrf)await refreshCsrf();
  const headers=new Headers({Accept:'application/octet-stream'});if(csrf)headers.set(csrf.headerName,csrf.token);
  const response=await fetch(appPath(`api/v1${path}`),{method:'POST',credentials:'include',headers,signal,cache:'no-store'});
  if(!response.ok)try {await parseEnvelope(response);} catch(error) {
    if(error instanceof ApiError && error.status===401 && ['AUTHENTICATION_REQUIRED','SESSION_REVOKED'].includes(error.code))window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    throw error;
  }
  return response.blob();
}

/** 上传沿用会话和 CSRF；百分比仅表示字节传输，扫描及数据库提交成功前不能显示已保存。 */
export async function uploadFile<T>(path: string, body: FormData, progress: (percent: number) => void, signal: AbortSignal, transfer?:(sent:number,total:number,bytesPerSecond:number)=>void): Promise<T> {
  // Chrome 文件夹输入的原始 File 会默认把 webkitRelativePath 写进 multipart filename。
  // 显式指定本名，目录仅由业务字段 originalPath 留存，不能为修复上传而放宽服务端路径校验。
  const file=body.get('file');
  if(file instanceof File)body.set('file',file,file.name);
  if (!csrf) await refreshCsrf();
  if (signal.aborted) throw new DOMException("已取消", "AbortError");
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    xhr.open("POST", appPath(`api/v1${path}`)); xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    if (csrf) xhr.setRequestHeader(csrf.headerName, csrf.token);
    const started=performance.now();
    // 百分比只反映已发送字节，100% 后仍等待校验和入库；速率用于区分慢网与服务端处理。
    xhr.upload.onprogress = event => { if (event.lengthComputable) { progress(Math.floor(event.loaded / event.total * 100));transfer?.(event.loaded,event.total,event.loaded/Math.max(.001,(performance.now()-started)/1000)); } };
    xhr.upload.onload = () => progress(100);
    xhr.onload = async () => {
      try { resolve((await parseEnvelope<T>(new Response(xhr.responseText, { status: xhr.status }))).data); }
      catch (cause) {
        if (cause instanceof ApiError && cause.status === 401 && ["AUTHENTICATION_REQUIRED", "SESSION_REVOKED"].includes(cause.code)) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
        reject(cause);
      }
    };
    xhr.onerror = () => reject(new Error("连接中断，请刷新文件列表确认保存结果后重试。"));
    xhr.onabort = () => reject(new DOMException("传输已取消；服务端可能已开始处理，请核对结果后重试。", "AbortError"));
    xhr.onloadend = () => signal.removeEventListener("abort", abort);
    signal.addEventListener("abort", abort, { once: true }); xhr.send(body);
  });
}

/** 二进制导出沿用会话和 CSRF，失败仍解析统一错误，不把错误 JSON 保存成压缩包。 */
export interface DownloadOptions { signal?:AbortSignal; progress?:(received:number,total:number|null)=>void }
export async function downloadArchive(path: string, filename: string, body?:unknown, options:DownloadOptions={}): Promise<void> {
  const {beginOperation}=await import("../composables/useLongOperations");
  const controller=new AbortController(),signal=options.signal?AbortSignal.any([options.signal,controller.signal]):controller.signal;
  const operation=beginOperation(filename,()=>controller.abort());
  try {
  if (!csrf) await refreshCsrf(signal);
  const headers = new Headers();
  if (csrf) headers.set(csrf.headerName, csrf.token);
  // 文件目录的批量选择以 JSON 提交，旧有项目材料包仍保持无请求体的原契约。
  if(body!==undefined)headers.set('Content-Type','application/json');
  const response = await fetch(appPath(`api/v1${path}`), { method: "POST", credentials: "include", headers, signal, ...(body!==undefined?{body:JSON.stringify(body)}:{}) });
  if (!response.ok) { await parseEnvelope(response); return; }
  // 分块读取提供真实接收进度；取消会中止 fetch，不再让页面无限锁住。
  const total=Number(response.headers.get('Content-Length')) || null;
  const reader=response.body?.getReader(),parts:BlobPart[]=[];let received=0;
  if(reader)try{while(true){const {done,value}=await reader.read();if(done)break;parts.push(value);received+=value.byteLength;options.progress?.(received,total);operation.update(total?`正在接收 ${Math.min(100,Math.round(received/total*100))}%`:`正在接收 ${(received/1024**2).toFixed(1)} MB`);}}finally{reader.releaseLock();}
  else parts.push(await response.blob());
  const url = URL.createObjectURL(new Blob(parts,{type:response.headers.get('Content-Type') || 'application/zip'}));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename;
  document.body.append(anchor);anchor.click();anchor.remove();
  // 让浏览器有足够时间接管大包，避免过早释放地址造成间歇性下载失败。
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  operation.finish("已交给浏览器，请查看下载列表。");
  } catch(cause) {operation.finish(signal.aborted?"已取消，可重新发起下载。":cause instanceof Error?cause.message:"下载失败，请重试。",!signal.aborted);throw cause;}
}
