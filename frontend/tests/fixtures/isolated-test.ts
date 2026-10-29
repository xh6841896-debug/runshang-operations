import { test as base } from '@playwright/test';
export * from '@playwright/test';

/** 浏览器上下文先安装隔离兜底，让随后声明的页面或多窗口上下文路由优先匹配；草稿和版本仅留本用例内存，未声明的业务请求禁止落到试用后端。 */
export const test=base.extend({
 context:async({context},use)=>{
  const drafts=new Map<string,{content:unknown;revision:number;updatedAt:string}>();
  await context.route('**/api/v1/**',async route=>{
   const request=route.request(),path=new URL(request.url()).pathname;
   const reply=(data:unknown)=>route.fulfill({json:{code:'OK',data,requestId:'isolated-browser-test'}});
   if(path.includes('/form-drafts/')){
    if(request.method()==='PUT'){const input=request.postDataJSON();drafts.set(path,{content:input.content,revision:input.revision+1,updatedAt:new Date().toISOString()});}
    else if(request.method()==='DELETE')drafts.delete(path);
    return reply(drafts.get(path)||{content:null,revision:0,updatedAt:null});
   }
   if(path.endsWith('/system/version'))return reply({revision:'isolated-browser-test'});
   if(path.endsWith('/workspace/calendar-events')&&request.method()==='GET')return reply({items:[],hasMore:false});
   // 具体业务响应由各用例更晚注册的精确路由接管；漏配接口必须失败，不能访问真实数据。
   return route.abort('blockedbyclient');
  });
  await use(context);
 }
});
