import { Reader, BlobWriter, ZipReader, type FileEntry } from '@zip.js/zip.js/index-native.js';
import { safeRelativePath, safeUploadFilename } from './upload';
import type { RarMember } from './archive-rar.worker';

/** 源文件只保留惰性读取句柄；GB 级 ZIP 使用 Blob 随机访问，不把原包整体转为内存数组。 */
export interface ArchiveSource {path:string;name:string;size:number;extension:string;problem?:string;open:(signal?:AbortSignal)=>Promise<File>}
export interface ArchiveSources {items:ArchiveSource[];dispose:()=>Promise<void>}
export const MAX_ARCHIVE_ITEMS=20_000,MAX_SOURCE_BYTES=64*1024**3,MAX_ITEM_BYTES=50*1024**2;
// 整理器与 ZIP 条目读取都接受 200 MiB PPTX，普通文档仍限 50 MiB。
export const archiveItemLimit=(name:string)=>archiveExtension(name)==='pptx'?200*1024**2:MAX_ITEM_BYTES;
export const archiveExtension=(name:string)=>/\.([^.\\/]+)$/.exec(name)?.[1]?.toLowerCase()||'';
export function abortArchive(signal?:AbortSignal){if(signal?.aborted)throw new DOMException('已取消整理','AbortError');}
export const archiveTick=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
/** 固定按请求范围读取，避免库在 Blob.stream 不可靠的运行环境回退为整包 arrayBuffer。 */
export class ArchiveRangeReader extends Reader<Blob> {
  constructor(private readonly blob:Blob){super(blob);this.size=blob.size;}
  async readUint8Array(offset:number,length:number){
    if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(length)||offset<0||length<0||offset+length>this.blob.size||length>32*1024**2)throw Error('压缩包读取范围或目录大小超过安全上限。');
    const bytes=new Uint8Array(await this.blob.slice(offset,offset+length).arrayBuffer());
    if(bytes.length!==length)throw Error('压缩包分段读取不完整。');return bytes;
  }
}
export function safeArchiveFilename(name:string){
  return safeUploadFilename(name);
}
function relative(path:string){
  const normalized=path.replaceAll('\\','/');
  if(!safeRelativePath(normalized) || normalized.split('/').length>24)throw Error('来源含无效路径或目录过深，请核对后重新选择。');
  return normalized;
}
function openRar(file:File,budget:number,limit:number,signal?:AbortSignal):Promise<{members:RarMember[];bytes:number}>{
  return new Promise((resolve,reject)=>{
    abortArchive(signal);
    const worker=new Worker(new URL("./archive-rar.worker.ts",import.meta.url),{type:"module"});
    const cleanup=()=>{clearTimeout(timeout);signal?.removeEventListener("abort",cancel);worker.terminate();};
    const fail=(error:Error)=>{cleanup();reject(error);};
    const cancel=()=>fail(new DOMException("已取消整理","AbortError"));
    const timeout=setTimeout(()=>fail(Error("RAR 读取超时，请在本机解压后重新选择文件夹。")),90_000);
    signal?.addEventListener("abort",cancel,{once:true});
    worker.onmessage=(event:MessageEvent<{members:RarMember[];bytes:number;error?:string}>)=>{
      if(event.data.error){fail(Error(event.data.error));return;}
      cleanup();resolve(event.data);
    };
    worker.onerror=()=>fail(Error("当前浏览器无法展开 RAR，请解压后选择文件夹。"));
    worker.postMessage({file,budget,limit});
  });
}
export async function readArchiveSources(files:File[],signal?:AbortSignal,onprogress?:(count:number)=>void):Promise<ArchiveSources>{
  const items:ArchiveSource[]=[],readers:ZipReader<Blob>[]=[];
  let total=0,metadataCount=0,rarBudget=256*1024**2,nestedZipBudget=256*1024**2;
  const append=(source:ArchiveSource)=>{if(items.length>=MAX_ARCHIVE_ITEMS)throw Error('单批来源最多 20000 个条目，请按活动分批选择。');items.push(source);onprogress?.(items.length);};
  const dispose=async()=>{await Promise.allSettled(readers.map(reader=>reader.close()));};
  // 归档包和目录选入走同一条路径；包内嵌套也有明确的深度和总量限制。
  async function expand(source:ArchiveSource,depth=0):Promise<void>{
    if(source.problem||!['zip','rar'].includes(source.extension)){append(source);return;}
    if(depth>=3){append({...source,problem:"压缩包嵌套超过 3 层，请解压这个包后重新选择。"});return;}
    if(source.extension==='rar'){
      try{
        if(source.size>128*1024**2)throw Error("RAR 超过 128 MB，请在本机解压后选择文件夹。");
        const pack=await openRar(await source.open(signal),rarBudget,MAX_ARCHIVE_ITEMS-metadataCount,signal);
        rarBudget-=pack.bytes;metadataCount+=pack.members.length;
        if(!pack.members.length)throw Error("RAR 中没有文件。");
        for(const member of pack.members){
          const part=relative(member.name),path=relative(source.path+"/"+part),name=part.split("/").at(-1)!;
          await expand({path,name,size:member.size,extension:archiveExtension(name),problem:member.problem,
            open:async next=>{abortArchive(next);if(!member.file)throw Error(member.problem||"RAR 内文件读取失败。");return member.file;}},depth+1);
        }
      }catch(cause){
        abortArchive(signal);
        append({...source,problem:cause instanceof Error?cause.message:"RAR 读取失败。"});
      }
      return;
    }
    if(depth){
      nestedZipBudget-=source.size;
      if(nestedZipBudget<0){append({...source,problem:"同批嵌套 ZIP 超过 256 MB，请分批解压后选择文件夹。"});return;}
    }
    const file=await source.open(signal);
    const path=source.path;
    const reader=new ZipReader(new ArchiveRangeReader(file),{useWebWorkers:false,strictness:'strict',filenameValidation:'strict',checkCrc32:true});readers.push(reader);
    const seen=new Set<string>();
    for await(const entry of reader.getEntriesGenerator()){
      abortArchive(signal);if(++metadataCount>MAX_ARCHIVE_ITEMS)throw Error('压缩包目录条目超过 20000 个，请按活动分批整理。');if(entry.directory)continue;
      const part=relative(entry.filename),entryPath=relative(`${path}/${part}`);
      if(seen.has(part))throw Error('ZIP 包含重复路径，请核对原包后导入。');seen.add(part);
      const data=entry as FileEntry,ext=archiveExtension(part),name=part.split('/').pop()!;
      const maximum=/^(jpg|jpeg|png|webp|bmp)$/.test(ext)?128*1024**2:archiveItemLimit(name);
      const problem=entry.encrypted?'加密条目请先在本机解密。':entry.uncompressedSize>maximum?'单文件超过当前安全处理上限，请单独处理。':entry.uncompressedSize>Math.max(1,entry.compressedSize)*100?'条目解压比例超过安全范围。':undefined;
      const member:ArchiveSource={path:entryPath,name,size:entry.uncompressedSize,extension:ext,problem,open:async next=>{
        abortArchive(next);if(problem)throw Error(problem);
        const blob=await data.getData(new BlobWriter(),{signal:next,useWebWorkers:false,checkCrc32:true,checkOverlappingEntry:true,onprogress:written=>{abortArchive(next);if(written>maximum)throw Error('实际解压数据超过安全上限。');}});
        if(blob.size!==entry.uncompressedSize || blob.size>maximum)throw Error('条目实际大小与目录声明不符。');
        return new File([blob],name,{lastModified:0});
      }};
      if(!problem&&['zip','rar'].includes(ext)){
        try{await expand(member,depth+1);}
        catch(cause){abortArchive(signal);append({...member,problem:cause instanceof Error?cause.message:"嵌套 ZIP 读取失败。"});}
      }else append(member);
      if(items.length%40===0)await archiveTick();
    }
    if(!seen.size)append({...source,problem:"ZIP 中没有文件。"});
  }
  try{
    for(const file of files){
      abortArchive(signal);total+=file.size;if(total>MAX_SOURCE_BYTES)throw Error('单批来源总量最多 64 GiB，请按活动分批选择。');
      const path=relative(file.webkitRelativePath || file.name),extension=archiveExtension(file.name);
      await expand({path,name:file.name,size:file.size,extension,problem:extension==="7z"?"7Z 请在本机解压，再选择整个文件夹。":undefined,open:async next=>{abortArchive(next);return file;}});
    }
    return {items,dispose};
  }catch(error){await dispose();throw error;}
}
