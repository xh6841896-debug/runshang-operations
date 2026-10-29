import { mount, flushPromises } from '@vue/test-utils';
import { createRouter, createMemoryHistory } from 'vue-router';
import { expect, it } from 'vitest';
import ArtWorkTabs from '../src/components/art/ArtWorkTabs.vue';
import { useAuthStore } from '../src/stores/auth';

// 使用真实内存路由检验标签与离开守卫协作，不访问后端或缓存任何业务正文。
async function open(){
 useAuthStore().user={id:'tab-test',username:'test',displayName:'标签测试',departmentId:'d',roles:[],permissions:[],passwordChangeRequired:false};
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/',component:{template:'<div/>'},meta:{title:'工作台'}},{path:'/projects',component:{template:'<div/>'},meta:{title:'项目管理'}}]});
 await router.push('/projects');await router.isReady();
 const wrapper=mount(ArtWorkTabs,{global:{plugins:[router],stubs:{ArtIcon:true,ElPopover:{template:'<div><slot name="reference"/><slot/></div>'}}}});await flushPromises();return {wrapper,router};
}
it('closing an active tab respects cancellation from an unsaved page',async()=>{
 const {wrapper,router}=await open();let blocked=true;const remove=router.beforeEach(()=>!blocked);
 await wrapper.get('[aria-label="关闭标签页 项目管理"]').trigger('click');await flushPromises();
 expect(router.currentRoute.value.path).toBe('/projects');expect(wrapper.find('[aria-label="关闭标签页 项目管理"]').exists()).toBe(true);
 blocked=false;await wrapper.get('[aria-label="关闭标签页 项目管理"]').trigger('click');await flushPromises();
 expect(router.currentRoute.value.path).toBe('/');expect(wrapper.find('[aria-label="关闭标签页 项目管理"]').exists()).toBe(false);remove();wrapper.unmount();
});
it('query replacement updates the same tab and retains the fixed workspace',async()=>{
 const {wrapper,router}=await open();await router.replace('/projects?status=ACTIVE');await flushPromises();await router.replace('/projects?status=COMPLETED');await flushPromises();
 expect(wrapper.findAll('.art-work-tab')).toHaveLength(2);expect(wrapper.get('a[href="/"]').text()).toBe('工作台');expect(wrapper.get('a[href="/projects?status=COMPLETED"]').text()).toBe('项目管理');wrapper.unmount();
});
