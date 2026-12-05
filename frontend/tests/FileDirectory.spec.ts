import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import FileCenterView from '../src/views/FileCenterView.vue';
import MaterialCenterView from '../src/views/MaterialCenterView.vue';
import { apiRequest } from '../src/api/http';
import { fileDirectoryApi, type DirectoryFile } from '../src/api/file-directory';
import { useAuthStore } from '../src/stores/auth';

// 使用真实页面、目录、路由及分页，仅替换网络边界；不向业务库写入、删除或下载文件。
vi.mock('../src/api/http',async original=>({...await original<typeof import('../src/api/http')>(),apiRequest:vi.fn()}));
vi.mock('../src/api/file-directory',async original=>({...await original<typeof import('../src/api/file-directory')>(),fileDirectoryApi:{list:vi.fn(),archive:vi.fn(),recycle:vi.fn(),batch:vi.fn(),favorites:vi.fn(),favorite:vi.fn()}}));
const folder='PROJECT/10000000-0000-4000-8000-000000000001';
const file:DirectoryFile={id:'file-1',filename:'活动议程.docx',source:'PROJECT',historical:true,contentType:'application/octet-stream',sizeBytes:1024,uploadedAt:'2025-02-21',uploadedBy:'隔离员工',ownerName:'历史项目',projectId:'project-1',materialId:'material-1',resourceId:null,resourceKind:null,recycleRevision:0,deletedAt:null,canDownload:true,canExport:true,canTrash:true,canRestore:true,canPurge:true};
const root={items:[{id:folder,name:'历史项目',count:300,pending:4}],total:1,page:0,pageSize:25,folders:true,breadcrumbs:[{id:'',name:'全部项目'}]};
async function render(component:typeof FileCenterView|typeof MaterialCenterView,path:string){
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/files',component:FileCenterView},{path:'/materials',component:MaterialCenterView}]});
 await router.push(path);await router.isReady();
 const wrapper=mount(component,{global:{plugins:[router],stubs:{ElDialog:{template:'<div><slot/><slot name="footer"/></div>'}}}});await flushPromises();return {wrapper,router};
}
describe('材料目录与文件操作',()=>{
 beforeEach(()=>{
  vi.clearAllMocks();useAuthStore().user={id:'employee',username:'isolation',displayName:'隔离员工',departmentId:'department',roles:['SYSTEM_ADMIN'],permissions:['project:read','project:manage','resource:read','resource:manage'],passwordChangeRequired:false};
  vi.mocked(apiRequest).mockResolvedValue(root);vi.mocked(fileDirectoryApi.list).mockResolvedValue(root);vi.mocked(fileDirectoryApi.archive).mockResolvedValue();vi.mocked(fileDirectoryApi.recycle).mockResolvedValue(undefined);
  vi.mocked(fileDirectoryApi.favorites).mockResolvedValue([]);vi.mocked(fileDirectoryApi.batch).mockResolvedValue({changed:1,retainedShared:0,cleanupPending:0});
 });
 it('材料中心默认按项目汇总，打开目录后路由和服务端查询同步',async()=>{
  const {wrapper,router}=await render(MaterialCenterView,'/materials');
  expect(wrapper.text()).toContain('300 项');expect(wrapper.text()).toContain('4 项待处理');
  expect(vi.mocked(apiRequest).mock.calls[0]?.[0]).toContain('folder=');
  await wrapper.get('button[aria-label="打开历史项目"]').trigger('click');await flushPromises();expect(router.currentRoute.value.query.folder).toBe(folder);
  const query=String(vi.mocked(apiRequest).mock.lastCall?.[0]);expect(new URL(query,'http://isolated.invalid').searchParams.get('folder')).toBe(folder);wrapper.unmount();
 });
 it('文件可选择批量下载，删除经确认且携带版本，之后可从文件回收站恢复',async()=>{
  vi.mocked(fileDirectoryApi.list).mockImplementation(async filters=>filters.recycled?{...root,folders:false,items:[{...file,deletedAt:'2026-10-29',recycleRevision:1}]}:{...root,folders:false,items:[file]});
  const {wrapper,router}=await render(FileCenterView,'/files');await wrapper.get('input[aria-label="选择活动议程.docx"]').setValue(true);
  await wrapper.findAll('button').find(item=>item.text().startsWith('下载所选'))!.trigger('click');await flushPromises();expect(fileDirectoryApi.archive).toHaveBeenCalledWith('',[file.id],'',{}, {search:''});
  await wrapper.findAll('button').find(item=>item.text()==='删除')!.trigger('click');expect(fileDirectoryApi.recycle).not.toHaveBeenCalled();
  await wrapper.findAll('button').find(item=>item.text()==='移入回收站')!.trigger('click');await flushPromises();expect(fileDirectoryApi.batch).toHaveBeenCalledWith(expect.objectContaining({action:'TRASH',items:[{id:file.id,revision:0}],confirmed:true}));
  // 文件工作台通过路由切换到回收站，列表继续使用同一恢复能力。
  await router.push('/materials?view=files&recycled=true');await flushPromises();await wrapper.findAll('button').find(item=>item.text()==='恢复文件')!.trigger('click');await flushPromises();
  expect(fileDirectoryApi.recycle).toHaveBeenLastCalledWith(expect.objectContaining({id:file.id,recycleRevision:1}),true);wrapper.unmount();
 });
 it('读取失败可重试，只有查看权限时不显示删除按钮',async()=>{
  useAuthStore().user!.permissions=['project:read'];vi.mocked(fileDirectoryApi.list).mockRejectedValueOnce(Error('暂时离线')).mockResolvedValue({...root,folders:false,items:[{...file,canTrash:false,canPurge:false,canRestore:false}]});
  const {wrapper}=await render(FileCenterView,'/files');expect(wrapper.get('[role="alert"]').text()).toContain('暂时离线');
  await wrapper.findAll('button').find(item=>item.text()==='重试')!.trigger('click');await flushPromises();expect(wrapper.text()).toContain(file.filename);expect(wrapper.findAll('button').some(item=>item.text()==='删除')).toBe(false);wrapper.unmount();
 });
 it('没有下载或项目管理权限也能按服务端删除能力选择多个文件，右键删除走同一确认',async()=>{
  useAuthStore().user!.permissions=['project:read','project:file:trash'];
  const rows=[{...file,canDownload:false,canExport:false},{...file,id:'file-2',filename:'签到表.pdf',canDownload:false,canExport:false}];
  vi.mocked(fileDirectoryApi.list).mockResolvedValue({...root,folders:false,items:rows});
  const {wrapper}=await render(FileCenterView,'/files');await wrapper.get('input[aria-label="选择本页全部文件"]').setValue(true);
  expect(wrapper.text()).toContain('批量删除（2）');expect(wrapper.text()).not.toContain('下载所选');
  await wrapper.get('tbody tr').trigger('contextmenu',{clientX:20,clientY:20});await flushPromises();
  const menu=document.querySelector('[role="menu"]')!;expect(menu.textContent).toContain('删除所选文件（2）');
  (Array.from(menu.querySelectorAll('button')).find(button=>button.textContent?.includes('删除所选')) as HTMLButtonElement).click();await flushPromises();
  expect(fileDirectoryApi.batch).not.toHaveBeenCalled();
  await wrapper.findAll('button').find(button=>button.text()==='移入回收站')!.trigger('click');await flushPromises();
  expect(fileDirectoryApi.batch).toHaveBeenCalledWith(expect.objectContaining({action:'TRASH',items:[{id:'file-1',revision:0},{id:'file-2',revision:0}]}));wrapper.unmount();
 });
 it('回收站清空必须再次确认不可恢复，并使用当前筛选范围',async()=>{
  useAuthStore().user!.permissions.push('project:file:purge');
  vi.mocked(fileDirectoryApi.list).mockResolvedValue({...root,folders:false,items:[{...file,deletedAt:'2026-11-05',recycleRevision:1}]});
  const {wrapper}=await render(FileCenterView,'/files?recycled=true&source=PROJECT&search=归档');
  await wrapper.findAll('button').find(button=>button.text()==='清空文件回收站')!.trigger('click');await flushPromises();
  const confirm=wrapper.findAll('button').find(button=>button.text()==='永久清空')!;expect(confirm.attributes('disabled')).toBeDefined();
  await wrapper.get('input[type="checkbox"]:not([aria-label])').setValue(true);await confirm.trigger('click');await flushPromises();
  expect(fileDirectoryApi.batch).toHaveBeenCalledWith({action:'PURGE',folder:'',source:'PROJECT',search:'归档',items:[],confirmed:true});wrapper.unmount();
 });
});
