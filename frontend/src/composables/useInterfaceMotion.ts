import { readonly, ref } from "vue";

// 登录与管理区统一开启动效且不提供开关；只读状态防止子页面意外关闭，不修改电脑设置或保存账号数据。
const motionEnabled = readonly(ref(true));

export function useInterfaceMotion() {
  return { motionEnabled };
}
