import { Reader, BlobWriter, ZipReader, type FileEntry } from '@zip.js/zip.js/index-native.js';
import { safeRelativePath } from './upload';

/** 源文件只保留惰性读取句柄；GB 级 ZIP 使用 Blob 随机访问，不把原包整体转为内存数组。 */
export interface ArchiveSource {path:string;name:string;size:number;extension:string;problem?:string;open:(signal?:AbortSignal)=>Promise<File>}
export interface ArchiveSources {items:ArchiveSource[];dispose:()=>Promise<void>}
export const MAX_ARCHIVE_ITEMS=20_000,MAX_SOURCE_BYTES=64*1024**3,MAX_ITEM_BYTES=50*1024**2;
export const archiveExtension=(name:string)=>name.split('.').pop()?.toLowerCase() || '';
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
  const clean=name.normalize('NFKC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\ufeff]/g,'_').replace(/^\.+/,'').trim().replace(/[. ]+$/,'');
  const dot=clean.lastIndexOf('.'),extension=dot>=0?clean.slice(dot):'',base=dot>=0?clean.slice(0,dot):clean;
  return (base || '归档文件').slice(0,Math.max(1,160-extension.length))+extension;
}
function relative(path:string){
  const normalized=path.replaceAll('\\','/');
  if(!safeRelativePath(normalized) || normalized.split('/').length>24)throw Error('来源含无效路径或目录过深，请核对后重新选择。');
  return normalized;
}
export async function readArchiveSources(files:File[],signal?:AbortSignal,onprogress?:(count:number)=>void):Promise<ArchiveSources>{
  const items:ArchiveSource[]=[],readers:ZipReader<Blob>[]=[];
  let total=0,metadataCount=0;
  const append=(source:ArchiveSource)=>{if(items.length>=MAX_ARCHIVE_ITEMS)throw Error('单批来源最多 20000 个条目，请按活动分批选择。');items.push(source);onprogress?.(items.length);};
  const dispose=async()=>{await Promise.allSettled(readers.map(reader=>reader.close()));};
  try{
    for(const file of files){
      abortArchive(signal);total+=file.size;if(total>MAX_SOURCE_BYTES)throw Error('单批来源总量最多 64 GiB，请按活动分批选择。');
      const path=relative(file.webkitRelativePath || file.name),extension=archiveExtension(file.name);
      if(extension!=='zip'){
        append({path,name:file.name,size:file.size,extension,...(['rar','7z'].includes(extension)?{problem:'RAR/7Z 请先在本机解压，再选择整个文件夹。'}:{}),open:async next=>{abortArchive(next);return file;}});
        continue;
      }
      const reader=new ZipReader(new ArchiveRangeReader(file),{useWebWorkers:false,strictness:'strict',filenameValidation:'strict',checkCrc32:true});readers.push(reader);
      const seen=new Set<string>();
      for await(const entry of reader.getEntriesGenerator()){
        abortArchive(signal);if(++metadataCount>MAX_ARCHIVE_ITEMS)throw Error('压缩包目录条目超过 20000 个，请按活动分批整理。');if(entry.directory)continue;
        const part=relative(entry.filename),entryPath=relative(`${path}/${part}`);
        if(seen.has(part))throw Error('ZIP 包含重复路径，请核对原包后导入。');seen.add(part);
        const data=entry as FileEntry,ext=archiveExtension(part),name=part.split('/').pop()!;
        const maximum=/^(jpg|jpeg|png|webp|bmp)$/.test(ext)?128*1024**2:MAX_ITEM_BYTES;
        const problem=entry.encrypted?'加密条目请先在本机解密。':entry.uncompressedSize>maximum?'单文件超过当前安全处理上限，请单独处理。':entry.uncompressedSize>Math.max(1,entry.compressedSize)*100?'条目解压比例超过安全范围。':undefined;
        append({path:entryPath,name,size:entry.uncompressedSize,extension:ext,problem,open:async next=>{
          abortArchive(next);if(problem)throw Error(problem);
          const blob=await data.getData(new BlobWriter(),{signal:next,useWebWorkers:false,checkCrc32:true,checkOverlappingEntry:true,onprogress:written=>{abortArchive(next);if(written>maximum)throw Error('实际解压数据超过安全上限。');}});
          if(blob.size!==entry.uncompressedSize || blob.size>maximum)throw Error('条目实际大小与目录声明不符。');
          return new File([blob],name,{lastModified:0});
        }});
        if(items.length%40===0)await archiveTick();
      }
    }
    return {items,dispose};
  }catch(error){await dispose();throw error;}
}
