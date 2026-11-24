// 导航只声明产品入口；调用方按当前员工权限过滤，服务端继续逐次授权。
export interface ArtNavigationItem {to:string;label:string;icon:string;permission:string;group:string}
export const artNavigation:ArtNavigationItem[]=[
 {to:'/',label:'工作台',icon:'home',permission:'',group:'workspace'},
 {to:'/projects',label:'项目管理',icon:'folder',permission:'project:read',group:'workspace'},
 {to:'/activities',label:'活动管理',icon:'calendar',permission:'project:read',group:'workspace'},
 {to:'/tasks',label:'任务中心',icon:'task',permission:'project:read',group:'workspace'},
 {to:'/materials',label:'材料中心',icon:'file',permission:'project:read',group:'workspace'},
 {to:'/resources',label:'共享资源',icon:'users',permission:'resource:read',group:'resources'},
 {to:'/races',label:'赛事大屏',icon:'flag',permission:'race:read',group:'resources'},
 {to:'/ai-images',label:'AI 生图与分层',icon:'sparkle',permission:'',group:'resources'},
 {to:'/admin/users',label:'用户管理',icon:'users',permission:'identity:manage',group:'system'},
 {to:'/admin/roles',label:'角色管理',icon:'shield',permission:'identity:manage',group:'system'},
 {to:'/admin/departments',label:'部门管理',icon:'building',permission:'identity:manage',group:'system'},
 {to:'/admin/positions',label:'岗位管理',icon:'user',permission:'identity:manage',group:'system'},
 {to:'/files',label:'文件中心',icon:'file',permission:'',group:'system'},
 {to:'/admin/logs',label:'操作日志',icon:'file',permission:'identity:manage',group:'system'},
 {to:'/audit',label:'项目审计',icon:'shield',permission:'audit:read',group:'system'},
 {to:'/recycle-bin',label:'回收站',icon:'folder',permission:'',group:'system'}
];
// 管理入口继续遵循现有角色与细分权限，不让菜单重组扩大数据访问范围。
export function visibleArtNavigation(can:(permission:string)=>boolean,roles:string[]=[]){
 return artNavigation.filter(item=>{
  if(item.to.startsWith('/admin/'))return roles.includes('SYSTEM_ADMIN')&&can('identity:manage');
  if(item.to==='/files')return can('project:read')||can('resource:read');
  if(item.to==='/recycle-bin')return can('project:read')&&(can('project:manage')||can('project:assigned-manage'))||can('resource:read')&&can('resource:manage')||roles.includes('SYSTEM_ADMIN')&&can('template:manage');
  return !item.permission||can(item.permission);
 });
}
export const artGroups=[{id:'workspace',label:'工作空间',icon:'apps'},{id:'resources',label:'资源与赛事',icon:'users'},{id:'system',label:'系统管理',icon:'settings'}];
