import { unzipSync } from "fflate";
import { safeRelativePath } from "./upload";

/** ZIP 在提交前展开为可逐文件匹配的队列；先限制元数据再解压，避免巨量内存分配。RAR/7Z 保留原包。 */
export async function expandHistoricalFiles(files: File[]) {
  const result: {file: File; path: string}[] = [];
  let total = 0, count = 0;
  for (const file of files) {
    const path = file.webkitRelativePath || file.name;
    if (!safeRelativePath(path)) throw new Error("文件包含无效相对路径。");
    if (!file.name.toLowerCase().endsWith(".zip")) { result.push({file,path}); continue; }
    if (file.size > 50*1024*1024) throw new Error("ZIP 原包最多 50 MB，请拆分后导入。");
    const paths = new Set<string>();
    const unpacked = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter(entry) {
      if (entry.name.endsWith("/")) return false;
      total += entry.originalSize;
      if (++count > 500 || !safeRelativePath(entry.name) || paths.has(entry.name) || entry.originalSize > 50*1024*1024 || total > 100*1024*1024 || entry.originalSize > Math.max(1,entry.size)*100) throw new Error("ZIP 含重复或无效路径，或条目数、解压大小/比例超过限制。请拆包核对后导入。");
      paths.add(entry.name); return true;
    }});
    for (const [name, bytes] of Object.entries(unpacked)) result.push({file:new File([bytes as Uint8Array<ArrayBuffer>],name.split("/").pop()!),path:path+"/"+name});
  }
  return result;
}
