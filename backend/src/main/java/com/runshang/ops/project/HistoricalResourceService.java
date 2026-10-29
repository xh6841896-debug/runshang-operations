package com.runshang.ops.project;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.text.Normalizer;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 历史资源采用目录锁下的查找或新增；不覆盖已有档案，同名身份不明时返回待确认并让材料继续归档。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read') and hasAuthority('resource:read') and hasAuthority('resource:manage')")
public class HistoricalResourceService {
    private final JdbcTemplate jdbc; private final ProjectDirectory directory; private final ProjectService projects; private final ResourceService resources;
    public HistoricalResourceService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,ResourceService resources) {this.jdbc=jdbc;this.directory=directory;this.projects=projects;this.resources=resources;}
    public List<Map<String,Object>> resolve(UUID project,HistoricalResourceController.Input input) {
        if(!input.confirmed())throw new ApiException("ARCHIVE_CONFIRM","请确认本批资源整理结果",HttpStatus.BAD_REQUEST);
        directory.lockForWrite();projects.requireManage(projects.require(project));
        var result=new ArrayList<Map<String,Object>>();var keys=new HashSet<String>();
        for(var candidate:input.candidates()) {
            if(!keys.add(candidate.key()) || !Set.of(ResourceService.Kind.LECTURER,ResourceService.Kind.VENUE).contains(candidate.kind()))
                throw new ApiException("ARCHIVE_CANDIDATE","资源候选键重复或类型无效",HttpStatus.BAD_REQUEST);
            if(candidate.kind()==ResourceService.Kind.VENUE && candidate.address().isBlank())
                throw new ApiException("ARCHIVE_VENUE_ADDRESS","场地候选须提供材料中明确的地址",HttpStatus.BAD_REQUEST);
            var existing=jdbc.queryForList("SELECT id,profile->>'organization' AS organization,profile->>'address' AS address FROM business_resource WHERE deleted_at IS NULL AND status='ACTIVE' AND kind=? AND lower(regexp_replace(name,'[[:space:]]','','g'))=lower(?)",candidate.kind().name(),compact(candidate.name()));
            var matches=existing.stream().filter(row->candidate.kind()==ResourceService.Kind.LECTURER
                ?candidate.organization().isBlank() || compact(candidate.organization()).equals(compact(Objects.toString(row.get("organization"),"")))
                :compact(candidate.address()).equals(compact(Objects.toString(row.get("address"),"")))).toList();
            if(matches.size()==1) {result.add(Map.of("key",candidate.key(),"id",matches.getFirst().get("id"),"created",false,"ambiguous",false));continue;}
            if(!existing.isEmpty()) {result.add(Map.of("key",candidate.key(),"created",false,"ambiguous",true));continue;}
            var profile=new ResourceService.Profile("","",candidate.address().trim(),"","","",candidate.organization().trim(),candidate.kind()==ResourceService.Kind.LECTURER?"个人":"会议场地",0,"","","历史归档资料识别，按本批确认信息建档");
            UUID id=resources.save(null,new ResourceService.Input(candidate.kind(),candidate.name().trim(),candidate.region().trim(),"",profile,"ACTIVE",0L,false,"历史材料智能归档确认新增资源"));
            result.add(Map.of("key",candidate.key(),"id",id,"created",true,"ambiguous",false));
        }
        return result;
    }
    private static String compact(String value) { return Normalizer.normalize(value,Normalizer.Form.NFKC).replaceAll("\\s+","").toLowerCase(Locale.ROOT); }
}
