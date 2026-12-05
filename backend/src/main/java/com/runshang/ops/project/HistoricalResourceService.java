package com.runshang.ops.project;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.identity.management.ProjectDirectory;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 历史资源在目录锁内复用主档；证据不足或未确认新建时，将候选留给有权管理共享资源的人员。 */
@Service
@Transactional
@PreAuthorize("hasAuthority('project:read') and hasAuthority('resource:read') and hasAuthority('resource:manage')")
public class HistoricalResourceService {
    private static final Pattern STREET_NUMBER=Pattern.compile("(?:路|街|大道|巷|弄)\\d+(?:[-之]\\d+)?号");
    private static final Pattern LOCALITY=Pattern.compile("(?:市|区|县).+(?:路|街|大道|巷|弄)");
    private static final Pattern ROOM=Pattern.compile("(?:[a-z0-9一二三四五六七八九十]+)?(?:会议室|报告厅|教室)|[a-z0-9一二三四五六七八九十]+厅");
    private final JdbcTemplate jdbc; private final ProjectDirectory directory; private final ProjectService projects; private final ResourceService resources;
    public HistoricalResourceService(JdbcTemplate jdbc,ProjectDirectory directory,ProjectService projects,ResourceService resources) {this.jdbc=jdbc;this.directory=directory;this.projects=projects;this.resources=resources;}
    public List<Map<String,Object>> resolve(UUID project,HistoricalResourceController.Input input) {
        if(!input.confirmed())throw new ApiException("ARCHIVE_CONFIRM","请确认本批资源整理结果",HttpStatus.BAD_REQUEST);
        directory.lockForWrite();projects.requireManage(projects.require(project));
        var result=new ArrayList<Map<String,Object>>();var keys=new HashSet<String>();
        for(var candidate:input.candidates()) {
            if(!keys.add(candidate.key()) || !Set.of(ResourceService.Kind.LECTURER,ResourceService.Kind.VENUE).contains(candidate.kind()))
                throw new ApiException("ARCHIVE_CANDIDATE","资源候选键重复或类型无效",HttpStatus.BAD_REQUEST);
            boolean venue=candidate.kind()==ResourceService.Kind.VENUE;
            String name=compact(candidate.name()),address=compact(candidate.address());
            String region=compact(candidate.region()),organization=compact(candidate.organization());
            // 场地名称可随材料变化。保留门牌和厅室信息，只有明确地址才参与跨名称匹配。
            if(venue && (!STREET_NUMBER.matcher(address).find() || region.isBlank() && !LOCALITY.matcher(address).find())){
                result.add(pending(candidate,"ADDRESS_REQUIRED"));continue;
            }
            if(!venue && organization.isBlank()){
                result.add(pending(candidate,"ORGANIZATION_REQUIRED"));continue;
            }
            var existing=jdbc.queryForList("""
                SELECT id,name,region,status,profile->>'organization' AS organization,profile->>'address' AS address
                FROM business_resource WHERE deleted_at IS NULL AND status<>'MERGED' AND kind=?
                AND (lower(regexp_replace(normalize(name,NFKC),'[[:space:]]','','g'))=?
                    OR (? AND lower(regexp_replace(normalize(profile->>'address',NFKC),'[[:space:]]','','g'))=?))
                """,candidate.kind().name(),name,venue,address);
            var matches=existing.stream().filter(row->venue
                ?address.equals(compact(Objects.toString(row.get("address"),"")))
                    && (region.isBlank() || compact(Objects.toString(row.get("region"),"")).isBlank() || region.equals(compact(Objects.toString(row.get("region"),""))))
                    && compatibleVenueName(name,compact(Objects.toString(row.get("name"),"")),address)
                :organization.equals(compact(Objects.toString(row.get("organization"),"")))).toList();
            if(matches.size()==1 && "ACTIVE".equals(matches.getFirst().get("status"))) {
                result.add(Map.of("key",candidate.key(),"id",matches.getFirst().get("id"),"created",false,"ambiguous",false));continue;
            }
            if(!existing.isEmpty() || !input.allowCreate()) {
                result.add(pending(candidate,existing.isEmpty()?"NO_MATCH":"RESOURCE_CONFLICT"));continue;
            }
            var profile=new ResourceService.Profile("","",candidate.address().trim(),"","","",candidate.organization().trim(),candidate.kind()==ResourceService.Kind.LECTURER?"个人":"会议场地",0,"","","历史归档资料识别，按本批确认信息建档");
            UUID id=resources.save(null,new ResourceService.Input(candidate.kind(),candidate.name().trim(),candidate.region().trim(),"",profile,"ACTIVE",0L,false,"历史材料智能归档确认新增资源"));
            result.add(Map.of("key",candidate.key(),"id",id,"created",true,"ambiguous",false));
        }
        return result;
    }
    private static Map<String,Object> pending(HistoricalResourceController.Candidate candidate,String reason) {
        return Map.of("key",candidate.key(),"created",false,"ambiguous",true,"reason",reason);
    }
    /** 同一门牌可能有多个厅室。名称有厅室线索时，跨名称复用需要地址也带着相符的厅室。 */
    private static boolean compatibleVenueName(String name,String existing,String address) {
        if(name.equals(existing))return true;
        var incoming=ROOM.matcher(name);var recorded=ROOM.matcher(existing);var location=ROOM.matcher(address);
        String left=incoming.find()?incoming.group():"",right=recorded.find()?recorded.group():"";
        if(left.isBlank()&&right.isBlank())return true;
        if(!location.find())return false;
        return (left.isBlank()||left.equals(location.group())) && (right.isBlank()||right.equals(location.group()));
    }
    private static String compact(String value) { return Normalizer.normalize(value,Normalizer.Form.NFKC).replaceAll("(?U)\\s+","").toLowerCase(Locale.ROOT); }
}
