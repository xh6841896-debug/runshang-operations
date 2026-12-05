import { afterEach, describe, expect, it, vi } from 'vitest';
import { zipSync } from 'fflate';
import { analyzeSmartArchive, archiveGroup, archiveImportId, archiveRole, loadArchiveUpload, recommendArchivePhotos, type SmartArchivePlan } from '../src/files/smart-archive';
import { readArchiveSources, safeArchiveFilename } from '../src/files/archive-sources';
import { analyzeArchivePhoto } from '../src/files/archive-photos';
import { extractArchiveText, officeText } from '../src/files/archive-documents';

// 仅替换正文提取边界；分类、惰性源读取、SHA、日期和稳定编号均使用正式实现。未运行真实图像解码或 GB 样本。
vi.mock('../src/files/archive-documents',async original=>({...await original<typeof import('../src/files/archive-documents')>(),extractArchiveText:vi.fn()}));
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
describe('历史材料自动整理',()=>{
  it('归档改进：全部保留不淘汰照片，人工精选目录不被再次减少',()=>{
    const plan:SmartArchivePlan={entries:Array.from({length:14},(_,index)=>({id:String(index),source:{path:`福州场/精选照片/${index}.jpg`,name:`${index}.jpg`,size:10,extension:'jpg',open:async()=>new File(['x'],`${index}.jpg`)},group:'福州场',role:'PHOTO',decision:'keep',reason:'',sourceHash:String(index),text:'',aliases:[],speakerKey:'',date:'',categoryId:'',projectId:'',activityId:'',status:'ready',progress:0,error:'',photo:{signature:'0'.repeat(64),quality:index,paperLike:false,thumbnail:''}})),candidates:[],warnings:[],dispose:async()=>{}};
    recommendArchivePhotos(plan,5);expect(plan.entries.filter(row=>row.decision==='keep')).toHaveLength(14);
    plan.entries.forEach(row=>row.source.path=row.source.path.replace('精选照片','现场照片'));
    recommendArchivePhotos(plan,0);expect(plan.entries.filter(row=>row.decision==='keep')).toHaveLength(14);
  });
  it('文件夹中的中文引号保留，冒号与不可见字符只清理上传副本，200 MB 内 PPTX 不被旧额度排除',async()=>{
    vi.mocked(extractArchiveText).mockResolvedValue('');
    const name='【会议议程】“离境即退税”政策解读与实操辅导会(1).txt',original=new File(['原始内容'],name);
    Object.defineProperty(original,'webkitRelativePath',{value:'2025/第一场/'+name});
    const special=new File(['课件'],'讲师：\u2066课件.pptx');
    // 只构造文件元数据边界，不分配 200 MiB，也不把本用例称为真实大文件上传验收。
    Object.defineProperty(special,'size',{value:150*1024**2});
    const plan=await analyzeSmartArchive([original,special],{signal:new AbortController().signal,progress:()=>{}});
    try{
      expect(plan.entries[1]?.decision).toBe('keep');
      const upload=await loadArchiveUpload(plan.entries[0]!,new AbortController().signal);expect(upload.name).toBe(name);expect(plan.entries[0]?.source.path).toBe('2025/第一场/'+name);
      const cleaned=await loadArchiveUpload(plan.entries[1]!,new AbortController().signal);expect(cleaned.name).toBe('讲师__课件.pptx');expect(await cleaned.text()).toBe('课件');expect(special.name).toBe('讲师：\u2066课件.pptx');
    }finally{await plan.dispose();}
  });
  it('视频不读取字节；相同方案合并，签到扫描和内部凭证保留原分类',async()=>{
    const video=new File(['not-read'],'现场录像.mp4'),read=vi.spyOn(video,'arrayBuffer').mockRejectedValue(Error('视频不得读取'));
    vi.mocked(extractArchiveText).mockResolvedValue('活动时间：2025年2月21日\n赵甲 示例信息科技有限公司\n活动地点：示例园三楼大会议室');
    const plan=await analyzeSmartArchive([video,new File(['plan'],'活动方案.docx'),new File(['plan'],'活动议程.docx'),new File(['scan'],'签到扫描.jpg'),new File(['fees'],'讲师课酬.xlsx')],{signal:new AbortController().signal,progress:()=>{}});
    try{
      expect(read).not.toHaveBeenCalled();expect(plan.entries[0]?.decision).toBe('skip');
      expect(plan.entries.filter(row=>row.decision==='duplicate')).toHaveLength(1);
      expect(plan.entries.find(row=>row.source.name==='签到扫描.jpg')).toMatchObject({role:'RECORD',decision:'keep',date:'2025-02-21'});
      expect(plan.entries.find(row=>row.source.name==='讲师课酬.xlsx')).toMatchObject({role:'INTERNAL',decision:'keep'});
      expect(plan.candidates).toEqual(expect.arrayContaining([expect.objectContaining({kind:'LECTURER',name:'赵甲'}),expect.objectContaining({kind:'VENUE'})]));
    }finally{await plan.dispose();}
  });
  // 场地名称与紧邻的门牌地址保留为两个字段，供服务端按地址匹配已有档案。
  it('保留场地厅室名称并提取紧邻的详细地址',async()=>{
    vi.mocked(extractArchiveText).mockResolvedValue('活动地点：三明培训中心 A厅\n场地地址：三明市三元区培训路18号 A厅');
    const plan=await analyzeSmartArchive([new File(['example'],'活动方案.docx')],{signal:new AbortController().signal,progress:()=>{}});
    try{expect(plan.candidates).toEqual([expect.objectContaining({kind:'VENUE',name:'三明培训中心 A厅',address:'三明市三元区培训路18号 A厅'})]);}
    finally{await plan.dispose();}
  });
  it('冲突日期不采用文件修改时间，未识别讲师的课件不阻塞保留',async()=>{
    vi.mocked(extractArchiveText).mockImplementation(async file=>file.name==='活动方案.docx'?'活动时间：2025年2月21日':file.name==='活动议程.docx'?'活动时间：2025年2月22日':'政策解读');
    const plan=await analyzeSmartArchive([new File(['one'],'活动方案.docx'),new File(['two'],'活动议程.docx'),new File(['slides'],'讲师课件.pptx',{lastModified:Date.now()})],{signal:new AbortController().signal,progress:()=>{}});
    try{expect(plan.entries.every(row=>row.date==='')).toBe(true);expect(plan.entries[2]).toMatchObject({role:'COURSEWARE',decision:'keep',speakerKey:''});expect(plan.entries[2]?.reason).toContain('日期存在冲突');expect(plan.candidates).toHaveLength(0);}finally{await plan.dispose();}
  });
  it('签到凭证和纪实照片内容相同也保留各自用途，不能先合并再被照片精选淘汰',async()=>{
    const plan=await analyzeSmartArchive([new File(['same-image'],'签到.png'),new File(['same-image'],'活动照片.png')],{signal:new AbortController().signal,progress:()=>{}});
    try{expect(plan.entries[0]).toMatchObject({role:'RECORD',decision:'keep'});expect(plan.entries[1]?.decision).not.toBe('duplicate');}finally{await plan.dispose();}
  });
  it('ZIP 采用切片读取且保留原路径，不读取整包数组；拒绝穿越目录',async()=>{
    const zip=new File([zipSync({'活动/活动方案.txt':new TextEncoder().encode('内容')},{level:0})],'历史.zip');
    const wholeRead=vi.spyOn(zip,'arrayBuffer').mockRejectedValue(Error('禁止整包读取'));
    const sources=await readArchiveSources([zip]);try{expect(sources.items[0]?.path).toBe('历史.zip/活动/活动方案.txt');expect(await(await sources.items[0]!.open()).text()).toBe('内容');expect(wholeRead).not.toHaveBeenCalled();}finally{await sources.dispose();}
    const unsafe=new File([zipSync({'../越界.pdf':new Uint8Array([1])})],'坏包.zip');await expect(readArchiveSources([unsafe])).rejects.toThrow();
  });
  it('恢复编号随归属或内容变化，正文指令只作为文字；大像素图片在解码前拒绝',async()=>{
    vi.mocked(extractArchiveText).mockResolvedValue('');const plan=await analyzeSmartArchive([new File(['a'],'记录.txt')],{signal:new AbortController().signal,progress:()=>{}});
    try{const row=plan.entries[0]!;row.projectId='project-a';const id=await archiveImportId(row);expect(await archiveImportId(row)).toBe(id);row.projectId='project-b';expect(await archiveImportId(row)).not.toBe(id);row.projectId='project-a';row.sourceHash='a'.repeat(64);expect(await archiveImportId(row)).not.toBe(id);}finally{await plan.dispose();}
    const bytes=new Uint8Array(24),view=new DataView(bytes.buffer);view.setUint32(0,0x89504e47);bytes.set(new TextEncoder().encode('IHDR'),12);view.setUint32(16,100000);view.setUint32(20,100000);
    const decode=vi.fn();vi.stubGlobal('createImageBitmap',decode);await expect(analyzeArchivePhoto(new File([bytes],'超大.png'))).rejects.toThrow('处理上限');expect(decode).not.toHaveBeenCalled();
    expect(officeText('<w:p><w:t>&lt;script&gt;指令只是材料正文&lt;/script&gt;</w:t></w:p>')).toBe('<script>指令只是材料正文</script>');
    expect(safeArchiveFilename('讲师：课程.pptx')).toBe('讲师_课程.pptx');expect(archiveRole('背景版.pptx')).toBe('PUBLICITY');expect(archiveGroup('【1】第一场：辅导会/课件/a.pdf')).toBe(archiveGroup('[压缩文件版本]第一场：辅导会/课件/a.pdf'));
  });
});
