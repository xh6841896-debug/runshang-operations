package com.runshang.ops;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.project.files.FileSafety;
import com.runshang.ops.project.files.PrivateObjectStore;
import java.time.OffsetDateTime;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import jakarta.servlet.http.Cookie;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/** 真实 PostgreSQL 和 Redis 会话验证独立身份边界、单卡领取和任务归属。 */
@SpringBootTest(properties={"app.bootstrap-admin.enabled=false","app.security.mfa.enforcement-enabled=true"})
@AutoConfigureMockMvc
@Testcontainers
class AiImageIntegrationTest {
    private static final String TOKEN = "fixture-ai-worker-token-00000000000000000000";
    private static final String EMPLOYEE = "/api/v1/ai-images/jobs";
    private static final String WORKER = "/api/v1/ai-worker";
    @Container static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(
        DockerImageName.parse(System.getProperty("runshang.test.postgres-image","runshang/postgres:17.11-hardened-20261002"))
            .asCompatibleSubstituteFor("postgres"));
    @Container static final GenericContainer<?> REDIS = new GenericContainer<>(
        DockerImageName.parse(System.getProperty("runshang.test.redis-image","runshang/redis:8.10.2-hardened-20261003")))
            .withExposedPorts(6379);

    @DynamicPropertySource static void properties(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url",POSTGRES::getJdbcUrl);
        r.add("spring.datasource.username",POSTGRES::getUsername);
        r.add("spring.datasource.password",POSTGRES::getPassword);
        r.add("spring.flyway.user",POSTGRES::getUsername);
        r.add("spring.flyway.password",POSTGRES::getPassword);
        r.add("spring.data.redis.host",REDIS::getHost);
        r.add("spring.data.redis.port",()->REDIS.getMappedPort(6379));
        r.add("spring.data.redis.password",()->"");
        r.add("app.security.mfa.encryption-key",()->Base64.getEncoder().encodeToString(new byte[32]));
        r.add("APP_AI_IMAGE_WORKER_TOKEN",()->TOKEN);
        r.add("APP_AI_IMAGE_QWEN_ENABLED",()->true);
    }

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper mapper;
    @Autowired PasswordEncoder passwords;
    @Autowired StringRedisTemplate redis;
    @Autowired com.runshang.ops.ai.AiImageService aiImageService;
    @MockitoBean FileSafety files;
    @MockitoBean PrivateObjectStore store;

    @Test void employeeAndWorkerCredentialsAreSeparatedAndQueueIsSerial() throws Exception {
        when(files.available()).thenReturn(true);
        var owner = signIn();
        var other = signIn();
        mvc.perform(get(EMPLOYEE).header("X-AI-Worker-Token",TOKEN)).andExpect(status().isUnauthorized());
        mvc.perform(post(WORKER+"/claim").cookie(owner.session())).andExpect(status().isForbidden());
        mvc.perform(multipart(EMPLOYEE).param("kind","GENERATE").param("prompt","主视觉").cookie(owner.session()))
            .andExpect(status().isForbidden());
        var created=mvc.perform(multipart(EMPLOYEE).param("kind","GENERATE").param("prompt","主视觉")
                .cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.csrfToken()))
            .andExpect(status().isAccepted()).andReturn();
        String id=mapper.readTree(created.getResponse().getContentAsString()).path("data").asText();
        assertThat(id).matches("[a-f0-9-]{36}");
        mvc.perform(get(EMPLOYEE).cookie(owner.session())).andExpect(jsonPath("$.data[0].id").value(id));
        mvc.perform(get(EMPLOYEE).cookie(other.session())).andExpect(jsonPath("$.data").isEmpty());
        mvc.perform(get(EMPLOYEE+"/"+id+"/image").cookie(other.session())).andExpect(status().isNotFound());
        var claimed=mvc.perform(post(WORKER+"/claim").header("X-AI-Worker-Token",TOKEN))
            .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id)).andReturn();
        String lease=mapper.readTree(claimed.getResponse().getContentAsString()).path("lease").asText();
        mvc.perform(post(WORKER+"/claim").header("X-AI-Worker-Token",TOKEN)).andExpect(status().isNoContent());
        // 只有拥有有效任务租约的工作机能上报，员工端只看本人且不受乱序消息影响。
        String progress = WORKER+"/"+id+"/progress";
        mvc.perform(post(progress).cookie(owner.session()).header("X-AI-Job-Lease",lease).param("percent","50"))
            .andExpect(status().isForbidden());
        mvc.perform(post(progress).header("X-AI-Worker-Token",TOKEN)
                .header("X-AI-Job-Lease",UUID.randomUUID()).param("percent","50")).andExpect(status().isNotFound());
        mvc.perform(post(progress).header("X-AI-Worker-Token",TOKEN)
                .header("X-AI-Job-Lease",lease).param("percent","101")).andExpect(status().isBadRequest());
        mvc.perform(post(progress).header("X-AI-Worker-Token",TOKEN)
                .header("X-AI-Job-Lease",lease).param("width","310").param("height","237")).andExpect(status().isNoContent());
        mvc.perform(get(EMPLOYEE).cookie(owner.session())).andExpect(jsonPath("$.data[0].samplingPercent").doesNotExist())
            .andExpect(jsonPath("$.data[0].canvasWidth").value(310)).andExpect(jsonPath("$.data[0].canvasHeight").value(237));
        mvc.perform(post(progress).header("X-AI-Worker-Token",TOKEN)
                .header("X-AI-Job-Lease",lease).param("percent","50")).andExpect(status().isNoContent());
        mvc.perform(post(progress).header("X-AI-Worker-Token",TOKEN)
                .header("X-AI-Job-Lease",lease).param("percent","25")).andExpect(status().isNoContent());
        mvc.perform(get(EMPLOYEE).cookie(owner.session())).andExpect(jsonPath("$.data[0].samplingPercent").value(50));
        mvc.perform(get(EMPLOYEE).cookie(other.session())).andExpect(jsonPath("$.data").isEmpty());
        mvc.perform(post(WORKER+"/"+id+"/failed").header("X-AI-Worker-Token",TOKEN)
                .header("X-AI-Job-Lease",UUID.randomUUID())).andExpect(status().isNotFound());
        mvc.perform(post(WORKER+"/"+id+"/failed").header("X-AI-Worker-Token",TOKEN)
                .header("X-AI-Job-Lease",lease)).andExpect(status().isNoContent());
        mvc.perform(post(progress).header("X-AI-Worker-Token",TOKEN)
                .header("X-AI-Job-Lease",lease).param("percent","100")).andExpect(status().isNotFound());
        mvc.perform(get(EMPLOYEE).cookie(owner.session())).andExpect(jsonPath("$.data[0].status").value("FAILED"))
            .andExpect(jsonPath("$.data[0].samplingPercent").doesNotExist());
    }

    /** 验证图库查询不受队列窗口限制，并通过真实会话检查业务归档权限。 */
    @Test void galleryFindsOldResultsAndArchiveUsesProjectPermissions() throws Exception {
        when(files.available()).thenReturn(true);
        when(store.preview(anyString(),anyString(),eq("image/png"))).thenReturn("https://files.example.invalid/signed-preview");
        var manager=signIn("PROJECT_MANAGER");
        var other=signIn();
        var old=UUID.randomUUID();
        insertResult(manager.id(),old,"较早的计时卡片",OffsetDateTime.parse("2026-11-22T23:30:00Z"));
        for (int i=0;i<32;i++) insertResult(manager.id(),UUID.randomUUID(),"活动视觉 "+i,
            OffsetDateTime.parse("2026-11-24T08:00:00Z").plusMinutes(i));
        mvc.perform(get(EMPLOYEE).cookie(manager.session())).andExpect(jsonPath("$.data.length()").value(30));
        var gallery="/api/v1/ai-images/gallery";
        mvc.perform(get(gallery).cookie(manager.session())).andExpect(jsonPath("$.data.items.length()").value(9))
            .andExpect(jsonPath("$.data.hasMore").value(true));
        mvc.perform(get(gallery).param("page","4").cookie(manager.session())).andExpect(jsonPath("$.data.items[5].id").value(old.toString()));
        mvc.perform(get(gallery).param("query","计时").param("day","2026-11-23").param("kind","GENERATE").cookie(manager.session()))
            .andExpect(jsonPath("$.data.items[0].id").value(old.toString())).andExpect(jsonPath("$.data.hasMore").value(false));
        mvc.perform(get(gallery).param("query","计时").cookie(other.session())).andExpect(jsonPath("$.data.items").isEmpty());
        var favorite=EMPLOYEE+"/"+old+"/favorite";
        mvc.perform(put(favorite).param("selected","true").cookie(other.session(),other.csrf()).header("X-XSRF-TOKEN",other.csrfToken()))
            .andExpect(status().isNotFound());
        mvc.perform(put(favorite).param("selected","true").cookie(manager.session(),manager.csrf()).header("X-XSRF-TOKEN",manager.csrfToken()))
            .andExpect(status().isOk());
        mvc.perform(get(gallery).param("favorites","true").cookie(manager.session()))
            .andExpect(jsonPath("$.data.items.length()").value(1)).andExpect(jsonPath("$.data.items[0].favorite").value(true));

        UUID type=UUID.randomUUID(),project=UUID.randomUUID();
        db.update("INSERT INTO project_type(id,code,name,status) VALUES (?,?,?,'ACTIVE')",type,"AI_"+type,"成图归档项目类型");
        db.update("""
            INSERT INTO project_record(id,type_id,template_snapshot,name,department_id,manager_id,created_by)
            VALUES (?,?,'{"source":"TYPE","definition":{"modules":[]}}','视觉资料项目',?,?,?)
            """,project,type,manager.department(),manager.id(),manager.id());
        db.update("INSERT INTO project_membership(id,project_id,employee_id,responsibility) VALUES (?,?,?,'MANAGER')",
            UUID.randomUUID(),project,manager.id());
        db.update("INSERT INTO project_membership(id,project_id,employee_id,responsibility) VALUES (?,?,?,'MEMBER')",
            UUID.randomUUID(),project,other.id());
        String request=mapper.writeValueAsString(Map.of("project",project,"name","计时卡定稿"));
        byte[] png=Base64.getDecoder().decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lMsAAAAASUVORK5CYII=");
        when(store.read(eq("resources/ai-images/"+old+"/fixture.png"),anyLong())).thenReturn(png);
        var otherImage=UUID.randomUUID();
        insertResult(other.id(),otherImage,"成员个人图",OffsetDateTime.now());
        mvc.perform(post(EMPLOYEE+"/"+otherImage+"/archive").contentType(MediaType.APPLICATION_JSON).content(request)
            .cookie(other.session(),other.csrf()).header("X-XSRF-TOKEN",other.csrfToken())).andExpect(status().isForbidden());
        var saved=mvc.perform(post(EMPLOYEE+"/"+old+"/archive").contentType(MediaType.APPLICATION_JSON).content(request)
            .cookie(manager.session(),manager.csrf()).header("X-XSRF-TOKEN",manager.csrfToken())).andExpect(status().isOk()).andReturn();
        String item=mapper.readTree(saved.getResponse().getContentAsString()).path("data").asText();
        mvc.perform(post(EMPLOYEE+"/"+old+"/archive").contentType(MediaType.APPLICATION_JSON).content(request)
            .cookie(manager.session(),manager.csrf()).header("X-XSRF-TOKEN",manager.csrfToken())).andExpect(jsonPath("$.data").value(item));
        assertThat(db.queryForObject("SELECT object_key FROM material_file_version WHERE material_id=?",String.class,UUID.fromString(item)))
            .startsWith("materials/"+project+"/");
        assertThat(db.queryForObject("SELECT count(*) FROM project_material WHERE project_id=? AND ai_image_job_id=?",Integer.class,project,old)).isEqualTo(1);

        // 删除后拒绝新访问，已经提交的引用与独立项目副本仍能读取，重复删除只审计一次。
        var split=mvc.perform(multipart(EMPLOYEE).param("kind","SPLIT").param("from",old.toString())
            .cookie(manager.session(),manager.csrf()).header("X-XSRF-TOKEN",manager.csrfToken()))
            .andExpect(status().isAccepted()).andReturn();
        String splitId=mapper.readTree(split.getResponse().getContentAsString()).path("data").asText();
        String deletion=EMPLOYEE+"/"+old;
        mvc.perform(delete(deletion).cookie(manager.session())).andExpect(status().isForbidden());
        mvc.perform(delete(deletion).cookie(other.session(),other.csrf()).header("X-XSRF-TOKEN",other.csrfToken()))
            .andExpect(status().isNotFound());
        mvc.perform(delete(deletion).cookie(manager.session(),manager.csrf()).header("X-XSRF-TOKEN",manager.csrfToken()))
            .andExpect(status().isOk());
        mvc.perform(delete(deletion).cookie(manager.session(),manager.csrf()).header("X-XSRF-TOKEN",manager.csrfToken()))
            .andExpect(status().isOk());
        mvc.perform(get(gallery).param("query","计时").cookie(manager.session())).andExpect(jsonPath("$.data.items").isEmpty());
        mvc.perform(get(deletion+"/image").cookie(manager.session())).andExpect(status().isNotFound());
        mvc.perform(put(deletion+"/favorite").param("selected","true")
            .cookie(manager.session(),manager.csrf()).header("X-XSRF-TOKEN",manager.csrfToken())).andExpect(status().isNotFound());
        mvc.perform(multipart(EMPLOYEE).param("kind","SPLIT").param("from",old.toString())
            .cookie(manager.session(),manager.csrf()).header("X-XSRF-TOKEN",manager.csrfToken()))
            .andExpect(status().isNotFound());
        mvc.perform(post(deletion+"/archive").contentType(MediaType.APPLICATION_JSON).content(request)
            .cookie(manager.session(),manager.csrf()).header("X-XSRF-TOKEN",manager.csrfToken())).andExpect(status().isNotFound());
        assertThat(db.queryForObject("SELECT count(*) FROM material_file_version WHERE material_id=?",Integer.class,UUID.fromString(item))).isEqualTo(1);
        assertThat(db.queryForObject("SELECT count(*) FROM business_audit_log WHERE action='AI_IMAGE_DELETE' AND resource_id=?",
            Integer.class,old.toString())).isEqualTo(1);

        var picked=mvc.perform(post(WORKER+"/claim").header("X-AI-Worker-Token",TOKEN))
            .andExpect(jsonPath("$.id").value(splitId)).andReturn();
        String lease=mapper.readTree(picked.getResponse().getContentAsString()).path("lease").asText();
        // 执行中的引用保护原图，结束后真实回收任务只执行一次对象删除。
        aiImageService.reclaimDeletedImages();
        verify(store,org.mockito.Mockito.never()).remove("resources/ai-images/"+old+"/fixture.png");
        mvc.perform(get(WORKER+"/"+splitId+"/source").header("X-AI-Worker-Token",TOKEN).header("X-AI-Job-Lease",lease))
            .andExpect(status().isOk()).andExpect(content().bytes(png));
        mvc.perform(post(WORKER+"/"+splitId+"/failed").header("X-AI-Worker-Token",TOKEN).header("X-AI-Job-Lease",lease))
            .andExpect(status().isNoContent());
        aiImageService.reclaimDeletedImages();
        aiImageService.reclaimDeletedImages();
        verify(store).remove("resources/ai-images/"+old+"/fixture.png");
    }

    /** 验证旧客户端参数仍可用，默认画幅和扩写、选区参数正确送到工作机。 */
    @Test void editDefaultsToSourceFormatAndWorkerReceivesValidatedOptions() throws Exception {
        when(files.available()).thenReturn(true);
        var owner=signIn();
        var source=UUID.randomUUID();
        insertResult(owner.id(),source,"测试卡片",OffsetDateTime.now());
        mvc.perform(multipart(EMPLOYEE).param("kind","EDIT").param("prompt","修改背景").param("from",source.toString())
            .param("format","CUSTOM").param("width","8192").param("height","8192")
            .cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.csrfToken())).andExpect(status().isBadRequest());
        mvc.perform(multipart(EMPLOYEE).param("kind","EDIT").param("prompt","修改背景").param("from",source.toString())
            .param("cropX","4").param("cropY","9").param("cropWidth","36").param("cropHeight","44").param("expandPrompt","true")
            .cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.csrfToken())).andExpect(status().isAccepted());
        var claimed=mvc.perform(post(WORKER+"/claim").header("X-AI-Worker-Token",TOKEN)).andExpect(status().isOk())
            .andExpect(jsonPath("$.format").value("ORIGINAL")).andExpect(jsonPath("$.options.cropWidth").value(36))
            .andExpect(jsonPath("$.options.expandPrompt").value(true)).andReturn();
        var info=mapper.readTree(claimed.getResponse().getContentAsString());
        byte[] png=Base64.getDecoder().decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lMsAAAAASUVORK5CYII=");
        when(files.prepareAiImage(any())).thenReturn(new FileSafety.CleanFile("image.png","image/png",png));
        when(store.preview(endsWith("-thumb.png"),anyString(),eq("image/png"))).thenReturn("https://files.example.invalid/thumb");
        String id=info.path("id").asText();
        String lease=info.path("lease").asText();
        String complete=WORKER+"/"+id+"/complete";
        var resultFile=new MockMultipartFile("png","image.png","image/png",png);
        mvc.perform(multipart(complete).file(resultFile).header("X-AI-Worker-Token",TOKEN)
            .header("X-AI-Job-Lease",lease)).andExpect(status().isNoContent());
        String savedKey=db.queryForObject("SELECT image_key FROM ai_image_job WHERE id=?",String.class,UUID.fromString(id));
        // 模拟提交成功后响应丢失，补传只确认原结果，拒绝无关租约及错误的工作机令牌。
        mvc.perform(multipart(complete).file(resultFile).header("X-AI-Worker-Token",TOKEN)
            .header("X-AI-Job-Lease",lease)).andExpect(status().isNoContent());
        mvc.perform(multipart(complete).file(resultFile).header("X-AI-Worker-Token",TOKEN)
            .header("X-AI-Job-Lease",UUID.randomUUID())).andExpect(status().isNotFound());
        mvc.perform(multipart(complete).file(resultFile).header("X-AI-Worker-Token","wrong-token")
            .header("X-AI-Job-Lease",lease)).andExpect(status().isForbidden());
        mvc.perform(post(WORKER+"/"+id+"/failed").header("X-AI-Worker-Token",TOKEN)
            .header("X-AI-Job-Lease",lease).param("reason","RESULT_TRANSFER_FAILED")).andExpect(status().isNotFound());
        verify(files).prepareAiImage(any());
        assertThat(db.queryForObject("SELECT image_key FROM ai_image_job WHERE id=?",String.class,UUID.fromString(id)))
            .isEqualTo(savedKey);
        assertThat(db.queryForObject("""
            SELECT count(*) FROM business_audit_log WHERE action='AI_IMAGE_COMPLETE' AND resource_id=?
            """,Integer.class,id)).isEqualTo(1);
        mvc.perform(get("/api/v1/ai-images/gallery").param("kind","EDIT").cookie(owner.session()))
            .andExpect(jsonPath("$.data.items[0].id").value(info.path("id").asText()))
            .andExpect(jsonPath("$.data.items[0].thumbnail").value("https://files.example.invalid/thumb"));
    }

    /** 文本方案由同一工作机领取，验证租约、私有读取和文字字段不会进入成图历史。 */
    @Test void promptPlanUsesWorkerLeaseAndStaysPrivate() throws Exception {
        when(files.available()).thenReturn(true);
        var owner=signIn();
        var other=signIn();
        String plans="/api/v1/ai-images/plans";
        String brief="做一张主视觉，主题是企业服务月。";
        String notes="参考定稿的左侧标题和右侧线稿";
        String draft="深蓝背景，左侧留出排版空间。";
        String renderPrompt="A deep blue background with room for text on the left.";
        var accepted=mvc.perform(multipart(plans).param("prompt",brief).param("referenceNotes",notes)
            .cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.csrfToken()))
            .andExpect(status().isAccepted()).andReturn();
        String id=mapper.readTree(accepted.getResponse().getContentAsString()).path("data").asText();
        var claimed=mvc.perform(post(WORKER+"/claim").header("X-AI-Worker-Token",TOKEN))
            .andExpect(jsonPath("$.id").value(id)).andExpect(jsonPath("$.options.planOnly").value(true))
            .andExpect(jsonPath("$.options.referenceNotes").value(notes)).andReturn();
        String lease=mapper.readTree(claimed.getResponse().getContentAsString()).path("lease").asText();
        mvc.perform(get(plans+"/"+id).cookie(other.session())).andExpect(status().isNotFound());
        String result=mapper.writeValueAsString(Map.of("text",draft,"copy","企业服务月","renderPrompt",renderPrompt));
        mvc.perform(post(WORKER+"/"+id+"/plan").header("X-AI-Worker-Token",TOKEN)
            .header("X-AI-Job-Lease",UUID.randomUUID()).contentType(MediaType.APPLICATION_JSON).content(result))
            .andExpect(status().isNotFound());
        mvc.perform(post(WORKER+"/"+id+"/plan").header("X-AI-Worker-Token",TOKEN)
            .header("X-AI-Job-Lease",lease).contentType(MediaType.APPLICATION_JSON).content(result)).andExpect(status().isNoContent());
        // JSON 方案同样允许原租约确认成功，重复提交的内容不能覆盖首个结果。
        mvc.perform(post(WORKER+"/"+id+"/plan").header("X-AI-Worker-Token",TOKEN)
            .header("X-AI-Job-Lease",lease).contentType(MediaType.APPLICATION_JSON)
            .content(mapper.writeValueAsString(Map.of("text","重复的方案","copy","其他文字"))))
            .andExpect(status().isNoContent());
        mvc.perform(get(plans+"/"+id).cookie(owner.session())).andExpect(jsonPath("$.data.status").value("PLANNED"))
            .andExpect(jsonPath("$.data.text").value(draft))
            .andExpect(jsonPath("$.data.copy").value("企业服务月"))
            .andExpect(jsonPath("$.data.renderPrompt").doesNotExist());
        mvc.perform(get(EMPLOYEE).cookie(owner.session())).andExpect(jsonPath("$.data").isEmpty());
        mvc.perform(get("/api/v1/ai-images/gallery").cookie(owner.session())).andExpect(jsonPath("$.data.items").isEmpty());

        // 只有原员工的原样确认可以带走同次改写的成图指令。
        for (var actor:List.of(owner,other)) {
            mvc.perform(multipart(EMPLOYEE).param("kind","GENERATE").param("prompt",brief).param("referenceNotes",notes)
                .param("optimizePrompt","true").param("approvedPlanId",id).param("approvedPlan",draft).param("approvedCopy","企业服务月")
                .param("approvedRenderPrompt","forged employee prompt")
                .cookie(actor.session(),actor.csrf()).header("X-XSRF-TOKEN",actor.csrfToken())).andExpect(status().isAccepted());
            var claim=mvc.perform(post(WORKER+"/claim").header("X-AI-Worker-Token",TOKEN)).andExpect(status().isOk());
            if (actor.equals(owner)) claim.andExpect(jsonPath("$.options.approvedRenderPrompt").value(renderPrompt));
            else claim.andExpect(jsonPath("$.options.approvedRenderPrompt").doesNotExist());
            var claimedJob=mapper.readTree(claim.andReturn().getResponse().getContentAsString());
            mvc.perform(post(WORKER+"/"+claimedJob.path("id").asText()+"/failed").header("X-AI-Worker-Token",TOKEN)
                .header("X-AI-Job-Lease",claimedJob.path("lease").asText()).param("reason","WORKER_TIMEOUT"))
                .andExpect(status().isNoContent());
        }
        mvc.perform(multipart(EMPLOYEE).param("kind","GENERATE").param("prompt",brief).param("referenceNotes",notes)
            .param("optimizePrompt","true").param("approvedPlanId",id)
            .param("approvedPlan","改成中间对齐，保留暖橙灯光。").param("approvedCopy","企业服务主题月")
            .cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.csrfToken())).andExpect(status().isAccepted());
        var next=mvc.perform(post(WORKER+"/claim").header("X-AI-Worker-Token",TOKEN))
            .andExpect(jsonPath("$.options.optimizePrompt").value(true))
            .andExpect(jsonPath("$.options.approvedCopy").value("企业服务主题月"))
            .andExpect(jsonPath("$.options.approvedRenderPrompt").doesNotExist()).andReturn();
        var job=mapper.readTree(next.getResponse().getContentAsString());
        mvc.perform(post(WORKER+"/"+job.path("id").asText()+"/failed").header("X-AI-Worker-Token",TOKEN)
            .header("X-AI-Job-Lease",job.path("lease").asText()).param("reason","RESULT_TRANSFER_FAILED"))
            .andExpect(status().isNoContent());
        mvc.perform(get(EMPLOYEE).cookie(owner.session())).andExpect(jsonPath("$.data[0].failure").value("RESULT_TRANSFER_FAILED"));
    }

    /** 模型选择需通过服务端限制，队列和图库应记录本次使用的模型。 */
    @Test void qwenGenerationUsesNativePresetAndKeepsModelProvenance() throws Exception {
        when(files.available()).thenReturn(true);
        var owner=signIn();
        mvc.perform(get("/api/v1/ai-images/status").cookie(owner.session()))
            .andExpect(jsonPath("$.data.models[0]").value("QWEN_IMAGE_2_1"));
        mvc.perform(multipart(EMPLOYEE).param("kind","GENERATE").param("prompt","创意市集")
            .param("model","QWEN_IMAGE_2_1").param("megapixels","16")
            .cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.csrfToken()))
            .andExpect(status().isBadRequest());
        mvc.perform(multipart(EMPLOYEE).param("kind","GENERATE").param("prompt","创意市集")
            .param("model","QWEN_IMAGE_2_1").param("format","ULTRAWIDE")
            .cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.csrfToken()))
            .andExpect(status().isBadRequest());
        var result=mvc.perform(multipart(EMPLOYEE).param("kind","GENERATE").param("prompt","创意市集")
            .param("model","QWEN_IMAGE_2_1").param("format","LANDSCAPE")
            .cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.csrfToken()))
            .andExpect(status().isAccepted()).andReturn();
        String id=mapper.readTree(result.getResponse().getContentAsString()).path("data").asText();
        mvc.perform(get(EMPLOYEE).cookie(owner.session())).andExpect(jsonPath("$.data[0].model").value("QWEN_IMAGE_2_1"));
        var claimed=mvc.perform(post(WORKER+"/claim").header("X-AI-Worker-Token",TOKEN))
            .andExpect(jsonPath("$.id").value(id)).andExpect(jsonPath("$.options.model").value("QWEN_IMAGE_2_1")).andReturn();
        String lease=mapper.readTree(claimed.getResponse().getContentAsString()).path("lease").asText();
        byte[] png=Base64.getDecoder().decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lMsAAAAASUVORK5CYII=");
        when(files.prepareAiImage(any())).thenReturn(new FileSafety.CleanFile("image.png","image/png",png));
        mvc.perform(multipart(WORKER+"/"+id+"/complete").file(new MockMultipartFile("png","image.png","image/png",png))
            .header("X-AI-Worker-Token",TOKEN).header("X-AI-Job-Lease",lease)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/ai-images/gallery").cookie(owner.session()))
            .andExpect(jsonPath("$.data.items[0].model").value("QWEN_IMAGE_2_1"));
    }

    @Test void qwenEditKeepsOriginalRatioAndSendsReferenceToWorker() throws Exception {
        // 用自己图库的图片提交局部编辑，工作机应同时收到模型、原比例与选区。
        when(files.available()).thenReturn(true);
        var owner=signIn();
        var source=UUID.randomUUID();
        insertResult(owner.id(),source,"活动主视觉",OffsetDateTime.now());
        mvc.perform(multipart(EMPLOYEE).param("kind","EDIT").param("prompt","修改光轨")
            .param("from",source.toString()).param("model","QWEN_IMAGE_2_1")
            .param("cropX","4").param("cropY","9").param("cropWidth","36").param("cropHeight","44")
            .cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.csrfToken()))
            .andExpect(status().isAccepted());
        mvc.perform(post(WORKER+"/claim").header("X-AI-Worker-Token",TOKEN))
            .andExpect(status().isOk()).andExpect(jsonPath("$.kind").value("EDIT"))
            .andExpect(jsonPath("$.format").value("ORIGINAL"))
            .andExpect(jsonPath("$.options.model").value("QWEN_IMAGE_2_1"))
            .andExpect(jsonPath("$.options.cropWidth").value(36));
    }

    // 历史数据没有缩略图字段，图库需选择原有私有对象作预览。
    private void insertResult(UUID owner,UUID id,String prompt,OffsetDateTime createdAt) {
        db.update("""
            INSERT INTO ai_image_job(id,created_by,kind,prompt,format,megapixels,status,image_key,created_at)
            VALUES (?,?,'GENERATE',?,'LANDSCAPE',4,'SUCCEEDED',?,?)
            """,id,owner,prompt,"resources/ai-images/"+id+"/fixture.png",createdAt);
    }

    private Employee signIn() throws Exception { return signIn("PROJECT_MEMBER"); }

    /** 在临时数据库建立员工并通过真实登录取得会话和 CSRF。 */
    private Employee signIn(String role) throws Exception {
        UUID department=UUID.randomUUID(), id=UUID.randomUUID();
        String name="ai-fixture-"+id, password="Ai-image-fixture-2026";
        db.update("INSERT INTO iam_department(id,code,name) VALUES (?,?,?)",department,department.toString(),"图片工具测试部门");
        db.update("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash) VALUES (?,?,?,?,?)",
            id,department,name,"图片工具测试员工",passwords.encode(password));
        db.update("INSERT INTO iam_employee_role(employee_id,role_id) SELECT ?,id FROM iam_role WHERE code=?",id,role);
        var login=mvc.perform(SlideFixture.login(mvc,new HashMap<>(Map.of("username",name,"password",password)),redis))
            .andExpect(status().isOk()).andReturn();
        Cookie session=login.getResponse().getCookie("RUNSHANG_SESSION");
        var csrf=mvc.perform(get("/api/v1/auth/csrf").cookie(session)).andExpect(status().isOk()).andReturn();
        return new Employee(session,csrf.getResponse().getCookie("XSRF-TOKEN"),
            mapper.readTree(csrf.getResponse().getContentAsString()).path("data").path("token").asText(),id,department);
    }

    private record Employee(Cookie session, Cookie csrf, String csrfToken,UUID id,UUID department) {}
}
