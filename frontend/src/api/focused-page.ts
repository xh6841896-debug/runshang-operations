import type { PageResult } from "./projects";
/** 风险与待办定位复用服务端授权分页，不另取未授权详情；找到后直接落到所在页。 */
export async function focusedPage<T extends { id: string }>(read: (page: number) => Promise<PageResult<T>>, page: number, size: number, id?: string) {
  const first = await read(page);
  if (!id || first.items.some(item => item.id === id)) return { data:first, page };
  for (let index=0; index<Math.ceil(first.total/size); index++) {
    if (index===page) continue;
    const data=await read(index);
    if (data.items.some(item=>item.id===id)) return {data,page:index};
    if (!data.items.length) break;
  }
  return {data:first,page};
}
