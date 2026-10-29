/** 浏览器工具的导出只生成本地文件，不上传内容或把业务资料写入持久化缓存。 */
export function downloadToolFile(blob:Blob,name:string){
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_');link.click();
 // 下载接收地址后释放对象，避免连续导出留下大文件引用。
 window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
