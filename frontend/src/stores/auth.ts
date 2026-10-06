import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { ApiError, apiRequest, clearSecurityContext, refreshCsrf } from "../api/http";

/** 当前登录员工的最小前端视图；权限结论仍以服务端校验为准。 */
export interface CurrentUser {
  id: string;
  departmentId: string;
  username: string;
  displayName: string;
  roles: string[];
  permissions: string[];
  passwordChangeRequired: boolean;
}

/** 登录表单提交给身份服务的字段。 */
export interface LoginInput {
  username: string;
  password: string;
  rememberMe: boolean;
  verificationTicket: string;
}

/** 管理当前浏览器会话、登录动作及用于界面显隐的权限集合。 */
export const useAuthStore = defineStore("auth", () => {
  const user = ref<CurrentUser | null>(null);
  const initialized = ref(false);
  const loading = ref(false);
  const authenticated = computed(() => user.value !== null);

  /** 仅用于菜单和按钮显隐；不能替代后端授权。 */
  function can(permission: string): boolean {
    return Boolean(user.value?.permissions.includes(permission));
  }

  /**
   * 首次进入应用时恢复服务端会话。
   * initialized 防止每次路由跳转都重复请求 /auth/me。
   */
  async function bootstrap(): Promise<void> {
    if (initialized.value) return;
    try {
      user.value = await apiRequest<CurrentUser>("/auth/me");
      await refreshCsrf();
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        console.info("身份会话暂不可用", error);
      }
      user.value = null;
      clearSecurityContext();
    } finally {
      initialized.value = true;
    }
  }

  /** 登录成功后立即获取 CSRF 令牌，为后续写操作建立安全上下文。 */
  async function login(input: LoginInput): Promise<void> {
    loading.value = true;
    try {
      const response = await apiRequest<CurrentUser>("/auth/login", {
        method: "POST",
        body: JSON.stringify(input),
      });
      user.value = response;
      await refreshCsrf();
      initialized.value = true;
    } finally {
      loading.value = false;
    }
  }

  /** 无论服务端登出是否成功，本地都清空身份和 CSRF 信息。 */
  async function logout(): Promise<void> {
    try {
      await apiRequest<void>("/auth/logout", { method: "POST" });
    } finally {
      clearSession();
    }
  }

  /** 服务端主动撤销会话时清空本地身份，避免过期菜单继续显示为已登录。 */
  function clearSession() { user.value = null; initialized.value = true; clearSecurityContext(); }

  return { user, initialized, loading, authenticated, can, bootstrap, login, logout, clearSession };
});
