import { apiRequest, downloadArchive, type DownloadOptions } from './http';
import type { DirectoryFolder } from '../components/files/DirectoryFolders.vue';

/** 目录仅携带业务标识；下载和回收继续走带会话与 CSRF 的同源接口。 */
export interface DirectoryTrail {id:string;name:string}
export interface DirectoryPage<T> {items:T[];total:number;page:number;pageSize:number;folders:boolean;breadcrumbs:DirectoryTrail[]}
export interface DirectoryFile {canDownload?:boolean;canExport?:boolean;canTrash?:boolean;canRestore?:boolean;canPurge?:boolean;id:string;filename:string;source:'PROJECT'|'RESOURCE';historical:boolean;contentType:string;sizeBytes:number;uploadedAt:string;uploadedBy:string;ownerName:string;projectId:string|null;materialId:string|null;resourceId:string|null;resourceKind:string|null;recycleRevision:number;deletedAt:string|null;canManage?:boolean}
/** 删除和下载选择相互独立；空选项只允许显式目录操作或回收站清空。 */
export interface FileBatch {action:'TRASH'|'RESTORE'|'PURGE';folder:string;source:string;search:string;items:{id:string;revision:number}[];confirmed:boolean}
export type FileDirectoryPage=DirectoryPage<DirectoryFile|DirectoryFolder>;
export const fileDirectoryApi={
 list:(filters:Record<string,string|number|boolean>)=>apiRequest<FileDirectoryPage>('/files/browse?'+new URLSearchParams(Object.entries(filters).map(([key,value])=>[key,String(value)]))),
 favorites:()=>apiRequest<{folder:string;label:string;canOpen?:boolean}[]>('/files/favorites'),
 favorite:(folder:string,remove=false)=>apiRequest('/files/favorites',{method:remove?'DELETE':'POST',body:JSON.stringify({folder})}),
 archive:(folder:string,ids:string[],source='',options:DownloadOptions={},filter?:{search:string})=>downloadArchive('/files/archive','归档材料.zip',{folder,ids,source,...filter?{search:filter.search}:{}},options),
 recycle:(row:DirectoryFile,restore=false)=>apiRequest(`/files/${row.source}/${row.id}/${restore?'restore':'trash'}`,{method:'POST',body:JSON.stringify({revision:row.recycleRevision})}),
 batch:(input:FileBatch)=>apiRequest<{changed:number;retainedShared:number;cleanupPending:number}>('/files/batch',{method:'POST',body:JSON.stringify(input)}),
};
export function fileEndpoint(row:DirectoryFile){return row.source==='PROJECT'?`/projects/${row.projectId}/materials/${row.materialId}/files/${row.id}/download`:`/resources/${row.resourceId}/files/${row.id}/download`;}
