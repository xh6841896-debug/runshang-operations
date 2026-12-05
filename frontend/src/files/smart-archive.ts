import { fingerprint, fileExtensions, type FilePolicy } from './upload';
import { abortArchive, archiveTick, archiveItemLimit, readArchiveSources, safeArchiveFilename, type ArchiveSource, type ArchiveSources } from './archive-sources';
import { extractArchiveText } from './archive-documents';
import { analyzeArchivePhoto, archiveImageDimensions, compressArchivePhoto, similarArchivePhotos, type PhotoMetric } from './archive-photos';

/** 一键整理只在本机生成可解释计划；跳过录像后才读取字节，所有业务写入留到用户确认整批归档之后。 */
export type ArchiveRole='PLAN'|'RECORD'|'COURSEWARE'|'PHOTO'|'PUBLICITY'|'INTERNAL'|'OTHER';
export type ArchiveDecision='keep'|'skip'|'duplicate'|'review';
export interface ArchiveCandidate {key:string;kind:'LECTURER'|'VENUE';name:string;organization:string;address:string;region:string}
export interface SmartArchiveEntry {
  id:string;source:ArchiveSource;group:string;role:ArchiveRole;decision:ArchiveDecision;reason:string;sourceHash:string;text:string;aliases:string[];
  photo?:PhotoMetric;photoOverride?:boolean;resizeOnServer?:boolean;preparedFile?:File;preparedSize?:number;speakerKey:string;date:string;categoryId:string;projectId:string;activityId:string;
  status:'ready'|'uploading'|'saved'|'failed'|'cancelled';progress:number;bytesPerSecond?:number;materialId?:string;sharedId?:string;error:string;
  // 文件补传与共享关联独立，已入库的材料不会因共享失败重新进入上传队列。
  repair?:'replace'|'retry';shareError?:string;errorRequestId?:string;alreadyArchived?:boolean;
}
export interface SmartArchivePlan {entries:SmartArchiveEntry[];candidates:ArchiveCandidate[];warnings:string[];dispose:()=>Promise<void>}
export const archiveRoleNames:Record<ArchiveRole,string>={PLAN:'项目方案',RECORD:'过程记录',COURSEWARE:'讲师课件',PHOTO:'现场照片',PUBLICITY:'宣传成果',INTERNAL:'内部凭证',OTHER:'其他材料'};
const compact=(value:string)=>value.normalize('NFKC').replace(/[\p{P}\p{Z}\s]/gu,'').toLowerCase();
const protectedImage=/签到|签名|签收|证书|资质|身份证|合同|票据|发票|报销|课酬|费用|回执|扫描|表单|报名|营业执照|出勤|证明|评价|反馈/;
const video=/^(mp4|mov|webm|m4v|avi|mkv|wmv|flv|mts|m2ts|3gp)$/i;
const photo=/^(jpg|jpeg|png|webp|bmp)$/i;
export function archiveGroup(path:string){
  const parts=path.split('/').slice(0,-1),events=parts.filter(part=>/培训|辅导|交流|论坛|会议|会展|竞赛|第一场|第[一二三四五六七八九十\d]+场/.test(part) && !/签到|照片|课件|授课|ppt/i.test(part));
  const group=events.at(-1) || (/^20\d{2}/.test(parts[0] || '')?parts[1]:parts[0]) || '本批材料';
  return compact(group.replace(/^\[压缩文件版本\]/,'').replace(/^【\d+】/,'').replace(/^第[^：:]{1,8}场[：:]?/,''));
}
export function archiveRole(path:string):ArchiveRole {
  const ext=path.split('.').pop() || '';
  if(/课酬|劳务费|报销|付款|银行|工资|身份证/.test(path))return 'INTERNAL';
  if(protectedImage.test(path))return 'RECORD';
  if(/海报|背景[板版]|欢迎屏|物料|新闻|报道|公众号/.test(path))return 'PUBLICITY';
  if(/课件|讲义|教材|授课|老师ppt|讲师ppt|培训ppt/i.test(path) && /^(pptx?|pdf|docx?)$/i.test(ext))return 'COURSEWARE';
  if(/方案|议程|主持稿|通知|邀请函|共同举办/.test(path))return 'PLAN';
  // 普通演示文稿先作为待识别讲师的课件；海报、背景板与方案已在前面的明确规则中排除。
  if(/^pptx?$/i.test(ext))return 'COURSEWARE';
  if(photo.test(ext))return 'PHOTO';
  return 'OTHER';
}
function initialDecision(source:ArchiveSource){
  if(video.test(source.extension))return {decision:'skip' as const,reason:'现场视频默认不归档，原文件保留在本机。'};
  if(/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini|~\$)/i.test(source.path) || /^(lnk|url|tmp|bak|exe|dll|bat|cmd|ps1|js|vbs)$/i.test(source.extension))return {decision:'skip' as const,reason:'快捷方式、程序或临时文件不作为历史材料归档。'};
  if(source.problem)return {decision:'review' as const,reason:source.problem};
  if(!fileExtensions.includes(source.extension) || ['zip','rar','7z'].includes(source.extension))return {decision:'review' as const,reason:'暂不自动展开此格式，请解压或转换后继续。'};
  if(!source.size)return {decision:'review' as const,reason:'文件为空。'};
  const maximum=archiveRole(source.path)==='PHOTO'?128*1024**2:archiveItemLimit(source.name);
  if(source.size>maximum)return {decision:'review' as const,reason:'该单文件超过处理上限，请单独处理；同批其他材料可继续。'};
  return {decision:'keep' as const,reason:''};
}
function dateIn(text:string){
  const values=new Set<string>();
  for(const match of text.matchAll(/(20\d{2})\s*(?:年|[-/.])\s*(\d{1,2})\s*(?:月|[-/.])\s*(\d{1,2})\s*日?/g)){
    const date=`${match[1]}-${match[2]!.padStart(2,'0')}-${match[3]!.padStart(2,'0')}`,parsed=new Date(date+'T00:00:00Z');
    if(Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10)===date)values.add(date);
  }
  return values;
}
function documentDates(text:string){
  const lines=text.split('\n'),specific:string[]=[];
  lines.forEach((line,index)=>{if(/活动时间|会议时间|举办时间|培训时间/.test(line))specific.push(lines.slice(index,index+3).join(' '));});
  return dateIn(specific.length?specific.join('\n'):lines.slice(0,10).join('\n'));
}
function speakerLine(value:string){
  const line=value.replace(/^[—\-－\s]+/,'');
  const match=line.match(/^([\u4e00-\u9fff]{2,4}|[\u4e00-\u9fff]\s+[\u4e00-\u9fff]{1,2})\s+(.{2,160})$/);
  if(!match)return;
  const name=match[1]!.replace(/\s/g,''),tail=match[2]!.trim();
  if(/主持人|汇报人|报告人|联系人|活动|政策|领导|讲师|课件|时间|职务/.test(name) || !/公司|协会|局|厅|大学|学院|科技|银行|海关|中心|促进会/.test(tail))return;
  const organization=(tail.match(/^(.+?(?:有限公司|公司|协会|大学|学院|海关|促进会|科技|银行|中心|厅|局))/)?.[1] || tail.split(/\s{2,}|[\/／]/)[0]!).slice(0,160);
  return {name,organization};
}
function collectClues(plan:SmartArchivePlan){
  const candidates=new Map<string,ArchiveCandidate>(),dates=new Map<string,Set<string>>();
  const add=(candidate:Omit<ArchiveCandidate,'key'>)=>{const key=`${candidate.kind}|${compact(candidate.name)}|${compact(candidate.organization || candidate.address)}`;if(!candidates.has(key))candidates.set(key,{...candidate,key:`resource-${candidates.size+1}`});};
  for(const entry of plan.entries.filter(row=>row.decision==='keep' && row.role==='PLAN' && row.text)){
    const lines=entry.text.split('\n').map(line=>line.trim()).filter(Boolean);
    const values=dates.get(entry.group) || new Set<string>();documentDates(entry.text).forEach(value=>values.add(value));dates.set(entry.group,values);
    for(const line of lines){
      const speaker=speakerLine(line);if(speaker)add({kind:'LECTURER',...speaker,address:'',region:''});
      // 议程独立署名优先；不从“课程描述-姓名+简称”再次造出同名、不同机构的候选。
      const after=line.match(/^(?:主讲|讲师|授课人)[：:]\s*([\u4e00-\u9fff]{2,4}\s+.+)$/)?.[1];
      if(after){const lecturer=speakerLine(after);if(lecturer)add({kind:'LECTURER',...lecturer,address:'',region:''});}
    }
    const venueIndex=lines.findIndex(line=>/活动场地|活动地点|会议地点|举办地点/.test(line));
    if(venueIndex>=0){
      const line=lines[venueIndex]!,next=lines[venueIndex+1]||'',same=line.split(/[：:]/).slice(1).join('：');
      const venue=(same||next).trim();
      // 只有紧邻场地的明确地址字段或带门牌的括注才提取为地址；场地名称保留厅室线索。
      const inline=venue.match(/^(.+?)[（(]([^（）()]*\d+\s*号[^（）()]*)[）)]$/);
      const name=(inline?.[1]||venue).trim();
      const address=(next.match(/^(?:详细地址|场地地址|会场地址|地址)[：:]\s*(.+)$/)?.[1]||inline?.[2]||venue).trim();
      if(name&&address.length>=8&&address.length<=500&&/楼|馆|会议室|酒店|园|中心|路|街|巷|弄/.test(name+' '+address))
        add({kind:'VENUE',name:name.slice(0,160),organization:'',address,region:''});
    }
  }
  // 身份只以材料正文及明确姓名为线索；模板“汇报人”等占位词不能生成讲师档案。
  for(const entry of plan.entries.filter(row=>row.decision==='keep' && row.role==='COURSEWARE')){
    const match=entry.text.match(/(?:主讲|讲师|授课人|分享人)[：:\s]+([\u4e00-\u9fff]{2,4})/);
    if(match && ![...candidates.values()].some(item=>item.kind==='LECTURER' && item.name===match[1]))add({kind:'LECTURER',name:match[1]!,organization:'',address:'',region:''});
  }
  plan.candidates=[...candidates.values()];
  for(const entry of plan.entries){
    const datesForGroup=dates.get(entry.group);if(datesForGroup?.size===1)entry.date=[...datesForGroup][0]!;
    if(datesForGroup && datesForGroup.size>1)entry.reason=[entry.reason,'同一活动日期存在冲突，归档时请指定日期。'].filter(Boolean).join(' ');
    if(entry.role==='COURSEWARE' && entry.decision==='keep'){
      const evidence=compact(entry.source.name+'\n'+entry.text),matches=plan.candidates.filter(item=>item.kind==='LECTURER' && evidence.includes(compact(item.name)));
      if(matches.length===1)entry.speakerKey=matches[0]!.key;else entry.reason=[entry.reason,'讲师待关联；可先归入活动材料。'].filter(Boolean).join(' ');
    }
  }
}
export function recommendArchivePhotos(plan:SmartArchivePlan,count=5){
  const groups=new Map<string,SmartArchiveEntry[]>();
  for(const entry of plan.entries.filter(row=>row.role==='PHOTO' && row.photo && row.decision!=='duplicate')){const group=groups.get(entry.group)||[];group.push(entry);groups.set(entry.group,group);}
  for(const entries of groups.values()){
    // 0 表示不精选；已人工精选的目录也保留，不再次用算法减少用户选好的照片。
    const maximum=count<=0?entries.length:count;
    const selected=entries.filter(row=>row.photoOverride===true),candidates=[...entries].filter(row=>row.photoOverride===undefined).sort((a,b)=>b.photo!.quality-a.photo!.quality);
    for(const entry of candidates)if(/精选|已选照片/.test(entry.source.path)&&!selected.includes(entry))selected.push(entry);
    for(const entry of candidates)if(selected.length<maximum && !selected.some(row=>similarArchivePhotos(row.photo!.signature,entry.photo!.signature)))selected.push(entry);
    for(const entry of candidates)if(selected.length<maximum && !selected.includes(entry))selected.push(entry);
    for(const entry of entries){entry.decision=selected.includes(entry)?'keep':'skip';entry.reason=selected.includes(entry)?'保留活动照片，上传压缩副本。':'未入选本组精选照片；可点保留这张，原图仍在本机。';}
  }
}
export async function analyzeSmartArchive(files:File[],options:{signal:AbortSignal;photoCount?:number;imageResize?:FilePolicy['imageResize'];progress:(stage:string,current:number,total:number)=>void}):Promise<SmartArchivePlan>{
  const {signal,progress}=options;let sources:ArchiveSources|undefined;
  try{
    progress('扫描目录',0,0);sources=await readArchiveSources(files,signal,count=>progress('扫描目录',count,0));
    const plan:SmartArchivePlan={entries:[],candidates:[],warnings:[],dispose:sources.dispose},seen=new Map<string,SmartArchiveEntry>();let readBytes=0,textBytes=0,photos=0;
    for(let index=0;index<sources.items.length;index++){
      abortArchive(signal);const source=sources.items[index]!,initial=initialDecision(source);
      const entry:SmartArchiveEntry={id:crypto.randomUUID(),source,group:archiveGroup(source.path),role:archiveRole(source.path),...initial,sourceHash:'',text:'',aliases:[],speakerKey:'',date:'',categoryId:'',projectId:'',activityId:'',status:'ready',progress:0,error:''};plan.entries.push(entry);
      progress('识别与去重',index+1,sources.items.length);
      if(entry.decision!=='keep')continue;
      if(readBytes+source.size>8*1024**3){entry.decision='review';entry.reason='本批有效文件读取量超过 8 GiB，请分批整理。';continue;}
      try{
        const file=await source.open(signal);readBytes+=file.size;entry.sourceHash=await fingerprint(file);abortArchive(signal);
        // 相同图片若同时用于签到凭证和活动照片，不能因照片精选而丢掉凭证这一业务用途。
        const identity=`${entry.group}|${entry.role}|${entry.sourceHash}`,duplicate=seen.get(identity);
        if(duplicate){entry.decision='duplicate';entry.reason=`内容与 ${duplicate.source.path} 完全相同，作为重复副本处理；是否上传以对应文件的处理结果为准。`;duplicate.aliases.push(source.path);continue;}seen.set(identity,entry);
        if(entry.role==='PHOTO'){
          if(++photos>2000){entry.decision='review';entry.reason='本批活动照片超过 2000 张，请按活动分批整理。';continue;}
          try{
            const resize=options.imageResize;
            if(resize?.extensions.includes(source.extension)){
              const {width,height}=await archiveImageDimensions(file,resize.maxSourcePixels);
              if(Math.max(width,height)>resize.maxSourceEdge)throw Error('图片单边过长，请降低宽高后替换。');
              // 大于浏览器分析上限的原图交给服务端采样，保留活动照片归属并避免在本机完整解码。
              if(width*height>80_000_000){entry.resizeOnServer=true;entry.reason='大尺寸原图将在保存时自动缩小。';continue;}
            }
            entry.photo=await analyzeArchivePhoto(file,signal);
            if(entry.photo.paperLike){entry.role='RECORD';entry.reason='疑似扫描凭证，自动保留，不参与照片精选。';}
          }catch(error){if(signal.aborted)throw error;entry.decision='review';entry.reason=error instanceof Error?error.message:'图片无法自动识别。';}
        }else if((['PLAN','COURSEWARE'].includes(entry.role) || entry.role==='OTHER' && /^(pptx|docx|pdf)$/.test(source.extension)) && textBytes<2_000_000){
          try{entry.text=(await extractArchiveText(file,signal)).slice(0,Math.min(40_000,2_000_000-textBytes));textBytes+=entry.text.length;if(entry.role==='OTHER' && /主讲[：:]|授课人|课程讲义|讲师[：:]/.test(entry.text))entry.role='COURSEWARE';}catch(error){if(signal.aborted)throw error;entry.reason='正文暂不能读取，已按目录和文件名分类；仍可归档原件。';}
        }
      }catch(error){if(signal.aborted)throw error;entry.decision='review';entry.reason=error instanceof Error?error.message:'文件读取失败。';}
      await archiveTick();
    }
    collectClues(plan);recommendArchivePhotos(plan,options.photoCount ?? 5);progress('整理完成',sources.items.length,sources.items.length);return plan;
  }catch(error){await sources?.dispose();throw error;}
}
export async function loadArchiveUpload(entry:SmartArchiveEntry,signal:AbortSignal){
  abortArchive(signal);if(entry.preparedFile)return entry.preparedFile;let file=await entry.source.open(signal);
  if(entry.role==='PHOTO'&&!entry.resizeOnServer)file=await compressArchivePhoto(file,signal);
  const name=safeArchiveFilename(file.name);return name===file.name?file:new File([file],name,{type:file.type,lastModified:0});
}
export async function prepareArchivePhotos(plan:SmartArchivePlan,signal:AbortSignal,progress?:(current:number,total:number)=>void){
  const photos=plan.entries.filter(entry=>entry.decision==='keep'&&entry.role==='PHOTO'&&!entry.resizeOnServer);let retained=0;
  for(let index=0;index<photos.length;index++){
    const entry=photos[index]!;abortArchive(signal);progress?.(index+1,photos.length);
    try{const file=await loadArchiveUpload(entry,signal);entry.preparedSize=file.size;if(retained+file.size<=64*1024**2){entry.preparedFile=file;retained+=file.size;}}
    catch(error){if(signal.aborted)throw error;entry.decision='review';entry.reason=error instanceof Error?error.message:'照片压缩失败。';}
    await archiveTick();
  }
}
export async function archiveImportId(entry:SmartArchiveEntry){
  const data=new TextEncoder().encode(`${entry.projectId}\n${entry.activityId}\n${entry.source.path}\n${entry.sourceHash}`),digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
  digest[6]=(digest[6]!&15)|80;digest[8]=(digest[8]!&63)|128;const hex=Array.from(digest.slice(0,16),value=>value.toString(16).padStart(2,'0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
