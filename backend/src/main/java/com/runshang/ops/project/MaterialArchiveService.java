package com.runshang.ops.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.files.PrivateObjectStore;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import java.util.zip.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 结构化验收包仅收录定稿版本，清单明确缺失项；导出同样使用项目范围及同事务审计。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read')")
public class MaterialArchiveService {
    private final TransactionTemplate transactions;
    private final JdbcTemplate jdbc;
    private final ProjectDirectory directory;
    private final ProjectService projects;
    private final PrivateObjectStore store;
    private final ProjectAudit audit;
    private final ObjectMapper mapper;
    public MaterialArchiveService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,PrivateObjectStore store,ProjectAudit audit,ObjectMapper mapper,PlatformTransactionManager transactionManager) {
        this.jdbc=jdbc; this.directory=directory; this.projects=projects; this.store=store; this.audit=audit; this.mapper=mapper; this.transactions=new TransactionTemplate(transactionManager);
    }
    private record Snapshot(List<Map<String,Object>> files, Map<String,Object> manifest, long size) {}
    /** 文件清单在短事务内快照，网络读取在事务外；返回前重验授权并记录审计。 */
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public byte[] export(UUID project) {
        var snapshot=Objects.requireNonNull(transactions.execute(tx -> snapshot(project)));
        var files=snapshot.files(); var manifest=snapshot.manifest(); long size=snapshot.size();
        return build(project,files,manifest,size);
    }
    private Snapshot snapshot(UUID project) {
        directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project);
        var p=projects.require(project);projects.requireAction(project,"project:export",false);projects.requireAction(project,"project:file:read",false);
        var files=jdbc.queryForList("""
            SELECT m.id,m.name,m.directory_name,m.supplementary,f.filename,f.object_key,f.size_bytes,f.sha256
            FROM project_material m JOIN material_file_version f ON f.id=m.final_version_id AND f.material_id=m.id AND f.project_id=m.project_id
            WHERE m.project_id=? AND f.deleted_at IS NULL ORDER BY m.directory_name,m.id
            """,project);
        long size=files.stream().mapToLong(f -> ((Number)f.get("size_bytes")).longValue()).sum();
        if (size>250*1024*1024L || files.size()>2000) throw new ApiException("ARCHIVE_LIMIT","材料包超过 250MB 或 2000 个文件，请按材料项分别下载",HttpStatus.BAD_REQUEST);
        Map<String,Object> manifest=new LinkedHashMap<>();
        manifest.put("generatedAt",Instant.now().toString()); manifest.put("project",p);
        manifest.put("scope","当前项目全部清单及当前定稿版本；未定稿版本不计入验收文件，关闭后补充材料单独归档");
        manifest.put("materials",jdbc.queryForList("SELECT id,name,required,status,directory_name,material_date,original_path,supplement_reason,exemption_reason,final_version_id FROM project_material WHERE project_id=? ORDER BY created_at,id",project));
        manifest.put("indicators",jdbc.queryForList("SELECT name,unit,target,actual,calculation,explanation FROM project_indicator WHERE project_id=? ORDER BY created_at,id",project));
        manifest.put("work",jdbc.queryForList("SELECT id,kind,name,status,progress,result FROM project_work WHERE project_id=? ORDER BY created_at,id",project));
        return new Snapshot(files,manifest,size);
    }
    private byte[] build(UUID project,List<Map<String,Object>> files,Map<String,Object> manifest,long size) {
        try (var bytes=new ByteArrayOutputStream(); var zip=new ZipOutputStream(bytes,StandardCharsets.UTF_8)) {
            // Office、照片等已有压缩，直接封装以缩短等待时间。
            zip.setLevel(Deflater.NO_COMPRESSION);
            zip.putNextEntry(new ZipEntry("材料清单与统计.json")); zip.write(mapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(manifest)); zip.closeEntry();
            // 提供可直接阅读的清单；原始定稿文件保持原样，JSON继续供完整性核对与系统处理。
            zip.putNextEntry(new ZipEntry("材料清单.xlsx"));zip.write(readableManifest(manifest));zip.closeEntry();
            zip.putNextEntry(new ZipEntry("阅读说明.txt"));zip.write(("材料包阅读顺序\r\n\r\n1. 打开“材料清单.xlsx”，查看项目概况、材料状态、指标和执行记录。\r\n2. 按清单中的归档目录查看定稿文件，UUID子目录用于避免重名覆盖。\r\n3. 缺失、未定稿与免交材料仍在清单中列出，文件内容未被重排或修改。\r\n4. “材料清单与统计.json”保留结构化原始清单，供系统核验。\r\n").getBytes(StandardCharsets.UTF_8));zip.closeEntry();
            for (var file:files) {
                byte[] content=store.read((String)file.get("object_key"),((Number)file.get("size_bytes")).longValue());
                if (!MaterialFileService.hash(content).equals(file.get("sha256"))) throw new ApiException("FILE_INTEGRITY_FAILED","材料校验失败，已中止导出，请联系管理员",HttpStatus.CONFLICT);
                String folder="历史材料".equals(file.get("directory_name"))?"历史材料":Boolean.TRUE.equals(file.get("supplementary"))?"关闭后补充材料":(String)file.get("directory_name");
                // UUID 子目录防止重名覆盖；所有路径再次归一化，不能生成 ZIP 路径穿越条目。
                zip.putNextEntry(new ZipEntry(segment(folder)+"/"+file.get("id")+"/"+segment((String)file.get("filename"))));
                zip.write(content); zip.closeEntry();
            }
            zip.finish();
            transactions.executeWithoutResult(tx -> {
            directory.lockForProjectWrite(); jdbc.queryForList("SELECT id FROM project_record WHERE id=? FOR UPDATE",project); projects.require(project);projects.requireAction(project,"project:export",false);projects.requireAction(project,"project:file:read",false);
            audit.record("MATERIAL_ARCHIVE_EXPORT","project",project,project,"导出结构化验收材料包",null,Map.of("files",files.size(),"bytes",size));
            });
            return bytes.toByteArray();
        } catch (java.io.IOException e) { throw new ApiException("ARCHIVE_FAILED","材料包生成失败",HttpStatus.SERVICE_UNAVAILABLE); }
    }
    private String segment(String value) {
        String safe=value.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}\\p{Cf}]","_").replace("..","_");
        return safe.isBlank()?"材料":safe;
    }
    /** 工作簿使用统一字号、冻结表头、交替底色和适应长文本的行高，避免直接交付难读的JSON。 */
    private byte[] readableManifest(Map<String,Object> manifest) throws java.io.IOException {
        try(var workbook=new org.apache.poi.xssf.usermodel.XSSFWorkbook();var bytes=new ByteArrayOutputStream()) {
            var style=new SpreadsheetStyle(workbook,30);
            @SuppressWarnings("unchecked") var project=(Map<String,Object>)manifest.get("project");
            var summary=workbook.createSheet("项目概况");var columns=SpreadsheetStyle.columns("项目","内容");style.header(summary,columns,36);
            var facts=List.of(Map.<String,Object>of("项目","项目名称","内容",Objects.toString(project.get("name"),"")),Map.<String,Object>of("项目","项目编号","内容",Objects.toString(project.get("code"),"")),Map.<String,Object>of("项目","生成时间","内容",manifest.get("generatedAt")),Map.<String,Object>of("项目","收录范围","内容",manifest.get("scope")));
            for(int i=0;i<facts.size();i++)style.row(summary,i+1,columns,facts.get(i));summary.setColumnWidth(1,80*256);style.finish(summary,columns);
            manifestSheet(workbook,style,manifest,"materials","材料清单",new String[]{"name","required","status","directory_name","material_date","original_path","exemption_reason","supplement_reason","final_version_id"},new String[]{"材料名称","必须提交","材料状态","归档目录","材料日期","原始路径","免交说明","补充说明","定稿标识"});
            manifestSheet(workbook,style,manifest,"indicators","指标统计",new String[]{"name","unit","target","actual","calculation","explanation"},new String[]{"指标","单位","目标","实际","计算口径","依据"});
            manifestSheet(workbook,style,manifest,"work","执行记录",new String[]{"name","kind","status","progress","result"},new String[]{"事项名称","类型","状态","进度","执行结果"});
            workbook.write(bytes);return bytes.toByteArray();
        }
    }
    private void manifestSheet(org.apache.poi.ss.usermodel.Workbook workbook,SpreadsheetStyle style,Map<String,Object> manifest,String key,String title,String[] keys,String[] labels) {
        var sheet=workbook.createSheet(title);var columns=SpreadsheetStyle.columns(labels);style.header(sheet,columns,36);
        @SuppressWarnings("unchecked") var rows=(List<Map<String,Object>>)manifest.get(key);
        var states=Map.of("PENDING","待处理","MISSING","未提交","DRAFT","草稿","FINAL","已定稿","EXEMPT","免交","COMPLETED","已完成","IN_PROGRESS","进行中","DONE","已完成");
        for(int n=0;n<rows.size();n++){var values=new LinkedHashMap<String,Object>();for(int c=0;c<keys.length;c++){Object value=rows.get(n).get(keys[c]);if(value instanceof Boolean b)value=b?"是":"否";else if(value instanceof String text)value=states.getOrDefault(text,text);values.put(labels[c],value);}style.row(sheet,n+1,columns,values);}
        style.finish(sheet,columns);
    }
}
