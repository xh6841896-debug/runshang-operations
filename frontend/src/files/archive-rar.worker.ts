import { createExtractorFromData, type FileHeader } from "node-unrar-js/esm/index.esm.js";
import wasmUrl from "node-unrar-js/esm/js/unrar.wasm?url";

export interface RarMember {name:string;size:number;file?:File;problem?:string}

// 在可终止的 Worker 中解包。目录预检限制内存用量，原始路径只作为业务元数据，永远不写本机路径。
self.addEventListener("message",async(event:MessageEvent<{file:File;budget:number;limit:number}>)=>{
  const {file,budget,limit}=event.data;
  try{
    const response=await fetch(wasmUrl);
    if(!response.ok)throw Error("RAR 解包组件暂不可用。");
    const wasmBinary=await response.arrayBuffer();
    const extractor=await createExtractorFromData({data:await file.arrayBuffer(),wasmBinary});
    const header=extractor.getFileList();
    const members:RarMember[]=[];
    const allowed=new Map<string,RarMember>();
    const seen=new Set<string>();
    let bytes=0,count=0;
    for(const item of header.fileHeaders){
      if(++count>limit)throw Error("RAR 条目数量过多，请在本机解压后分批选择。");
      if(item.flags.directory)continue;
      const member:RarMember={name:item.name,size:item.unpSize};
      members.push(member);
      if(seen.has(item.name))throw Error("RAR 中有重复路径，请在本机核对后再选择。");
      seen.add(item.name);
      member.problem=entryProblem(item);
      if(member.problem)continue;
      bytes+=item.unpSize;
      if(bytes>budget)throw Error("RAR 批量展开超过 256 MB，请在本机解压后分批选择文件夹。");
      allowed.set(item.name,member);
    }
    if(header.arcHeader.flags.volume)throw Error("这是分卷 RAR，请在本机完整解压后选择文件夹。");
    if(allowed.size) {
      try{
        for(const {fileHeader,extraction} of extractor.extract({files:item=>allowed.has(item.name)}).files) {
          const member=allowed.get(fileHeader.name);
          if(!member||!extraction||extraction.byteLength!==member.size)continue;
          member.file=new File([new Uint8Array(extraction)],member.name.split(/[\\/]/).at(-1)!,{lastModified:0});
        }
      }catch{/* 已完整读取的条目继续保留，未读取的逐个留在需处理列表。 */}
      for(const member of allowed.values())if(!member.file)member.problem="RAR 内文件读取不完整，请核对原包后替换。";
    }
    self.postMessage({members,bytes});
  }catch(cause){
    const reason=(cause as {reason?:string})?.reason;
    const message=reason==="ERAR_MISSING_PASSWORD"||reason==="ERAR_BAD_PASSWORD"?"RAR 已加密，请在本机解密后选择文件夹。":
      reason?"无法读取 RAR，请核对格式和压缩包完整性。":cause instanceof Error?cause.message:"RAR 读取失败。";
    self.postMessage({error:message});
  }
});

function entryProblem(item:FileHeader){
  if(item.flags.encrypted)return "RAR 内文件已加密，请在本机解密后替换。";
  if(!Number.isSafeInteger(item.unpSize)||item.unpSize<0||item.unpSize>200*1024**2)return "RAR 内单个文件超过 200 MB，请单独处理。";
  if(item.unpSize>Math.max(1,item.packSize)*100)return "RAR 内文件展开比例过高，请在本机解压后选择。";
}
