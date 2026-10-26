import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reactive } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import App from "../src/App.vue";
import AppShell from "../src/layout/AppShell.vue";
import SettingsView from "../src/views/SettingsView.vue";

const state=vi.hoisted(()=>({auth:undefined as any}));
vi.mock("../src/stores/auth",()=>({useAuthStore:()=>state.auth}));
vi.mock("../src/views/PersonalSecurityView.vue",()=>({default:{props:["embedded"],template:'<form aria-label="修改密码"><input aria-label="当前密码" type="password" /></form>'}}));
vi.mock("../src/components/settings/PersonalSessions.vue",()=>({default:{template:'<div data-test="sessions">本人登录设备</div>'}}));
vi.mock("../src/views/IdentityView.vue",()=>({__esModule:true,default:{template:'<h1 data-test="identity">组织与权限</h1>'}}));
vi.mock("../src/views/AuditView.vue",()=>({__esModule:true,default:{template:'<h1 data-test="audit">审计记录</h1>'}}));
vi.mock("../src/views/RecycleBinView.vue",()=>({__esModule:true,default:{template:'<h1 data-test="recycle">回收站</h1>'}}));

/** 设置回归在真实外壳和内存路由中验证卡片不重建、权限隔离、返回路径与实际个人偏好。 */
describe("设置中心",()=>{
  let account=0;
  beforeEach(()=>{account++;state.auth=reactive({user:{id:`settings-functional-${account}`,displayName:"设置测试",roles:["PROJECT_MEMBER"]},authenticated:true,can:(permission:string)=>["workspace:view","project:read"].includes(permission),logout:vi.fn()});});
  async function render(path="/settings"){
    const router=createRouter({history:createMemoryHistory(),routes:[{path:"/",component:AppShell,children:[
      {path:"settings",name:"settings",component:SettingsView},{path:"settings/security",name:"settings-security",component:SettingsView},
      {path:":all(.*)*",component:{template:'<div>业务页</div>'}},
    ]}]});
    await router.push(path);await router.isReady();
    const wrapper=mount(App,{global:{plugins:[router],stubs:{WorkspaceNotifications:true,WorkspaceSearch:true,AccountMenu:true,ElDrawer:true}},attachTo:document.body});
    await flushPromises();return {wrapper,router};
  }
  it("不再提供黑白外观，历史偏好也统一为原系统",async()=>{
    localStorage.setItem(`runshang.appearance.v1:${state.auth.user.id}`,"linear");
    const {wrapper}=await render("/settings?section=appearance");
    expect(document.documentElement.dataset.appearance).toBe("classic");
    expect(wrapper.find('input[name="appearance"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain("简约黑白");
    expect(wrapper.get('.settings-section-heading h2').text()).toBe("工作习惯");wrapper.unmount();
  });
  it("账号路径与其他菜单直接切换，不销毁卡片和侧栏",async()=>{
    const {wrapper,router}=await render();const card=wrapper.get('.settings-card').element,nav=wrapper.get('nav[aria-label="设置分类"]').element;
    for(const name of ["账号与密码","工作台","通知偏好","登录设备","工作习惯"]){
      await wrapper.findAll('nav[aria-label="设置分类"] a').find(a=>a.text()===name)!.trigger('click');await flushPromises();
      expect(wrapper.get('.settings-card').element).toBe(card);expect(wrapper.get('nav[aria-label="设置分类"]').element).toBe(nav);
      expect(wrapper.get('.settings-section-heading h2').text()).toBe(name);
    }
    router.back();await flushPromises();expect(wrapper.get('.settings-card').element).toBe(card);wrapper.unmount();
  });
  it("工作习惯和通知分类真实保存，切换账号不串用",async()=>{
    const {wrapper,router}=await render();
    await wrapper.findAll('select')[1]!.setValue('25');await wrapper.findAll('select')[2]!.setValue('compact');
    const key=`runshang.user-preferences.v1:${state.auth.user.id}`;
    expect(JSON.parse(localStorage.getItem(key)!).pageSize).toBe(25);expect(document.documentElement.dataset.density).toBe('compact');
    await router.push('/settings?section=notifications');await flushPromises();await wrapper.get('input[value="ACTIVITY"]').setValue(false);
    expect(JSON.parse(localStorage.getItem(key)!).noticeKinds).not.toContain('ACTIVITY');
    state.auth.user={...state.auth.user,id:'other-'+state.auth.user.id};await flushPromises();
    expect((wrapper.get('input[value="ACTIVITY"]').element as HTMLInputElement).checked).toBe(true);expect(document.documentElement.dataset.density).toBe('comfortable');wrapper.unmount();
  });
  it("管理菜单平铺且仅按原有权限挂载正文",async()=>{
    state.auth.user.roles=['SYSTEM_ADMIN'];state.auth.can=(p:string)=>['identity:manage','template:manage','audit:read'].includes(p);
    const {wrapper,router}=await render('/settings?section=management');expect(wrapper.find('[data-test="identity"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('个人设置');expect(wrapper.text()).not.toContain('管理设置');
    await router.push('/settings?section=audit');await flushPromises();expect(wrapper.find('[data-test="audit"]').exists()).toBe(true);wrapper.unmount();
  });
  it("普通员工手填管理分类不挂载管理组件",async()=>{
    const {wrapper,router}=await render('/settings?section=identity');expect(wrapper.find('[data-test="identity"]').exists()).toBe(false);
    await router.push('/settings?section=audit');await flushPromises();expect(wrapper.find('[data-test="audit"]').exists()).toBe(false);wrapper.unmount();
  });
  it("菜单保留业务返回地址并拒绝外部和反斜线跳转",async()=>{
    const {wrapper,router}=await render('/settings?returnTo=%2Fraces%2Fexample%3Fsection%3Dpreflight');
    await wrapper.findAll('nav[aria-label="设置分类"] a').find(a=>a.text()==='账号与密码')!.trigger('click');await flushPromises();
    expect(wrapper.get('[aria-label="关闭设置"]').attributes('href')).toBe('/races/example?section=preflight');
    for(const target of ['https://evil.example','/\\evil.example']){await router.push({path:'/settings',query:{returnTo:target}});await flushPromises();expect(wrapper.get('[aria-label="关闭设置"]').attributes('href')).toBe('/');}wrapper.unmount();
  });
});
