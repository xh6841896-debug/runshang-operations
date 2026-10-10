import { apiRequest } from "./http";
import type { PageResult } from "./projects";

/** 按当前页范围读取既有服务端分页，不拉取全库；每个请求仍由服务端逐次复核授权。 */
export async function requestPage<T>(path: string, page: number, pageSize = 10, serverPageSize = 25): Promise<PageResult<T>> {
  return readPage(index => {
    const [pathname, search = ""] = path.split("?");
    const query = new URLSearchParams(search);
    query.set("page", String(index));
    return apiRequest<PageResult<T>>(`${pathname}?${query}`);
  }, page, pageSize, serverPageSize);
}

/** 将固定大小的授权服务端页转换为显示页，保留跨页边界的数据和准确总数。 */
export async function readPage<T>(read: (page: number) => Promise<PageResult<T>>, page: number, pageSize: number, serverPageSize = 25): Promise<PageResult<T>> {
  const start = page * pageSize, first = Math.floor(start / serverPageSize);
  const initial = await read(first);
  const last = Math.min(Math.floor((start + pageSize - 1) / serverPageSize), Math.floor(Math.max(0, initial.total - 1) / serverPageSize));
  const remaining = await Promise.all(Array.from({ length: Math.max(0, last - first) }, (_, index) => read(first + index + 1)));
  const offset = start - first * serverPageSize;
  return { items: [initial, ...remaining].flatMap(result => result.items).slice(offset, offset + pageSize), total: initial.total, page };
}

/** 旧审计与沟通接口没有总数，预读下一条所在的服务端页来判断下一页，避免最后一页误显示可翻页。 */
export async function readArrayPage<T>(read: (page: number) => Promise<T[]>, page: number, pageSize: number, serverPageSize = 25): Promise<{ items: T[]; page: number; hasNext: boolean }> {
  const start = page * pageSize, first = Math.floor(start / serverPageSize);
  const last = Math.floor((start + pageSize) / serverPageSize), items: T[] = [];
  for (let index = first; index <= last; index++) {
    const rows = await read(index);
    items.push(...rows);
    if (rows.length < serverPageSize) break;
  }
  const offset = start - first * serverPageSize;
  return { items: items.slice(offset, offset + pageSize), page, hasNext: items.length > offset + pageSize };
}
