import { BlobWriter, TextWriter, ZipReader, type FileEntry } from '@zip.js/zip.js/index-native.js';
import { abortArchive, ArchiveRangeReader } from './archive-sources';
import { archiveImageDimensions } from './archive-photos';

/** 文档只作为数据读取：Office 仅提取有界 XML/栅格图片，PDF 由本机隔离 worker 渲染，不执行宏、链接或文档指令。 */
export interface DocumentPage {text:string;images:Blob[]}
export interface LocalDocument {count:number;page:(index:number,images?:boolean)=>Promise<DocumentPage>;close:()=>Promise<void>}
export const canPreviewDocument=(name:string)=>/\.(pdf|pptx|docx|txt|md|csv)$/i.test(name);
export function decodedXml(value:string){return value.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi,(_,entity:string)=>{
  const named:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
  if(entity[0]!=='#')return named[entity.toLowerCase()] || '';
  const code=entity[1]?.toLowerCase()==='x'?parseInt(entity.slice(2),16):parseInt(entity.slice(1),10);
  return code>0 && code<=0x10ffff?String.fromCodePoint(code):'';
});}
export function officeText(xml:string){
  const result:string[]=[];let size=0;
  for(const match of xml.matchAll(/<(?:[\w.-]+:)?t\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?t\s*>|<\/(?:[\w.-]+:)?p\s*>/g)){
    const part=match[1]===undefined?'\n':decodedXml(match[1]);size+=part.length;if(size>80_000)break;result.push(part);
  }
  return result.join('').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
function attribute(tag:string,name:string){return decodedXml(tag.match(new RegExp(`\\b${name}=["']([^"']*)["']`))?.[1] || '');}
function related(base:string,target:string){
  if(/^[a-z]+:|^[\\/]/i.test(target))return '';
  const parts=base.split('/').slice(0,-1);
  for(const part of target.replaceAll('\\','/').split('/')){if(part==='..'){if(!parts.length)return '';parts.pop();}else if(part && part!=='.')parts.push(part);}
  return parts.join('/');
}
function relationships(xml:string,base:string){
  const result=new Map<string,string>();
  for(const match of xml.matchAll(/<(?:[\w.-]+:)?Relationship\b[^>]*>/g))if(attribute(match[0],'TargetMode')!=='External')result.set(attribute(match[0],'Id'),related(base,attribute(match[0],'Target')));
  return result;
}
export async function openOfficeDocument(file:Blob,extension:string,signal?:AbortSignal):Promise<LocalDocument>{
  const reader=new ZipReader(new ArchiveRangeReader(file),{useWebWorkers:false,strictness:'strict',filenameValidation:'strict',checkCrc32:true});
  try{
    const parts=new Map<string,FileEntry>();let metadataCount=0;
    for await(const entry of reader.getEntriesGenerator()){abortArchive(signal);if(++metadataCount>6000)throw Error('Office 文件结构过大，请下载原件查看。');if(!entry.directory)parts.set(entry.filename,entry as FileEntry);}
    const xml=async(name:string)=>{
      abortArchive(signal);const entry=parts.get(name);if(!entry)return '';
      if(entry.uncompressedSize>8*1024**2)throw Error('文档 XML 超过预览上限。');
      return entry.getData(new TextWriter(),{signal,useWebWorkers:false,checkCrc32:true,onprogress:n=>{if(n>8*1024**2)throw Error('文档文本超过预览上限。');}});
    };
    let slides:string[]=[];let paragraphs:string[]=[];
    if(extension==='pptx'){
      const rels=relationships(await xml('ppt/_rels/presentation.xml.rels'),'ppt/presentation.xml');
      slides=Array.from((await xml('ppt/presentation.xml')).matchAll(/<(?:[\w.-]+:)?sldId\b[^>]*>/g),match=>rels.get(attribute(match[0],'r:id')) || '').filter(name=>parts.has(name));
      if(!slides.length)slides=[...parts.keys()].filter(name=>/^ppt\/slides\/slide\d+\.xml$/.test(name)).sort((a,b)=>Number(a.match(/(\d+)\.xml$/)?.[1])-Number(b.match(/(\d+)\.xml$/)?.[1]));
      if(slides.length>1000)throw Error('课件超过 1000 页，请下载原件查看。');
    }else paragraphs=officeText(await xml('word/document.xml')).split('\n');
    const count=extension==='pptx'?slides.length:Math.max(1,Math.ceil(paragraphs.length/35));
    return {count,close:()=>reader.close(),page:async(index,includeImages=true)=>{
      abortArchive(signal);if(index<0 || index>=count)throw Error('预览页码无效。');
      const name=extension==='pptx'?slides[index]!:'word/document.xml';
      const text=extension==='pptx'?officeText(await xml(name)):paragraphs.slice(index*35,(index+1)*35).join('\n');
      const images:Blob[]=[];
      if(includeImages){
        const slash=name.lastIndexOf('/'),relsName=`${name.slice(0,slash)}/_rels/${name.slice(slash+1)}.rels`;
        let bytes=0,pixels=0;
        for(const target of relationships(await xml(relsName),name).values()){
          if(!/^(ppt|word)\/media\/.+\.(png|jpe?g|webp|bmp)$/i.test(target) || images.length>=6)continue;
          const entry=parts.get(target);if(!entry || entry.uncompressedSize>8*1024**2 || bytes+entry.uncompressedSize>12*1024**2)continue;
          bytes+=entry.uncompressedSize;
          const blob=await entry.getData(new BlobWriter(),{signal,useWebWorkers:false,checkCrc32:true,onprogress:n=>{if(n>8*1024**2)throw Error('预览图片过大。');}});
          try{const size=await archiveImageDimensions(blob,12_000_000);if(pixels+size.width*size.height>12_000_000)continue;pixels+=size.width*size.height;images.push(blob);}catch(error){if(signal?.aborted)throw error;/* 超大或非栅格内容不参与预览，原件仍可下载。 */}
        }
      }
      return {text,images};
    }};
  }catch(error){await reader.close();throw error;}
}
/** 解析模块是公共静态资源，可与受保护的文件下载并行；这里不会打开或解析文件。 */
export function preparePdfEngine(){
  return Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
}
export async function loadPdf(file:Blob,signal?:AbortSignal){
  abortArchive(signal);
  const [[pdfjs,worker],bytes]=await Promise.all([preparePdfEngine(),file.arrayBuffer()]);
  abortArchive(signal);
  pdfjs.GlobalWorkerOptions.workerSrc=worker.default;
  const task=pdfjs.getDocument({data:new Uint8Array(bytes),useWasm:false,enableXfa:false,useSystemFonts:true,maxImageSize:20_000_000,canvasMaxAreaInBytes:32*1024**2,disableAutoFetch:true});
  const stop=()=>{void task.destroy();};signal?.addEventListener('abort',stop,{once:true});
  // 无人值守整理不能停在密码询问；加密文档保留原件，交由用户另行打开。
  task.onPassword=(updatePassword:(value:string|Error)=>void)=>updatePassword(Error('加密 PDF 不进行自动读取，请下载原件查看。'));
  try{abortArchive(signal);return await task.promise;}catch(error){await task.destroy();abortArchive(signal);throw error;}finally{signal?.removeEventListener('abort',stop);}
}
export async function extractArchiveText(file:File,signal?:AbortSignal){
  const extension=file.name.split('.').pop()?.toLowerCase();abortArchive(signal);
  if(extension==='docx' || extension==='pptx'){
    const document=await openOfficeDocument(file,extension,signal);
    try {const pages:string[]=[];for(let i=0;i<Math.min(extension==='pptx'?3:5,document.count);i++){abortArchive(signal);pages.push((await document.page(i,false)).text);}return pages.join('\n').slice(0,60_000);}finally{await document.close();}
  }
  if(extension==='pdf'){
    const document=await loadPdf(file,signal);
    const stop=()=>{void document.loadingTask.destroy();};signal?.addEventListener('abort',stop,{once:true});
    try{const texts:string[]=[];for(let i=1;i<=Math.min(3,document.numPages);i++){abortArchive(signal);const content=await(await document.getPage(i)).getTextContent();texts.push(content.items.map(item=>'str' in item?item.str:'').join(' '));}abortArchive(signal);return texts.join('\n').slice(0,40_000);}finally{signal?.removeEventListener('abort',stop);await document.loadingTask.destroy();}
  }
  if(extension==='txt' || extension==='md')return(await file.slice(0,512*1024).text()).slice(0,60_000);
  return '';
}
