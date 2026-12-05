/** 浏览器只在 drop 回调中开放条目。先捕获引用，再逐层读取，保留相对路径和明确的读取失败项。 */
export async function readDroppedFiles(transfer: DataTransfer,limit=20_000): Promise<{files:File[];unreadable:string[]}> {
  const fallback=Array.from(transfer.files);
  const items=Array.from(transfer.items).filter(item=>item.kind==="file").map(item=>({
    entry:item.webkitGetAsEntry?.(),
    file:item.getAsFile(),
  }));
  if(!items.some(item=>item.entry)) {
    if(fallback.length>limit)throw new Error(`一次最多选择 ${limit} 个文件，请分批添加。`);
    return {files:fallback,unreadable:[]};
  }

  const files:File[]=[],unreadable:string[]=[];
  function add(file:File,path?:string) {
    if(files.length>=limit)throw new Error(`一次最多选择 ${limit} 个文件，请分批添加。`);
    if(path)Object.defineProperty(file,"webkitRelativePath",{value:path});
    files.push(file);
  }
  async function read(entry:FileSystemEntry,parent=""):Promise<void> {
    const path=parent?parent+"/"+entry.name:entry.name;
    if(entry.isFile) {
      let file:File;
      try {file=await new Promise<File>((resolve,reject)=>(entry as FileSystemFileEntry).file(resolve,reject));}
      catch {unreadable.push(path);return;}
      add(file,parent?path:undefined);
    }else if(entry.isDirectory) {
      const reader=(entry as FileSystemDirectoryEntry).createReader();
      // Chromium 会把同一目录拆成多个回调批次，只有返回空列表才表示读完。
      for(;;) {
        let entries:FileSystemEntry[];
        try {entries=await new Promise<FileSystemEntry[]>((resolve,reject)=>reader.readEntries(resolve,reject));}
        catch {unreadable.push(path);return;}
        if(!entries.length)break;
        for(const child of entries)await read(child,path);
      }
    }else unreadable.push(path);
  }
  for(const item of items) {
    if(item.entry)await read(item.entry);
    else if(item.file)add(item.file);
  }
  return {files,unreadable};
}
