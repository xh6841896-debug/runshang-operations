import { createPinia } from "pinia";

// 导出同一个 Pinia 实例，使路由守卫也能在组件外读取登录状态。
export const pinia = createPinia();
