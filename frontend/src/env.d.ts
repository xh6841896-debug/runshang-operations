// 引入 Vite 注入的 import.meta.env 等前端构建类型声明。
/// <reference types="vite/client" />
// 构建时由 Vite 注入真实源码标识，不包含远端凭证或运行配置。
declare const __RUNSHANG_BUILD__: { revision: string; dirty: boolean; builtAt: string };
