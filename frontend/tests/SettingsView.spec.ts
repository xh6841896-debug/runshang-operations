import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router';
import { useAuthStore } from '../src/stores/auth';
import { routes } from '../src/router';
import App from '../src/App.vue';
import AppShell from '../src/layout/AppShell.vue';
import PersonalProfileView from '../src/views/PersonalProfileView.vue';
import { visibleArtNavigation } from '../src/components/art/navigation';
vi.mock('../src/components/BuildVersion.vue',()=>({default:{template:'<div />'}}));
vi.mock('../src/views/PersonalSecurityView.vue',()=>({default:{props:['embedded'],template:'<form aria-label="修改密码"><input aria-label="当前密码" /></form>'}}));
vi.mock('../src/components/settings/PersonalSessions.vue',()=>({default:{template:'<div>本人登录设备</div>'}}));
// 使用正式路由和个人中心验证设置归属、旧链接兼容和员工偏好隔离，不再验证已移除的设置卡片。
describe('统一设置入口',()=>{
 let account=0;
 beforeEach(()=>{account++;useAuthStore().user={id:'preferences-'+account,departmentId:'d',username:'test',displayName:'偏好测试',roles:['PROJECT_MEMBER'],permissions:['project:read'],passwordChangeRequired:false};});
 async function render(path='/account/profile'){
  const router=createRouter({history:createMemoryHistory(),routes:routes.map((record):RouteRecordRaw=>record.path==='/'?{path:record.path,component:AppShell,children:record.children?.map(child=>child.name==='personal-profile'?{path:child.path,name:child.name,meta:child.meta,component:PersonalProfileView}:child)}:record)});await router.push(path);await router.isReady();
  const wrapper=mount(App,{global:{plugins:[router],stubs:{ArtSettingsPanel:true,ArtSidebar:true,ArtWorkTabs:true,WorkspaceNotifications:true,ArtCommunications:true,ArtFireworksEffect:true,ElDrawer:true,AccountMenu:true}},attachTo:document.body});await flushPromises();return{wrapper,router};
 }
 it('个人中心切换分类保留卡片，个人和页面设置不再重复',async()=>{
  const {wrapper,router}=await render();const card=wrapper.get('.art-profile-main').element;
  for(const tab of ['preferences','notifications','security','sessions','profile']){await router.push({path:'/account/profile',query:{tab}});await flushPromises();expect(wrapper.get('.art-profile-main').element).toBe(card);}
  expect(wrapper.findAll('.art-profile-tabs a').map(a=>a.text())).toEqual(['基本资料','安全设置','登录设备','工作习惯','通知偏好']);
  expect(wrapper.find('.art-profile-main').text()).not.toContain('表格信息密度');wrapper.unmount();
 });
 it('本人偏好保存并按员工隔离',async()=>{
  const {wrapper,router}=await render('/settings');expect(router.currentRoute.value.fullPath).toBe('/account/profile?tab=preferences');
  await wrapper.findAll('label').find(label=>label.text().startsWith('默认每页条数'))!.get('.art-select-constraint').setValue('50');await flushPromises();
  const key='runshang.user-preferences.v1:'+useAuthStore().user!.id;expect(JSON.parse(localStorage.getItem(key)!).pageSize).toBe(50);
  await router.push('/settings?section=notifications');await flushPromises();await wrapper.get('input[value="ACTIVITY"]').setValue(false);expect(JSON.parse(localStorage.getItem(key)!).noticeKinds).not.toContain('ACTIVITY');
  useAuthStore().user={...useAuthStore().user!,id:'other-'+account};await flushPromises();expect((wrapper.get('input[value="ACTIVITY"]').element as HTMLInputElement).checked).toBe(true);wrapper.unmount();
 });
 it('历史安全、页面和管理链接指向唯一入口',()=>{
  const router=createRouter({history:createMemoryHistory(),routes});
  const settings=router.resolve('/settings').matched.at(-1)!;
  expect(typeof settings.redirect).toBe('function');
  expect(router.resolve('/settings/security').matched.at(-1)!.redirect).toEqual({path:'/account/profile',query:{tab:'security'}});
 });
 it('没有管理权限时不暴露管理入口，管理角色仍需相应权限',()=>{
  expect(visibleArtNavigation(p=>p==='project:read',['PROJECT_MEMBER']).some(item=>item.to.startsWith('/admin/'))).toBe(false);
  expect(visibleArtNavigation(p=>p==='identity:manage',['PROJECT_MEMBER']).some(item=>item.to==='/admin/users')).toBe(false);
  expect(visibleArtNavigation(p=>p==='identity:manage',['SYSTEM_ADMIN']).map(item=>item.to)).toContain('/admin/users');
 });
});
