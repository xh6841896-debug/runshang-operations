package com.runshang.ops;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.project.files.PrivateObjectStore;
import jakarta.servlet.http.Cookie;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/** 仅覆盖这轮新增的聚合、草稿、课件引用和复制隔离；独立容器不读取本机业务数据。 */
@SpringBootTest(properties={"app.security.mfa.enforcement-enabled=true","app.bootstrap-admin.enabled=false","spring.data.redis.timeout=15s","spring.data.redis.connect-timeout=15s"})
@AutoConfigureMockMvc
@org.springframework.test.annotation.DirtiesContext(classMode=org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@Testcontainers
class WorkflowOptimizationIntegrationTest {
    @Container static final PostgreSQLContainer<?> POSTGRES=new PostgreSQLContainer<>(DockerImageName.parse(System.getProperty("runshang.test.postgres-image","runshang/postgres:17.11-hardened-20261002")).asCompatibleSubstituteFor("postgres"))
        .withInitScript("sql/project_runtime_defaults.sql").withStartupTimeout(java.time.Duration.ofMinutes(3));
    @Container static final GenericContainer<?> REDIS=new GenericContainer<>(DockerImageName.parse(System.getProperty("runshang.test.redis-image","runshang/redis:8.10.2-hardened-20261003"))).withExposedPorts(6379);
    @DynamicPropertySource static void properties(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url",POSTGRES::getJdbcUrl); r.add("spring.datasource.username",POSTGRES::getUsername); r.add("spring.datasource.password",POSTGRES::getPassword);
        r.add("spring.flyway.user",POSTGRES::getUsername); r.add("spring.flyway.password",POSTGRES::getPassword);
        r.add("spring.data.redis.host",REDIS::getHost); r.add("spring.data.redis.port",()->REDIS.getMappedPort(6379)); r.add("spring.data.redis.password",()->"");
        r.add("app.security.mfa.encryption-key",()->Base64.getEncoder().encodeToString(new byte[32]));
    }
    @Autowired MockMvc mvc; @Autowired JdbcTemplate jdbc; @Autowired ObjectMapper mapper;
    @Autowired PasswordEncoder passwords; @Autowired StringRedisTemplate redis;
    @org.springframework.test.context.bean.override.mockito.MockitoBean PrivateObjectStore objects;
    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean com.runshang.ops.project.files.FileSafety safety;
    UUID department; User owner;
    @BeforeEach void setup() throws Exception { department=department(); owner=user("SYSTEM_ADMIN",department); }

    @Test void centersHonorScopeModulesAndBoundedPagination() throws Exception {
        UUID[] ids=projectActivity();
        jdbc.update("INSERT INTO project_work(project_id,kind,name,owner_id) VALUES (?,'TASK','本次待办',?)",ids[0],owner.id());
        jdbc.update("INSERT INTO project_material(project_id,name,required,activity_id) VALUES (?,'课件要求',true,?)",ids[0],ids[1]);
        User outside=user("PROJECT_MEMBER",department());
        getAs("/api/v1/workflow/activities?projectId="+ids[0],outside).andExpect(status().isOk()).andExpect(jsonPath("$.data.total").value(0));
        getAs("/api/v1/workflow/activities?projectId="+ids[0]+"&pageSize=1",owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(1));
        getAs("/api/v1/workflow/tasks?projectId="+ids[0]+"&mine=true",owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.total").value(1));
        getAs("/api/v1/workflow/materials?projectId="+ids[0],owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].canUpload").value(true));
        getAs("/api/v1/workflow/tasks?pageSize=1000",owner).andExpect(status().isBadRequest());
        jdbc.update("UPDATE project_record SET enabled_modules='[]'::jsonb WHERE id=?",ids[0]);
        getAs("/api/v1/workflow/activities?projectId="+ids[0],owner).andExpect(jsonPath("$.data.total").value(0));
        getAs("/api/v1/workflow/materials?projectId="+ids[0],owner).andExpect(jsonPath("$.data.total").value(0));
        getAs("/api/v1/workflow/tasks?projectId="+ids[0],owner).andExpect(jsonPath("$.data.total").value(1));
    }

    @Test void draftsAreAccountIsolatedAndRejectStaleOrUnauthorizedRecovery() throws Exception {
        String url="/api/v1/form-drafts/project-create";
        User another=user("SYSTEM_ADMIN",department);
        write(put(url),Map.of("content",Map.of("name","尚未提交的项目"),"revision",0),owner).andExpect(status().isOk());
        getAs(url,another).andExpect(jsonPath("$.data.content").isEmpty());
        write(put(url),Map.of("content",Map.of("name","过期窗口"),"revision",0),owner).andExpect(status().isConflict());
        write(delete(url+"?revision=0"),Map.of(),owner).andExpect(status().isConflict());
        getAs(url,owner).andExpect(jsonPath("$.data.content.name").value("尚未提交的项目"));
        write(delete(url+"?revision=1"),Map.of(),owner).andExpect(status().isOk());
        UUID[] ids=projectActivity(); String activityDraft="/api/v1/form-drafts/activity-edit:"+ids[0]+":"+ids[1];
        write(put(activityDraft),Map.of("content",Map.of("name","活动草稿"),"revision",0),owner).andExpect(status().isOk());
        User outside=user("PROJECT_MEMBER",department());
        getAs(activityDraft,outside).andExpect(status().isNotFound());
        getAs("/api/v1/form-drafts/arbitrary-data",owner).andExpect(status().isBadRequest());
        jdbc.update("UPDATE project_record SET enabled_modules='[]'::jsonb WHERE id=?",ids[0]);
        getAs(activityDraft,owner).andExpect(status().isForbidden());
    }

    @Test void coursewareKeepsExactVersionAndDoesNotGrantSourceProjectAccess() throws Exception {
        UUID[] ids=projectActivity(); UUID lecturer=lecturer(); UUID agenda=agenda(ids,lecturer);
        String root="/api/v1/projects/"+ids[0]+"/activities/"+ids[1]+"/agenda/"+agenda+"/courseware";
        UUID first=resourceFile(lecturer,"第一版.pdf");
        write(post(root),Map.of("resourceFileId",first,"revision",0),owner).andExpect(status().isOk());
        UUID second=resourceFile(lecturer,"第二版.pdf");
        getAs(root,owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.versions[0].sourceResourceFileId").value(first.toString()));
        write(post(root),Map.of("resourceFileId",second,"revision",0),owner).andExpect(status().isConflict());
        getAs("/api/v1/resources/"+lecturer+"/courseware/usages?resourceFileId="+first,owner)
            .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].agendaId").value(agenda.toString())).andExpect(jsonPath("$.data[0].confirmedAt").isEmpty());
        var history=data(getAs("/api/v1/resources/"+lecturer+"/history",owner));
        assertThat(history.get(0).path("activityId").asText()).isEqualTo(ids[1].toString());
        User outside=user("PROJECT_MEMBER",department());
        getAs(root,outside).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM material_file_version f JOIN project_material m ON m.id=f.material_id WHERE m.agenda_id=?",Long.class,agenda)).isEqualTo(1);
    }

    @Test void copyCarriesDraftAndRequirementsButNotPeopleFilesOrPublishedVersion() throws Exception {
        UUID[] ids=projectActivity(); UUID lecturer=lecturer(); agenda(ids,lecturer);
        jdbc.update("INSERT INTO activity_roster(project_id,activity_id,name) VALUES (?,?,'来源参会人')",ids[0],ids[1]);
        jdbc.update("INSERT INTO project_material(project_id,activity_id,name,required,description) VALUES (?,?,'签到记录',true,'每场均需收集')",ids[0],ids[1]);
        jdbc.update("INSERT INTO activity_registration_page(activity_id,project_id,draft,published_version,updated_by) VALUES (?,?,'{\"title\":\"活动报名\"}',1,?)",ids[1],ids[0],owner.id());
        var input=new HashMap<String,Object>(Map.of("name","复制后的活动","kind","TRAINING","startsAt","2035-06-08T08:00:00+08:00","endsAt","2035-06-08T17:00:00+08:00","region","测试地区","capacity",50,"revision",0));
        UUID target=UUID.fromString(data(write(post("/api/v1/projects/"+ids[0]+"/activities/"+ids[1]+"/copy"),input,owner)).asText());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM activity_roster WHERE activity_id=?",Long.class,target)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_material WHERE activity_id=? AND required",Long.class,target)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT published_version FROM activity_registration_page WHERE activity_id=?",Integer.class,target)).isZero();
        assertThat(jdbc.queryForObject("SELECT draft->>'title' FROM activity_registration_page WHERE activity_id=?",String.class,target)).isEqualTo("活动报名");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM material_file_version f JOIN project_material m ON m.id=f.material_id WHERE m.activity_id=?",Long.class,target)).isZero();
        UUID noLecturer=UUID.fromString(data(write(post("/api/v1/projects/"+ids[0]+"/activities/"+ids[1]+"/copy?keepLecturers=false"),input,owner)).asText());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM activity_agenda WHERE activity_id=? AND lecturer_id IS NOT NULL",Long.class,noLecturer)).isZero();
    }

    @Test void agendaUploadUsesExistingScannerBoundaryAndSameProjectMaterial() throws Exception {
        UUID[] ids=projectActivity(); UUID agenda=agenda(ids,lecturer());
        var clean=new com.runshang.ops.project.files.FileSafety.CleanFile("本场课件.pdf","application/pdf",new byte[]{1,2,3});
        // 只替换扫描结果和私有存储，确认新入口仍必须经过既有安全准备流程。
        org.mockito.Mockito.doReturn(clean).when(safety).prepare(org.mockito.ArgumentMatchers.any());
        String root="/api/v1/projects/"+ids[0]+"/activities/"+ids[1]+"/agenda/"+agenda+"/courseware";
        mvc.perform(multipart(root+"/upload").file(new org.springframework.mock.web.MockMultipartFile("file","本场课件.pdf","application/pdf",new byte[]{1,2,3}))
            .param("revision","0").cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.token())).andExpect(status().isOk());
        var current=data(getAs(root,owner));
        assertThat(current.path("versions").get(0).path("filename").asText()).isEqualTo("本场课件.pdf");
        assertThat(current.path("versions").get(0).path("sourceResourceFileId").isNull()).isTrue();
        org.mockito.Mockito.verify(objects).put(org.mockito.ArgumentMatchers.startsWith("materials/"+ids[0]+"/"),org.mockito.ArgumentMatchers.eq(clean.bytes()),org.mockito.ArgumentMatchers.eq("application/pdf"));
    }

    /** 已结束项目的历史材料只追加，稳定编号及内容去重；不能跨项目关联活动或越过成员范围。 */
    @Test void historicalImportPreservesClosedStateAndIsIdempotent() throws Exception {
        UUID[] ids=projectActivity();UUID[] other=projectActivity();UUID category=jdbc.queryForObject("SELECT id FROM material_category WHERE status='ACTIVE' LIMIT 1",UUID.class);
        jdbc.update("UPDATE project_record SET status='CLOSED' WHERE id=?",ids[0]);
        var clean=new com.runshang.ops.project.files.FileSafety.CleanFile("历史.pdf","application/pdf",new byte[]{1,2,3,4});
        org.mockito.Mockito.doReturn(clean).when(safety).prepare(org.mockito.ArgumentMatchers.any());
        UUID importId=UUID.randomUUID();String root="/api/v1/projects/"+ids[0]+"/historical-materials";
        for(int i=0;i<2;i++)mvc.perform(multipart(root).file(new org.springframework.mock.web.MockMultipartFile("file","历史.pdf","application/pdf",clean.bytes()))
            .param("name","历史归档").param("categoryId",category.toString()).param("materialDate","2020-01-01").param("activityId",ids[1].toString())
            .param("originalPath","2020/企业/历史.pdf").param("importId",importId.toString()).cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.duplicate").value(i==1));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_material WHERE project_id=? AND archive_import_id=? AND supplementary AND status='COMPLETED' AND original_path='2020/企业/历史.pdf' AND final_version_id IS NOT NULL",Long.class,ids[0],importId)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT status FROM project_record WHERE id=?",String.class,ids[0])).isEqualTo("CLOSED");
        var check=Map.of("importId",importId,"sha256",java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(clean.bytes())),"activityId",ids[1]);
        write(post(root+"/check"),List.of(check),owner).andExpect(jsonPath("$.data[0].duplicate").value(true));
        User outside=user("PROJECT_MEMBER",department());write(post(root+"/check"),List.of(check),outside).andExpect(status().isNotFound());
        mvc.perform(multipart(root).file(new org.springframework.mock.web.MockMultipartFile("file","历史.pdf","application/pdf",clean.bytes()))
            .param("name","越界归档").param("categoryId",category.toString()).param("materialDate","2020-01-01").param("activityId",other[1].toString()).param("originalPath","bad.pdf").param("importId",UUID.randomUUID().toString())
            .cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.token())).andExpect(status().isBadRequest());
    }
    @Test void versionSummaryCountsOnlyVisibleActivitiesAndKeepsTeachingUnconfirmed() throws Exception {
        UUID[] ids=projectActivity();UUID lecturer=lecturer(),agenda=agenda(ids,lecturer),source=resourceFile(lecturer,"同名课件.pdf");
        write(post("/api/v1/projects/"+ids[0]+"/activities/"+ids[1]+"/agenda/"+agenda+"/courseware"),Map.of("resourceFileId",source,"revision",0),owner).andExpect(status().isOk());
        getAs("/api/v1/resources/"+lecturer+"/courseware/summary",owner).andExpect(jsonPath("$.data[0].sourceId").value(source.toString())).andExpect(jsonPath("$.data[0].usageCount").value(1));
        assertThat(jdbc.queryForObject("SELECT confirmed_at FROM activity_agenda WHERE id=?",Object.class,agenda)).isNull();
        User outside=user("PROJECT_MEMBER",department());getAs("/api/v1/resources/"+lecturer+"/courseware/summary",outside).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
    }
    /** 扫描期间撤销员工会话后，连重复结果也不能返回；私有对象只在第一次合法提交时写入。 */
    @Test void historicalDuplicateDoesNotBypassRevocationAfterScan() throws Exception {
        UUID[] ids=projectActivity();UUID category=jdbc.queryForObject("SELECT id FROM material_category WHERE status='ACTIVE' LIMIT 1",UUID.class),importId=UUID.randomUUID();
        var clean=new com.runshang.ops.project.files.FileSafety.CleanFile("历史.pdf","application/pdf",new byte[]{5,6,7});
        org.mockito.Mockito.doReturn(clean).when(safety).prepare(org.mockito.ArgumentMatchers.any());
        String root="/api/v1/projects/"+ids[0]+"/historical-materials";
        var first=multipart(root).file(new org.springframework.mock.web.MockMultipartFile("file","历史.pdf","application/pdf",clean.bytes())).param("name","归档").param("categoryId",category.toString()).param("materialDate","2020-01-01").param("originalPath","历史.pdf").param("importId",importId.toString());
        mvc.perform(first.cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.token())).andExpect(status().isOk());
        org.mockito.Mockito.doAnswer(call->{jdbc.update("UPDATE iam_employee SET security_version=security_version+1 WHERE id=?",owner.id());return clean;}).when(safety).prepare(org.mockito.ArgumentMatchers.any());
        var retry=multipart(root).file(new org.springframework.mock.web.MockMultipartFile("file","历史.pdf","application/pdf",clean.bytes())).param("name","归档").param("categoryId",category.toString()).param("materialDate","2020-01-01").param("originalPath","历史.pdf").param("importId",importId.toString());
        mvc.perform(retry.cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.token())).andExpect(status().isUnauthorized());
        org.mockito.Mockito.verify(objects,org.mockito.Mockito.times(1)).put(org.mockito.ArgumentMatchers.startsWith("materials/"+ids[0]+"/"),org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.anyString());
    }
    // 夹具只在隔离库内创建明确范围的员工和项目，使用正式员工登录与CSRF流程。
    /** 历史课件分享只增加引用；文件中心去重后仍保留显式项目视图，且不写入任何授课确认。 */
    @Test void historicalSharingUsesOneObjectAndKeepsAuthorizedSource() throws Exception {
        UUID[] ids=projectActivity();UUID lecturer=lecturer();UUID[] file=historicalFile(ids[0]);
        String root="/api/v1/projects/"+ids[0]+"/historical-materials/"+file[0]+"/shared-resource";
        write(post(root),Map.of("resourceId",lecturer,"confirmed",false),owner).andExpect(status().isBadRequest());
        UUID shared=UUID.fromString(data(write(post(root),Map.of("resourceId",lecturer,"confirmed",true),owner)).path("fileId").asText());
        write(post(root),Map.of("resourceId",lecturer,"confirmed",true),owner).andExpect(jsonPath("$.data.fileId").value(shared.toString())).andExpect(jsonPath("$.data.duplicate").value(true));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM resource_file_version WHERE source_material_version_id=?",Long.class,file[1])).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT object_key FROM resource_file_version WHERE id=?",String.class,shared)).isEqualTo("test/historical/"+file[1]);
        String filename="归档课件-"+file[1]+".pdf";
        getAs("/api/v1/files?search="+filename,owner).andExpect(jsonPath("$.data.total").value(1)).andExpect(jsonPath("$.data.items[0].source").value("RESOURCE"));
        getAs("/api/v1/files?source=PROJECT&search="+filename,owner).andExpect(jsonPath("$.data.total").value(1)).andExpect(jsonPath("$.data.items[0].historical").value(true));
        String projectName="历史归属-"+file[1];jdbc.update("UPDATE project_record SET name=? WHERE id=?",projectName,ids[0]);
        getAs("/api/v1/files?search="+projectName,owner).andExpect(jsonPath("$.data.total").value(1)).andExpect(jsonPath("$.data.items[0].source").value("PROJECT"));
        User outside=user("PROJECT_MEMBER",department());write(post(root),Map.of("resourceId",lecturer,"confirmed",true),outside).andExpect(status().is4xxClientError());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM activity_agenda WHERE project_id=?",Long.class,ids[0])).isZero();
        org.mockito.Mockito.verify(objects,org.mockito.Mockito.never()).put(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.anyString());
    }
    /** 原件读取的前后均复核权限；慢存储期间撤权必须拒绝响应，不能把已读取的字节继续返回。 */
    @Test void privateContentRechecksRevocationAndNeverExposesStorageKeys() throws Exception {
        UUID[] ids=projectActivity(),file=historicalFile(ids[0]);String key="test/historical/"+file[1];byte[] bytes={1,2,3};
        String root="/api/v1/projects/"+ids[0]+"/materials/"+file[0]+"/files/"+file[1]+"/content";
        org.mockito.Mockito.when(objects.read(key,50L*1024*1024)).thenReturn(bytes);
        write(post(root),Map.of(),user("PROJECT_MEMBER",department())).andExpect(status().isNotFound());
        org.mockito.Mockito.verify(objects,org.mockito.Mockito.never()).read(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.anyLong());
        write(post(root),Map.of(),owner).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store")).andExpect(header().string("X-Content-Type-Options","nosniff")).andExpect(content().bytes(bytes));
        org.mockito.Mockito.when(objects.read(key,50L*1024*1024)).thenAnswer(call->{jdbc.update("UPDATE iam_employee SET security_version=security_version+1 WHERE id=?",owner.id());return bytes;});
        write(post(root),Map.of(),owner).andExpect(status().isUnauthorized());
    }
    /** 只有明确身份才新增；同名冲突不覆盖，重复确认不会再次建档。 */
    @Test void historicalResourceResolutionIsIdempotentAndFlagsAmbiguousNames() throws Exception {
        UUID[] ids=projectActivity();String name="历史讲师-"+UUID.randomUUID(),root="/api/v1/projects/"+ids[0]+"/historical-materials/resources";
        var candidate=Map.of("key","teacher-1","kind","LECTURER","name",name,"organization","示例甲公司","address","","region","");
        UUID id=UUID.fromString(data(write(post(root),Map.of("confirmed",true,"candidates",List.of(candidate)),owner)).get(0).path("id").asText());
        write(post(root),Map.of("confirmed",true,"candidates",List.of(candidate)),owner).andExpect(jsonPath("$.data[0].id").value(id.toString())).andExpect(jsonPath("$.data[0].created").value(false));
        var conflict=new HashMap<>(candidate);conflict.put("organization","示例乙公司");
        write(post(root),Map.of("confirmed",true,"candidates",List.of(conflict)),owner).andExpect(jsonPath("$.data[0].ambiguous").value(true)).andExpect(jsonPath("$.data[0].id").doesNotExist());
        assertThat(jdbc.queryForObject("SELECT profile->>'organization' FROM business_resource WHERE id=?",String.class,id)).isEqualTo("示例甲公司");
        write(post(root),Map.of("confirmed",false,"candidates",List.of(candidate)),owner).andExpect(status().isBadRequest());
    }
    /** 在完整授权集合上汇总和分页，项目、活动、分类逐层定位，不泄露其他部门材料。 */
    @Test void materialAndFileDirectoriesGroupBeforePaginationAndKeepScope() throws Exception {
        UUID[] ids=projectActivity(),first=historicalFile(ids[0]),second=historicalFile(ids[0]),third=historicalFile(ids[0]);
        UUID category=jdbc.queryForObject("SELECT id FROM material_category WHERE status='ACTIVE' LIMIT 1",UUID.class);
        String name="目录验证-"+ids[0];jdbc.update("UPDATE project_record SET name=? WHERE id=?",name,ids[0]);
        for(UUID material:List.of(first[0],second[0]))jdbc.update("UPDATE project_material SET activity_id=?,category_id=? WHERE id=?",ids[1],category,material);
        String folder="PROJECT/"+ids[0],leaf=folder+"/"+ids[1]+"/"+category;
        getAs("/api/v1/files/browse?source=PROJECT&search="+name+"&pageSize=1",owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.total").value(1)).andExpect(jsonPath("$.data.items[0].count").value(3));
        getAs("/api/v1/files/browse?folder="+folder+"&pageSize=1",owner).andExpect(jsonPath("$.data.total").value(2)).andExpect(jsonPath("$.data.items.length()").value(1));
        getAs("/api/v1/files/browse?folder="+leaf+"&pageSize=1",owner).andExpect(jsonPath("$.data.folders").value(false)).andExpect(jsonPath("$.data.total").value(2)).andExpect(jsonPath("$.data.items.length()").value(1)).andExpect(jsonPath("$.data.items[0].object_key").doesNotExist());
        getAs("/api/v1/workflow/materials?folder=&search="+name,owner).andExpect(jsonPath("$.data.folders").value(true)).andExpect(jsonPath("$.data.items[0].count").value(3));
        getAs("/api/v1/workflow/materials?folder="+folder+"&pageSize=1",owner).andExpect(jsonPath("$.data.total").value(2));
        getAs("/api/v1/workflow/materials?folder="+leaf+"&pageSize=1",owner).andExpect(jsonPath("$.data.total").value(2)).andExpect(jsonPath("$.data.folders").value(false));
        User outside=user("PROJECT_MEMBER",department());
        getAs("/api/v1/files/browse?folder="+leaf,outside).andExpect(jsonPath("$.data.total").value(0)).andExpect(jsonPath("$.data.breadcrumbs.length()").value(1));
        getAs("/api/v1/workflow/materials?folder="+folder,outside).andExpect(status().isNotFound());
        getAs("/api/v1/files/browse?folder=PROJECT/../escape",owner).andExpect(status().isBadRequest());
    }
    /** 中心入口移除不替代服务端授权，当前项目普通成员不能绕过页面创建活动、任务或材料清单。 */
    @Test void ordinaryMemberCannotCreateThroughProjectBusinessApis() throws Exception {
        UUID project=projectActivity()[0];User member=user("PROJECT_MEMBER",department);
        jdbc.update("INSERT INTO project_membership(project_id,employee_id,responsibility) VALUES (?,?,'MEMBER')",project,member.id());
        getAs("/api/v1/projects/"+project,member).andExpect(jsonPath("$.data.canManage").value(false));
        write(post("/api/v1/projects/"+project+"/activities"),Map.of("name","越权活动","startsAt","2035-06-01T01:00:00Z","endsAt","2035-06-01T02:00:00Z","region","福州","revision",0),member).andExpect(status().isForbidden());
        write(post("/api/v1/projects/"+project+"/work"),Map.of("name","越权任务","kind","TASK","description","","executionType","","collaborators",List.of(),"priority","NORMAL","location","","participants","","revision",0),member).andExpect(status().isForbidden());
        write(post("/api/v1/projects/"+project+"/materials"),Map.of("name","越权材料","description","","required",false,"directoryName","项目材料","revision",0),member).andExpect(status().isForbidden());
    }
    /** 已回收项目也按当前角色范围授权；管理员恢复不能被普通项目查询的未删除条件误判为只读。 */
    @Test void recycledProjectRestorationUsesCurrentManagementScope() throws Exception {
        UUID project=projectActivity()[0];User administrator=user("SYSTEM_ADMIN",department()),outsider=user("PROJECT_MANAGER",department()),reader=user("PROJECT_MEMBER",department);
        jdbc.update("INSERT INTO project_membership(project_id,employee_id,responsibility) VALUES (?,?,'MEMBER')",project,reader.id());
        jdbc.update("UPDATE project_record SET status='CANCELLED' WHERE id=?",project);
        String path="/api/v1/recycle-bin/PROJECT/"+project;
        write(post(path+"/trash"),Map.of("revision",0),owner).andExpect(status().isOk());
        getAs("/api/v1/recycle-bin?kind=PROJECT",administrator).andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].id").value(project.toString()));
        write(post(path+"/restore"),Map.of("revision",1),reader).andExpect(status().isForbidden());
        write(post(path+"/restore"),Map.of("revision",1),outsider).andExpect(status().isNotFound());
        write(post(path+"/restore"),Map.of("revision",0),administrator).andExpect(status().isConflict());
        write(post(path+"/restore"),Map.of("revision",1),administrator).andExpect(status().isOk());
        assertThat(jdbc.queryForMap("SELECT deleted_at,status,revision FROM project_record WHERE id=?",project)).containsEntry("deleted_at",null).containsEntry("status","CANCELLED").containsEntry("revision",2L);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE project_id=? AND action='PROJECT_RESTORE'",Long.class,project)).isEqualTo(1);
    }
    /** 回收及恢复核对管理权限与修订号，普通下载失效，原件和历史业务字段不被删除。 */
    @Test void fileDeletionIsRecoverableVersionedAndRequiresManagement() throws Exception {
        UUID[] ids=projectActivity(),file=historicalFile(ids[0]);String root="/api/v1/files/PROJECT/"+file[1];
        write(post(root+"/trash"),Map.of("revision",0),user("PROJECT_MEMBER",department())).andExpect(status().is4xxClientError());
        write(post(root+"/trash"),Map.of("revision",0),owner).andExpect(status().isOk());
        getAs("/api/v1/files/browse?folder=PROJECT/"+ids[0]+"/project/uncategorized",owner).andExpect(jsonPath("$.data.total").value(0));
        getAs("/api/v1/files/browse?recycled=true&source=PROJECT&search=归档课件-"+file[1],owner).andExpect(jsonPath("$.data.total").value(1)).andExpect(jsonPath("$.data.items[0].recycleRevision").value(1));
        write(post("/api/v1/projects/"+ids[0]+"/materials/"+file[0]+"/files/"+file[1]+"/download"),Map.of(),owner).andExpect(status().isNotFound());
        write(post(root+"/restore"),Map.of("revision",0),owner).andExpect(status().isConflict());
        write(post(root+"/restore"),Map.of("revision",1),owner).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT deleted_at IS NULL FROM material_file_version WHERE id=?",Boolean.class,file[1])).isTrue();
        assertThat(jdbc.queryForObject("SELECT final_version_id FROM project_material WHERE id=?",UUID.class,file[0])).isEqualTo(file[1]);
        assertThatThrownBy(()->jdbc.update("UPDATE material_file_version SET filename='改写.pdf' WHERE id=?",file[1])).isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThatThrownBy(()->jdbc.update("DELETE FROM material_file_version WHERE id=?",file[1])).isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE resource_id=? AND action IN ('FILE_TRASH','FILE_RESTORE')",Long.class,file[1].toString())).isEqualTo(2);
        UUID lecturer=lecturer(),resource=resourceFile(lecturer,"回收课件.pdf");
        write(post("/api/v1/files/RESOURCE/"+resource+"/trash"),Map.of("revision",0),owner).andExpect(status().isOk());
        getAs("/api/v1/resources/"+lecturer+"/files",owner).andExpect(jsonPath("$.data.length()").value(0));
        org.mockito.Mockito.verify(objects,org.mockito.Mockito.never()).read(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.anyLong());
    }
    /** 下载整目录和勾选文件使用同一授权，ZIP 有真实目录与原字节，读取期间撤权则丢弃结果。 */
    @Test void fileBatchDownloadKeepsDirectoriesAndRechecksRevocation() throws Exception {
        UUID[] ids=projectActivity(),file=historicalFile(ids[0]);byte[] bytes={1,2,3};String key="test/historical/"+file[1];
        var selection=Map.of("folder","PROJECT/"+ids[0],"ids",List.of(file[1]),"source","PROJECT");
        org.mockito.Mockito.when(objects.read(key,50L*1024*1024)).thenReturn(bytes);
        write(post("/api/v1/files/archive"),selection,user("PROJECT_MEMBER",department())).andExpect(status().is4xxClientError());
        var zip=write(post("/api/v1/files/archive"),selection,owner).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store")).andReturn().getResponse().getContentAsByteArray();
        try(var input=new java.util.zip.ZipInputStream(new java.io.ByteArrayInputStream(zip),java.nio.charset.StandardCharsets.UTF_8)){
            var entry=input.getNextEntry();assertThat(entry.getName()).contains("项目级材料/未分类/").endsWith(".pdf");assertThat(input.readAllBytes()).isEqualTo(bytes);assertThat(input.getNextEntry()).isNull();
        }
        org.mockito.Mockito.when(objects.read(key,50L*1024*1024)).thenAnswer(call->{jdbc.update("UPDATE iam_employee SET security_version=security_version+1 WHERE id=?",owner.id());return bytes;});
        write(post("/api/v1/files/archive"),selection,owner).andExpect(status().isUnauthorized());
    }
    /** 本夹具只建立隔离数据库引用，存储仍由替身控制，不读取用户历史材料。 */
    /** 只验证本轮归档页建档：同名重试复用，活动已结束，项目不被自动推进审批。 */
    @Test void historicalTargetCreatesAndReusesProjectAndActivityWithoutExecution() throws Exception {
        UUID[] seed=projectActivity();UUID type=jdbc.queryForObject("SELECT type_id FROM project_record WHERE id=?",UUID.class,seed[0]);
        jdbc.update("UPDATE project_type SET default_modules='[\"activities\"]'::jsonb WHERE id=?",type);
        String name="历史归档-"+UUID.randomUUID();var input=Map.of("typeId",type,"projectName",name,"activityName","福州场","date","2025-02-21");
        var first=data(write(post("/api/v1/historical-materials/target"),input,owner));
        var again=data(write(post("/api/v1/historical-materials/target"),input,owner));
        assertThat(again.path("projectId")).isEqualTo(first.path("projectId"));assertThat(again.path("activityId")).isEqualTo(first.path("activityId"));
        UUID project=UUID.fromString(first.path("projectId").asText()),activity=UUID.fromString(first.path("activityId").asText());
        assertThat(jdbc.queryForObject("SELECT status FROM project_record WHERE id=?",String.class,project)).isEqualTo("DRAFT");
        assertThat(jdbc.queryForObject("SELECT status FROM project_activity WHERE id=?",String.class,activity)).isEqualTo("COMPLETED");
        assertThat(jdbc.queryForObject("SELECT (starts_at AT TIME ZONE 'Asia/Shanghai')::date::text FROM project_activity WHERE id=?",String.class,activity)).isEqualTo("2025-02-21");
        write(post("/api/v1/historical-materials/target"),Map.of("projectId",seed[0],"activityId",activity,"date","2025-02-21"),owner).andExpect(status().isBadRequest());
    }
    /** 删除权限独立于项目管理；批量操作全有或全无，清空后不可恢复且不销毁共享原件。 */
    @Test void fileBatchDeletionAndPurgeRespectIndependentPermissionsAndSharedObjects() throws Exception {
        UUID[] ids=projectActivity(),first=historicalFile(ids[0]),second=historicalFile(ids[0]);
        UUID role=UUID.randomUUID();String code="FILE_ONLY_"+role;
        jdbc.update("INSERT INTO iam_role(id,code,name,status,read_scope,write_scope) VALUES (?,?,?,'ACTIVE','PARTICIPATING','RESPONSIBLE')",role,code,"隔离文件维护");
        jdbc.update("INSERT INTO iam_role_permission(role_id,permission_id) SELECT ?,id FROM iam_permission WHERE code IN ('project:read','project:file:trash','project:file:restore')",role);
        var editor=user(code,department);jdbc.update("INSERT INTO project_membership(project_id,employee_id,responsibility) VALUES (?,?,'MANAGER')",ids[0],editor.id());
        UUID lecturer=lecturer();write(post("/api/v1/projects/"+ids[0]+"/historical-materials/"+first[0]+"/shared-resource"),Map.of("resourceId",lecturer,"confirmed",true),owner).andExpect(status().isOk());
        var selected=List.of(Map.of("id",first[1],"revision",0),Map.of("id",second[1],"revision",0));
        var stale=Map.of("action","TRASH","folder","","source","PROJECT","search","","items",List.of(Map.of("id",first[1],"revision",0),Map.of("id",second[1],"revision",99)),"confirmed",true);
        write(post("/api/v1/files/batch"),stale,editor).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM material_file_version WHERE id IN (?,?) AND deleted_at IS NULL",Long.class,first[1],second[1])).isEqualTo(2);
        var trash=Map.of("action","TRASH","folder","","source","PROJECT","search","","items",selected,"confirmed",true);
        write(post("/api/v1/files/batch"),trash,editor).andExpect(status().isOk()).andExpect(jsonPath("$.data.changed").value(2));
        var purge=Map.of("action","PURGE","folder","PROJECT/"+ids[0],"source","PROJECT","search","","items",List.of(),"confirmed",true);
        write(post("/api/v1/files/batch"),purge,editor).andExpect(status().isOk()).andExpect(jsonPath("$.data.changed").value(0));
        write(post("/api/v1/files/batch"),purge,owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.changed").value(2)).andExpect(jsonPath("$.data.retainedShared").value(1));
        org.mockito.Mockito.verify(objects).remove("test/historical/"+second[1]);
        org.mockito.Mockito.verify(objects,org.mockito.Mockito.never()).remove("test/historical/"+first[1]);
        getAs("/api/v1/files/browse?recycled=true&source=PROJECT&folder=PROJECT/"+ids[0],owner).andExpect(jsonPath("$.data.total").value(0));
        write(post("/api/v1/files/PROJECT/"+first[1]+"/restore"),Map.of("revision",2),owner).andExpect(status().isConflict());
        assertThatThrownBy(()->jdbc.update("UPDATE material_file_version SET purged_at=NULL,deleted_at=NULL,deleted_by=NULL,recycle_revision=recycle_revision+1 WHERE id=?",first[1])).isInstanceOf(org.springframework.dao.DataAccessException.class);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM resource_file_version WHERE source_material_version_id=? AND deleted_at IS NULL",Long.class,first[1])).isEqualTo(1);
    }
    /** 批量排序保留授课确认，冲突与越权不能留下部分写入。 */
    @Test void agendaBatchKeepsConfirmationsAndRejectsStaleOrForeignRows() throws Exception {
        UUID[] ids=projectActivity();UUID teacher=lecturer(),one=agenda(ids,teacher);
        String base="/api/v1/projects/"+ids[0]+"/activities/"+ids[1]+"/agenda";
        write(post(base+"/"+one+"/confirm"),Map.of("revision",0),owner).andExpect(status().isOk());
        var original=agendaValue("课程",1,"09:00","10:00",teacher);
        var batch=Map.of("activityRevision",0,"items",List.of(Map.of("id",one,"value",original),Map.of("value",agendaValue("互动",0,"10:00","11:00",null))));
        var created=data(write(put(base),batch,owner));UUID two=UUID.fromString(created.get(1).asText());
        var reordered=Map.of("activityRevision",0,"items",List.of(Map.of("id",two,"value",agendaValue("互动",0,"10:00","11:00",null)),Map.of("id",one,"value",original)));
        write(put(base),reordered,owner).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT confirmed_at IS NOT NULL AND sort_order=2 FROM activity_agenda WHERE id=?",Boolean.class,one)).isTrue();
        write(put(base),reordered,owner).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT sort_order FROM activity_agenda WHERE id=?",Integer.class,two)).isEqualTo(1);
        var accepted=new HashMap<>(agendaValue("互动",1,"09:30","10:30",teacher));accepted.put("conflictAcknowledged",true);
        write(put(base+"/"+two),accepted,owner).andExpect(status().isOk());
        var acceptedOrder=Map.of("activityRevision",0,"items",List.of(Map.of("id",one,"value",agendaValue("课程",2,"09:00","10:00",teacher)),Map.of("id",two,"value",agendaValue("互动",2,"09:30","10:30",teacher))));
        write(put(base),acceptedOrder,owner).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT confirmed_at IS NOT NULL FROM activity_agenda WHERE id=?",Boolean.class,one)).isTrue();
        UUID[] foreign=projectActivity();UUID other=agenda(foreign,lecturer());
        write(put(base),Map.of("activityRevision",0,"items",List.of(Map.of("id",other,"value",original))),owner).andExpect(status().isConflict());
        User reader=user("PROJECT_MEMBER",department);write(put(base),reordered,reader).andExpect(status().isNotFound());
        jdbc.update("UPDATE project_activity SET status='COMPLETED',revision=revision+1 WHERE id=?",ids[1]);
        write(put(base),reordered,owner).andExpect(status().isBadRequest());
    }
    /** 最终表单取代旧时段做本场冲突检查；后行不合法时连同前行及材料关联整体回滚。 */
    @Test void agendaBatchValidatesFinalScheduleAndRollsBackInvalidRows() throws Exception {
        UUID[] ids=projectActivity();String base="/api/v1/projects/"+ids[0]+"/activities/"+ids[1]+"/agenda";UUID teacher=lecturer();
        var invalid=Map.of("activityRevision",0,"items",List.of(Map.of("value",agendaValue("有效",0,"09:00","10:00",teacher)),Map.of("value",agendaValue("超时",0,"16:00","18:00",null))));
        write(put(base),invalid,owner).andExpect(status().isBadRequest()).andExpect(jsonPath("$.data['items.1']").exists());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM activity_agenda WHERE activity_id=?",Long.class,ids[1])).isZero();
        var values=Map.of("activityRevision",0,"items",List.of(Map.of("value",agendaValue("甲",0,"09:00","10:00",teacher)),Map.of("value",agendaValue("乙",0,"10:00","11:00",teacher))));
        var created=data(write(put(base),values,owner));
        var shifted=Map.of("activityRevision",0,"items",List.of(Map.of("id",created.get(0).asText(),"value",agendaValue("甲",0,"10:00","11:00",teacher)),Map.of("id",created.get(1).asText(),"value",agendaValue("乙",0,"11:00","12:00",teacher))));
        write(put(base),shifted,owner).andExpect(status().isOk());
    }
    Map<String,Object> agendaValue(String name,int revision,String start,String end,UUID lecturer) {
        Map<String,Object> result=new HashMap<>(Map.of("name",name,"kind","COURSE","sortOrder",0,"startsAt","2035-06-01T"+start+":00+08:00","endsAt","2035-06-01T"+end+":00+08:00","description","课程说明","revision",revision));result.put("lecturerId",lecturer);return result;
    }
    /** 搜索与筛选仍按共享资源权限返回；主照片拒绝其他讲师文件，删除后不再成为封面。 */
    @Test void resourceFiltersAndMainPhotosPreserveAccessAndFileOwnership() throws Exception {
        UUID teacher=lecturer(),other=lecturer();
        jdbc.update("UPDATE business_resource SET region='福州',profile=profile||'{\"organization\":\"海关学院\",\"expertise\":\"退税实务\",\"contact\":\"王助理\",\"phone\":\"13800138000\"}'::jsonb WHERE id=?",teacher);
        getAs("/api/v1/resources?kind=LECTURER&search=退税实务&region=福州&category=个人&status=ACTIVE",owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.total").value(1));
        UUID photo=photoFile(teacher,"讲师照片"),certificate=photoFile(teacher,"资质证书"),foreign=photoFile(other,"讲师照片");
        write(put("/api/v1/resources/"+teacher+"/photo"),Map.of("fileId",foreign,"revision",0),owner).andExpect(status().isBadRequest());
        write(put("/api/v1/resources/"+teacher+"/photo"),Map.of("fileId",photo,"revision",0),owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.coverId").value(photo.toString()));
        write(put("/api/v1/resources/"+teacher+"/photo"),Map.of("fileId",certificate,"revision",0),owner).andExpect(status().isConflict());
        write(post("/api/v1/files/RESOURCE/"+photo+"/trash"),Map.of("revision",0),owner).andExpect(status().isOk());
        var list=data(getAs("/api/v1/resources?kind=LECTURER&search=海关学院",owner));assertThat(list.path("items").get(0).path("coverId").isNull()).isTrue();
        UUID role=UUID.randomUUID();String code="RESOURCE_READ_"+role;
        jdbc.update("INSERT INTO iam_role(id,code,name,status) VALUES (?,?,?,'ACTIVE')",role,code,"隔离资源只读");
        jdbc.update("INSERT INTO iam_role_permission(role_id,permission_id) SELECT ?,id FROM iam_permission WHERE code='resource:read'",role);
        User reader=user(code,department);write(put("/api/v1/resources/"+teacher+"/photo"),Map.of("fileId",certificate,"revision",1),reader).andExpect(status().isForbidden());
    }
    UUID photoFile(UUID resource,String category) {
        UUID id=UUID.randomUUID();jdbc.update("INSERT INTO resource_file_version(id,resource_id,name,category,object_key,filename,content_type,size_bytes,sha256,description,uploaded_by) VALUES (?,?,?,?,?,'portrait.png','image/png',100,?,'隔离照片夹具',?)",id,resource,"照片",category,"test/"+id,"0".repeat(64),owner.id());return id;
    }
    UUID[] historicalFile(UUID project) {
        UUID material=UUID.randomUUID(),version=UUID.randomUUID();
        jdbc.update("INSERT INTO project_material(id,project_id,name,supplementary,material_date,archive_import_id,original_path) VALUES (?,?,'历史课件',true,'2025-02-21',?,'2025/课件.pdf')",material,project,UUID.randomUUID());
        jdbc.update("INSERT INTO material_file_version(id,project_id,material_id,version,object_key,filename,content_type,size_bytes,sha256,uploaded_by,description) VALUES (?,?,?,1,?,?,'application/pdf',3,?,?,'隔离历史材料夹具')",version,project,material,"test/historical/"+version,"归档课件-"+version+".pdf",version.toString().replace("-","").repeat(2),owner.id());
        jdbc.update("UPDATE project_material SET final_version_id=?,finalized_by=?,finalized_at=now(),status='COMPLETED' WHERE id=?",version,owner.id(),material);
        return new UUID[]{material,version};
    }
    UUID[] projectActivity() {
        UUID type=UUID.randomUUID(),project=UUID.randomUUID(),activity=UUID.randomUUID();
        jdbc.update("INSERT INTO project_type(id,code,name,status) VALUES (?,?,?,'ACTIVE')",type,"WF_"+type,"工作流回归");
        jdbc.update("INSERT INTO project_record(id,type_id,template_snapshot,name,status,department_id,manager_id,created_by) VALUES (?,?,'{\"source\":\"TYPE\",\"definition\":{\"modules\":[\"activities\",\"lecturers\",\"roster\"]}}','工作流项目','ACTIVE',?,?,?)",project,type,department,owner.id(),owner.id());
        jdbc.update("INSERT INTO project_membership(project_id,employee_id,responsibility) VALUES (?,?,'MANAGER')",project,owner.id());
        jdbc.update("INSERT INTO project_activity(id,project_id,name,kind,starts_at,ends_at,region,capacity) VALUES (?,?,'工作流活动','TRAINING','2035-06-01T08:00:00+08:00','2035-06-01T17:00:00+08:00','测试地区',50)",activity,project);
        return new UUID[]{project,activity};
    }
    UUID lecturer() { UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO business_resource(id,kind,name,profile,status) VALUES (?,'LECTURER','测试讲师','{\"resourceType\":\"个人\"}','ACTIVE')",id); return id; }
    UUID agenda(UUID[] ids,UUID lecturer) throws Exception {
        return UUID.fromString(data(write(post("/api/v1/projects/"+ids[0]+"/activities/"+ids[1]+"/agenda"),Map.of("name","课程","kind","COURSE","sortOrder",1,"startsAt","2035-06-01T09:00:00+08:00","endsAt","2035-06-01T10:00:00+08:00","lecturerId",lecturer,"description","课程说明","revision",0),owner)).asText());
    }
    UUID resourceFile(UUID lecturer,String filename) {
        UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO resource_file_version(id,resource_id,name,category,object_key,filename,content_type,size_bytes,sha256,description,uploaded_by) VALUES (?,?,'课件','课件',?,?,'application/pdf',100,?,'回归课件',?)",id,lecturer,"test/"+id,filename,"0".repeat(64),owner.id()); return id;
    }
    UUID department() { UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO iam_department(id,code,name) VALUES (?,?,?)",id,"WF-"+id,"回归部门"); return id; }
    User user(String role,UUID dept) throws Exception {
        UUID id=UUID.randomUUID(); String username="wf-"+id,password="Workflow-test-2026!";
        jdbc.update("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash) VALUES (?,?,?,?,?)",id,dept,username,"回归员工",passwords.encode(password));
        jdbc.update("INSERT INTO iam_employee_role(employee_id,role_id) SELECT ?,id FROM iam_role WHERE code=?",id,role);
        var login=mvc.perform(SlideFixture.login(mvc,new HashMap<>(Map.of("username",username,"password",password)),redis)).andExpect(status().isOk()).andReturn();
        Cookie session=login.getResponse().getCookie("RUNSHANG_SESSION");
        var csrf=mvc.perform(get("/api/v1/auth/csrf").cookie(session)).andExpect(status().isOk()).andReturn();
        return new User(id,session,csrf.getResponse().getCookie("XSRF-TOKEN"),mapper.readTree(csrf.getResponse().getContentAsString()).path("data").path("token").asText());
    }
    ResultActions getAs(String url,User user) throws Exception { return mvc.perform(get(url).cookie(user.session())); }
    ResultActions write(MockHttpServletRequestBuilder request,Object body,User user) throws Exception { return mvc.perform(request.cookie(user.session(),user.csrf()).header("X-XSRF-TOKEN",user.token()).contentType("application/json").content(mapper.writeValueAsString(body))); }
    JsonNode data(ResultActions result) throws Exception { return mapper.readTree(result.andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("data"); }
    record User(UUID id,Cookie session,Cookie csrf,String token) {}
}
