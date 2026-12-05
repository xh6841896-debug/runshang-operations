package com.runshang.ops;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.project.files.PrivateObjectStore;
import com.runshang.ops.race.RaceState;
import jakarta.servlet.http.Cookie;
import java.util.*;
import java.util.concurrent.*;
import java.util.stream.IntStream;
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

/** 真实数据库、Redis 会话及完整授权链验证独立场次、多人计分和私有背景边界。 */
// 容器冷启动与迁移并行时给 Redis 建连留出时间，生产连接策略不受此测试配置影响。
@SpringBootTest(properties={"app.security.mfa.enforcement-enabled=true","app.bootstrap-admin.enabled=false","spring.data.redis.timeout=15s","spring.data.redis.connect-timeout=15s"})
@AutoConfigureMockMvc
@org.springframework.test.annotation.DirtiesContext(classMode=org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@Testcontainers(disabledWithoutDocker=true)
class RaceIntegrationTest {
    // 默认使用发布加固镜像；显式覆盖仅用于本机功能回归，不能作为生产镜像安全验收。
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
    @Autowired org.springframework.core.env.Environment environment;
    @org.springframework.test.context.bean.override.mockito.MockitoBean PrivateObjectStore objects;
    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean com.runshang.ops.project.files.FileSafety safety;
    UUID department; User owner;
    @BeforeEach void setup() throws Exception { department=department(); owner=user("PROJECT_MEMBER",department); }

    /** 调整每页条数只改变窗口大小，不扩大部门/点名授权范围；越界参数不能变成无界查询。 */
    @Test void listPageSizesRemainBoundedAndScoped() throws Exception {
        for(int index=0;index<3;index++)create();
        User outsider=user("PROJECT_MEMBER",department());
        write(post("/api/v1/races"),input(null),outsider).andExpect(status().isOk());
        JsonNode first=data(getAs("/api/v1/races?pageSize=1&page=0",owner));
        JsonNode second=data(getAs("/api/v1/races?pageSize=1&page=1",owner));
        assertThat(first.path("items").size()).isEqualTo(1);
        assertThat(first.path("total").asInt()).isEqualTo(3);
        assertThat(first.path("pageSize").asInt()).isEqualTo(1);
        assertThat(first.path("items").get(0).path("id").asText()).isNotEqualTo(second.path("items").get(0).path("id").asText());
        getAs("/api/v1/races?pageSize=100",owner).andExpect(jsonPath("$.data.items.length()").value(3)).andExpect(header().string("Cache-Control","no-store"));
        getAs("/api/v1/races?pageSize=100",outsider).andExpect(jsonPath("$.data.items.length()").value(1));
        for(int size:List.of(-1,0,101))getAs("/api/v1/races?pageSize="+size,owner).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/races?pageSize=100")).andExpect(status().isUnauthorized());
    }

    /** 独立布局保留成绩，同一会话两块屏同时可见；旧版本与只读员工不能覆盖配置。 */
    @Test void independentLayoutsKeepScoresAndSeparatePlaybackSlots() throws Exception {
        UUID race=create();String url="/api/v1/races/"+race;
        write(post(url+"/commands"),command(0,30),owner).andExpect(status().isOk());
        var left=Map.of("width",1920,"height",1080,"fit","CONTAIN","zoom",100,"offsetX",0,"offsetY",0);
        var right=Map.of("width",1280,"height",1152,"fit","STRETCH","zoom",90,"offsetX",2,"offsetY",-1);
        var body=Map.of("revision",1,"left",left,"right",right);
        write(put(url+"/layouts"),body,owner).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.state.leftLayout.width").value(1920))
            .andExpect(jsonPath("$.data.state.rightLayout.zoom").value(90))
            .andExpect(jsonPath("$.data.state.teams[0].round2Score").value(30));
        write(put(url+"/layouts"),body,owner).andExpect(status().isConflict());
        write(put(url+"/layouts"),Map.of("revision",2,"left",left,"right",Map.of("width",0,"height",1080,"fit","BAD","zoom",100,"offsetX",0,"offsetY",0)),owner).andExpect(status().isBadRequest());
        User viewer=user("CHAIRMAN",department);
        write(put(url+"/layouts"),Map.of("revision",2,"left",left,"right",right),viewer).andExpect(status().isForbidden());
        for(String screen:List.of("left","right")) write(post(url+"/playback"),Map.of("receivedRevision",2,"appliedRevision",2,"state","READY","visible",true,"fullscreen",true,"screen",screen),owner).andExpect(status().isOk());
        var players=data(getAs(url+"/playback",owner)).path("players");
        assertThat(players.size()).isEqualTo(2);
        assertThat(java.util.stream.StreamSupport.stream(players.spliterator(),false).map(v->v.path("playback").path("screen").asText()).toList()).containsExactlyInAnyOrder("left","right");
    }

    /** 投屏选择经服务端持久化，播放员可读取，各版切换和恢复均保留正式成绩和布局。 */
    @Test void presentationSwitchIsScopedAndKeepsScoresAndLayouts() throws Exception {
        UUID race=create();String url="/api/v1/races/"+race;
        write(post(url+"/commands"),command(0,30),owner).andExpect(status().isOk());
        var before=data(getAs(url,owner)).path("state");
        var viewer=user("CHAIRMAN",department);
        getAs(url,viewer).andExpect(jsonPath("$.data.state.screenPresentation").value("LIVE"));
        write(put(url+"/presentation"),Map.of("revision",1,"presentation","STEPS"),viewer)
                .andExpect(status().isForbidden());
        write(put(url+"/presentation"),Map.of("revision",1,"presentation","OTHER"),owner)
                .andExpect(status().isBadRequest());
        // 停用的展示版本不能重新选择。
        for (String retired:List.of("MOUNTAIN","CLASSIC"))
            write(put(url+"/presentation"),Map.of("revision",1,"presentation",retired),owner)
                    .andExpect(status().isBadRequest());
        long revision=1;
        for (String mode:List.of("STEPS","LIVE")) {
            var body=Map.of("revision",revision,"presentation",mode);
            write(put(url+"/presentation"),body,owner).andExpect(status().isOk());
            write(put(url+"/presentation"),body,owner).andExpect(status().isConflict());
            JsonNode snapshot=data(getAs(url,viewer));
            assertThat(snapshot.path("revision").asLong()).isEqualTo(++revision);
            assertThat(snapshot.path("state").path("screenPresentation").asText()).isEqualTo(mode);
            for (String unchanged:List.of("teams","phase","leftLayout","rightLayout")) {
                assertThat(snapshot.path("state").path(unchanged)).isEqualTo(before.path(unchanged));
            }
        }
        write(put(url+"/presentation"),Map.of("revision",revision++,"presentation","STEPS"),owner)
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.state.screenDemo.phase").value("ROUND2"));
        write(put(url+"/presentation"),Map.of("revision",revision,"presentation","STEPS",
                        "demoAction","SCORE","teamNo",1,"delta",30),viewer).andExpect(status().isForbidden());
        for (int delta:List.of(30,-10)) {
            write(put(url+"/presentation"),Map.of("revision",revision++,"presentation","STEPS",
                            "demoAction","SCORE","teamNo",1,"delta",delta),owner).andExpect(status().isOk());
        }
        for (String stage:List.of("QUALIFIED","ROUND3")) {
            write(put(url+"/presentation"),Map.of("revision",revision++,"presentation","STEPS","demoAction",stage),owner)
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.state.screenDemo.finalists[0]").value(1));
        }
        for (int delta:List.of(30,-10)) {
            write(put(url+"/presentation"),Map.of("revision",revision++,"presentation","STEPS",
                            "demoAction","SCORE","teamNo",1,"delta",delta),owner).andExpect(status().isOk());
        }
        write(put(url+"/presentation"),Map.of("revision",revision++,"presentation","STEPS","demoAction","AWARDS"),owner)
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.state.screenDemo.awards.firstPrize[0]").value(1));
        // 历史彩排继续从已有颁奖阶段接续，正式赛况和分数保持不变。
        for (String retired:List.of("MOUNTAIN","CLASSIC")) {
            jdbc.update("UPDATE race_session SET state=jsonb_set(state,'{screenPresentation}',to_jsonb(?::text)) WHERE id=?",retired,race);
            getAs(url,viewer).andExpect(jsonPath("$.data.state.screenPresentation").value("STEPS"))
                    .andExpect(jsonPath("$.data.state.screenDemo.phase").value("AWARDS"));
        }
        var result=data(getAs(url,viewer)).path("state");
        assertThat(result.path("screenDemo").path("teams").get(0).path("round2Score").asInt()).isEqualTo(200);
        assertThat(result.path("screenDemo").path("teams").get(0).path("round3Score").asInt()).isEqualTo(20);
        assertThat(result.path("teams")).isEqualTo(before.path("teams"));
        assertThat(result.path("phase")).isEqualTo(before.path("phase"));
    }

    /** 元素配置通过真实授权接口保存；位置越界、脚本式键名、过期修订和只读写入均被拒绝。 */
    @Test void elementCalibrationIsBoundedRevisionedAndScreenSpecific() throws Exception {
        UUID race=create();String url="/api/v1/races/"+race;
        var left=new LinkedHashMap<String,Object>(Map.of("width",1280,"height",1152,"fit","CONTAIN","zoom",100,"offsetX",0,"offsetY",0));
        var right=Map.of("width",1280,"height",1152,"fit","CONTAIN","zoom",100,"offsetX",0,"offsetY",0);
        left.put("elements",Map.of("final-name-1",Map.of("x",25,"y",70),"final-progress-1",Map.of("x",30,"y",20)));
        var body=Map.of("revision",0,"left",left,"right",right);
        write(put(url+"/layouts"),body,owner).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.state.leftLayout.elements['final-name-1'].x").value(25.0))
            .andExpect(jsonPath("$.data.state.rightLayout.elements").isEmpty());
        write(put(url+"/layouts"),body,owner).andExpect(status().isConflict());
        User viewer=user("CHAIRMAN",department);
        write(put(url+"/layouts"),Map.of("revision",1,"left",left,"right",right),viewer).andExpect(status().isForbidden());
        for(var invalid:List.of(Map.of("final-name-1",Map.of("x",-1,"y",0)),Map.of("onclick",Map.of("x",1,"y",1)))) {
            left.put("elements",invalid);
            write(put(url+"/layouts"),Map.of("revision",1,"left",left,"right",right),owner).andExpect(status().isBadRequest());
        }
        getAs(url,owner).andExpect(jsonPath("$.data.revision").value(1));
    }

    /** 通过真实命令链验证新规则持久化、加赛历史字段与原幂等机制，避免只验证内存规则。 */
    @Test void newRulesPersistTiebreakWithoutReplayingScoreCommands() throws Exception {
        var input=Map.of("name","新版后两轮彩排","teams",IntStream.rangeClosed(1,10).mapToObj(n->"新队伍"+n).toList(),"revision",0,"rulesVersion",2);
        UUID race=UUID.fromString(data(write(post("/api/v1/races"),input,owner)).asText());String url="/api/v1/races/"+race;
        for(int no=1;no<=4;no++)write(post(url+"/commands"),Map.of("commandId",UUID.randomUUID(),"revision",no-1,"action","SCORE","teamNo",no,"delta",10),owner).andExpect(status().isOk());
        write(post(url+"/commands"),Map.of("commandId",UUID.randomUUID(),"revision",4,"action","START_TIEBREAK","confirmed",true),owner).andExpect(status().isOk());
        UUID scoreId=UUID.randomUUID();var score=Map.of("commandId",scoreId,"revision",5,"action","SCORE","teamNo",6,"delta",10);
        for(int attempt=0;attempt<2;attempt++)write(post(url+"/commands"),score,owner).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.revision").value(6))
            .andExpect(jsonPath("$.data.state.tiebreakScores['6']").value(10))
            .andExpect(jsonPath("$.data.state.teams[5].round2Score").value(0));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM race_command WHERE race_id=? AND command_id=?",Integer.class,race,scoreId)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT phase FROM race_command WHERE race_id=? AND command_id=?",String.class,race,scoreId)).isEqualTo("ROUND2_TIEBREAK");
        write(post(url+"/commands"),Map.of("commandId",UUID.randomUUID(),"revision",6,"action","QUALIFY","confirmed",true),owner).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.state.finalists[4]").value(6));
    }

    /** 判分、题号与审计一起持久化，重试和使用新指令编号重放旧题都不会多记分。 */
    @Test void plannedJudgmentIsAtomicAndUndoRequiresAnAuditReason() throws Exception {
        var input=Map.of("name","题单计分隔离彩排","teams",IntStream.rangeClosed(1,10).mapToObj(n->"队伍"+n).toList(),
                "revision",0,"rulesVersion",2,"scenarioQuestionTypes",List.of("MULTIPLE"));
        UUID race=UUID.fromString(data(write(post("/api/v1/races"),input,owner)).asText());
        String url="/api/v1/races/"+race;
        var judge=Map.<String,Object>of("commandId",UUID.randomUUID(),"revision",0,"action","JUDGE_QUESTION","questionNo",1,"teamNo",1,"delta",10);
        for(int attempt=0;attempt<2;attempt++) write(post(url+"/commands"),judge,owner).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.revision").value(1)).andExpect(jsonPath("$.data.state.round2Questions").value(1))
            .andExpect(jsonPath("$.data.state.teams[0].round2Score").value(10));
        var stale=new LinkedHashMap<>(judge);
        stale.put("commandId",UUID.randomUUID()); stale.put("revision",1);
        write(post(url+"/commands"),stale,owner).andExpect(status().isConflict());
        var undo=Map.<String,Object>of("commandId",UUID.randomUUID(),"revision",1,"action","UNDO_JUDGMENT","confirmed",true);
        write(post(url+"/commands"),undo,owner).andExpect(status().isConflict());
        var corrected=new LinkedHashMap<>(undo);
        corrected.put("reason","彩排中核对发现答题结果误录");
        write(post(url+"/commands"),corrected,owner).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.state.round2Questions").value(0))
            .andExpect(jsonPath("$.data.state.teams[0].round2Score").value(0));
        getAs(url,owner).andExpect(jsonPath("$.data.revision").value(2));
        assertThat(jdbc.queryForList("SELECT delta FROM race_command WHERE race_id=? ORDER BY revision",Integer.class,race))
            .containsExactly(10,-10);
        assertThat(jdbc.queryForList("SELECT reason FROM race_command WHERE race_id=? ORDER BY revision",String.class,race))
            .containsExactly("第 1 题：答对","彩排中核对发现答题结果误录");
    }

    @Test void runtimeCanUseNewTablesButCannotAlterCommandOrBackgroundHistory() {
        for(String table:List.of("race_session","race_command","race_background")) {
            for(String privilege:List.of("SELECT","INSERT")) assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime',?,?)",Boolean.class,table,privilege)).isTrue();
            assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime',?,'DELETE,TRUNCATE')",Boolean.class,table)).isFalse();
        }
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime','race_session','UPDATE')",Boolean.class)).isTrue();
        for(String table:List.of("race_command","race_background")) assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime',?,'UPDATE')",Boolean.class,table)).isFalse();
        // 名单可撤销不意味着比赛和审计可删除；新增表只开放读取、追加及撤销名单所需的权限。
        for(String privilege:List.of("SELECT","INSERT","DELETE")) assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime','race_viewer',?)",Boolean.class,privilege)).isTrue();
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('runshang_runtime','race_viewer','UPDATE,TRUNCATE')",Boolean.class)).isFalse();
    }

    /** 使用隔离场次的赛末快照验证接口锁分、加时、只读权限及发布幂等。 */
    @Test void finalsWaitForAnAuthorizedManualAwardPublication() throws Exception {
        var names=IntStream.rangeClosed(1,10).mapToObj(n->"决赛队伍"+n).toList();
        var input=Map.of("name","决赛发布彩排","teams",names,"revision",0,"rulesVersion",2);
        UUID race=UUID.fromString(data(write(post("/api/v1/races"),input,owner)).asText());
        String url="/api/v1/races/"+race;
        var teams=IntStream.rangeClosed(1,10).mapToObj(no->new RaceState.Team(no,names.get(no-1),0,no==1?90:no<=3?30:0)).toList();
        jdbc.update("UPDATE race_session SET state=state || ?::jsonb WHERE id=?",
            mapper.writeValueAsString(Map.of("phase","ROUND3","finalSection","BUZZER","finalists",List.of(1,2,3,4,5),"teams",teams)),race);
        write(post(url+"/commands"),Map.of("commandId",UUID.randomUUID(),"revision",0,"action","SCORE","teamNo",1,"delta",20),owner)
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.state.phase").value("FINAL_REVIEW"))
            .andExpect(jsonPath("$.data.state.tiebreakTeams.length()").value(2))
            .andExpect(jsonPath("$.data.state.tiebreakTeams[0]").value(2)).andExpect(jsonPath("$.data.state.tiebreakTeams[1]").value(3))
            .andExpect(jsonPath("$.data.awardPreview").doesNotExist());
        write(post(url+"/commands"),Map.of("commandId",UUID.randomUUID(),"revision",1,"action","CONFIRM_AWARDS","confirmed",true),owner).andExpect(status().isConflict());
        write(post(url+"/commands"),Map.of("commandId",UUID.randomUUID(),"revision",1,"action","START_TIEBREAK","confirmed",true),owner)
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.state.phase").value("ROUND3_TIEBREAK"));
        write(post(url+"/commands"),Map.of("commandId",UUID.randomUUID(),"revision",2,"action","JUDGE_QUESTION","questionNo",1,"teamNo",3,"delta",10),owner)
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.state.phase").value("FINAL_REVIEW"))
            .andExpect(jsonPath("$.data.state.awards").doesNotExist())
            .andExpect(jsonPath("$.data.awardPreview.firstPrize[0]").value(1)).andExpect(jsonPath("$.data.awardPreview.firstPrize[1]").value(3));
        var publish=Map.of("commandId",UUID.randomUUID(),"revision",3,"action","CONFIRM_AWARDS","confirmed",true);
        var viewer=user("CHAIRMAN",department);
        getAs(url,viewer).andExpect(status().isOk()).andExpect(jsonPath("$.data.awardPreview").doesNotExist());
        write(post(url+"/commands"),publish,viewer).andExpect(status().isForbidden());
        var unconfirmed=new LinkedHashMap<>(publish);unconfirmed.put("confirmed",false);
        write(post(url+"/commands"),unconfirmed,owner).andExpect(status().isConflict());
        for(int attempt=0;attempt<2;attempt++) write(post(url+"/commands"),publish,owner).andExpect(status().isOk())
            .andExpect(jsonPath("$.data.revision").value(4)).andExpect(jsonPath("$.data.state.phase").value("AWARDS"))
            .andExpect(jsonPath("$.data.state.awards.firstPrize[0]").value(1)).andExpect(jsonPath("$.data.state.awards.firstPrize[1]").value(3));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM race_command WHERE race_id=? AND action='CONFIRM_AWARDS'",Integer.class,race)).isEqualTo(1);
    }

    /** 创建和后设队伍经过真实 HTTP 校验、权限及事务，空场次不能提前计分或晋级。 */
    @Test void createsSessionBeforeTeamsThenScoresConfiguredTeam() throws Exception {
        var body=input(null);body.put("teams",List.of());
        UUID race=UUID.fromString(data(write(post("/api/v1/races"),body,owner)).asText());String url="/api/v1/races/"+race;
        getAs(url,owner).andExpect(jsonPath("$.data.state.teams").isEmpty());
        write(post(url+"/commands"),command(0,10),owner).andExpect(status().isConflict());
        var qualify=new HashMap<>(command(0,10));qualify.put("action","QUALIFY");
        write(post(url+"/commands"),qualify,owner).andExpect(status().isConflict());
        body.put("name","先创建后设置队伍");
        write(put(url),body,owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.state.teams").isEmpty());
        var teams=input(null);teams.put("revision",1);
        write(put(url),teams,owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.state.teams.length()").value(10));
        write(post(url+"/commands"),command(2,30),owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.state.teams[0].round2Score").value(30));
        teams.put("revision",3);teams.put("teams",List.of("甲","乙","丙","丁","戊","己"));
        write(put(url),teams,owner).andExpect(status().isConflict());
        getAs(url,owner).andExpect(jsonPath("$.data.revision").value(3)).andExpect(jsonPath("$.data.state.teams.length()").value(10));
    }

    @Test void standaloneNeedsNoProjectAndEnforcesDepartmentOwnerCsrfAndReadOnly() throws Exception {
        long projects=jdbc.queryForObject("SELECT count(*) FROM project_record",Long.class);
        UUID race=create(); User colleague=user("PROJECT_MEMBER",department), outsider=user("PROJECT_MEMBER",department()), viewer=user("CHAIRMAN",department);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM project_record",Long.class)).isEqualTo(projects);
        getAs("/api/v1/races/"+race,owner).andExpect(jsonPath("$.data.projectId").isEmpty()).andExpect(jsonPath("$.data.canManage").value(true));
        getAs("/api/v1/races/"+race,colleague).andExpect(jsonPath("$.data.canManage").value(false));
        write(post("/api/v1/races/"+race+"/commands"),command(0,10),colleague).andExpect(status().isForbidden());
        getAs("/api/v1/races/"+race,outsider).andExpect(status().isNotFound());
        getAs("/api/v1/races",outsider).andExpect(jsonPath("$.data.items").isEmpty());
        getAs("/api/v1/races/"+race+"/history",outsider).andExpect(status().isNotFound());
        write(post("/api/v1/races"),input(null),viewer).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/races/"+race)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/races/"+race+"/commands").cookie(owner.session()).contentType("application/json").content(mapper.writeValueAsString(command(0,10))))
            .andExpect(status().isForbidden());
    }
    @Test void scoreIsPersistedExactlyOnceAndStaleCommandsAndInvalidWritesRollback() throws Exception {
        UUID race=create(); String url="/api/v1/races/"+race; var score=command(0,30);
        write(post(url+"/commands"),score,owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.revision").value(1));
        write(post(url+"/commands"),score,owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.state.teams[0].round2Score").value(30));
        var reused=new HashMap<>(score); reused.put("delta",50);
        write(post(url+"/commands"),reused,owner).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("RACE_COMMAND_REUSED"));
        write(post(url+"/commands"),command(0,20),owner).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REVISION_CONFLICT"));
        write(post(url+"/commands"),command(1,11),owner).andExpect(status().isConflict());
        write(post(url+"/commands"),command(1,-50),owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.state.teams[0].round2Score").value(0));
        // 两次重新查询模拟独立显示电脑，结果来自数据库，不依赖操控电脑的浏览器状态。
        assertThat(data(getAs(url,owner))).isEqualTo(data(getAs(url,owner)));
        getAs(url,owner).andExpect(header().string("Cache-Control","no-store")).andExpect(jsonPath("$.data.revision").value(2));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM race_command WHERE race_id=?",Long.class,race)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE resource_id=? AND action='RACE_SCORE'",Long.class,race.toString())).isEqualTo(2);
        getAs(url+"/history",owner).andExpect(jsonPath("$.data[0].delta").value(-30)).andExpect(jsonPath("$.data[1].delta").value(30));
    }
    /** 管理员跨会话共享服务端场次；跨部门员工须被点名授权，授权只读且撤销立即生效。 */
    @Test void administratorSharesWithNamedEmployeeAcrossIndependentSessions() throws Exception {
        User admin=user("SYSTEM_ADMIN",department()), second=signIn(admin.id());
        UUID race=UUID.fromString(data(write(post("/api/v1/races"),input(null),admin)).asText()); String url="/api/v1/races/"+race;
        UUID file=backgroundFixture(race,admin); String preview=url+"/backgrounds/"+file+"/preview";
        org.mockito.Mockito.when(objects.preview(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.anyString())).thenReturn("https://private.example.test/shared-background?short-lived-signature");
        assertThat(second.session().getValue()).isNotEqualTo(admin.session().getValue());
        getAs(url,second).andExpect(status().isOk());
        getAs(url,owner).andExpect(status().isNotFound());
        write(post(preview),Map.of(),owner).andExpect(status().isNotFound());
        getAs("/api/v1/races",owner).andExpect(jsonPath("$.data.items[?(@.id=='"+race+"')]").isEmpty());
        getAs(url+"/viewers",owner).andExpect(status().isForbidden());
        write(put(url+"/viewers"),Map.of("revision",0,"employeeIds",List.of(owner.id())),second).andExpect(status().isOk());
        getAs(url+"/viewers",admin).andExpect(jsonPath("$.data.employeeIds[0]").value(owner.id().toString()));
        getAs("/api/v1/races",owner).andExpect(jsonPath("$.data.items[?(@.id=='"+race+"')]").isNotEmpty());
        getAs(url,owner).andExpect(jsonPath("$.data.canManage").value(false)).andExpect(jsonPath("$.data.canManageViewers").value(false));
        write(post(preview),Map.of(),owner).andExpect(status().isOk());
        write(post(url+"/commands"),command(1,30),owner).andExpect(status().isForbidden());
        write(put(url+"/viewers"),Map.of("revision",1,"employeeIds",List.of()),owner).andExpect(status().isForbidden());
        write(post(url+"/commands"),command(1,30),admin).andExpect(status().isOk());
        for(User reader:List.of(owner,second)) getAs(url,reader).andExpect(jsonPath("$.data.state.teams[0].round2Score").value(30)).andExpect(jsonPath("$.data.revision").value(2));
        write(put(url+"/viewers"),Map.of("revision",2,"employeeIds",List.of()),second).andExpect(status().isOk());
        getAs(url,owner).andExpect(status().isNotFound()); getAs(url+"/history",owner).andExpect(status().isNotFound());
        write(post(preview),Map.of(),owner).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE resource_id=? AND action='RACE_VIEWERS'",Long.class,race.toString())).isEqualTo(2);
    }

    /** 过期或不合法的授权整笔回滚，不会先清空原人员；关联项目仍要求当前项目成员资格。 */
    @Test void viewerValidationAndProjectScopeCannotBeBypassed() throws Exception {
        User admin=user("SYSTEM_ADMIN",department()), outsider=user("PROJECT_MEMBER",department()), disabled=user("PROJECT_MEMBER",department());
        UUID race=create(); String url="/api/v1/races/"+race;
        write(put(url+"/viewers"),Map.of("revision",0,"employeeIds",List.of(outsider.id(),outsider.id())),admin).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM race_viewer WHERE race_id=?",Long.class,race)).isEqualTo(1);
        jdbc.update("UPDATE iam_employee SET status='DISABLED',security_version=security_version+1 WHERE id=?",disabled.id());
        for(Object ids:List.of(List.of(disabled.id()),List.of(UUID.randomUUID()),IntStream.range(0,201).mapToObj(i->UUID.randomUUID()).toList()))
            write(put(url+"/viewers"),Map.of("revision",1,"employeeIds",ids),admin).andExpect(status().isBadRequest());
        write(put(url+"/viewers"),Map.of("revision",0,"employeeIds",List.of()),admin).andExpect(status().isConflict());
        getAs(url+"/viewers",admin).andExpect(jsonPath("$.data.employeeIds.length()").value(1)).andExpect(jsonPath("$.data.employeeIds[0]").value(outsider.id().toString()));
        UUID type=UUID.randomUUID(),project=UUID.randomUUID();
        jdbc.update("INSERT INTO project_type(id,code,name,status) VALUES (?,?,?,'ACTIVE')",type,"SHARE_"+type,"共享范围测试类型");
        jdbc.update("INSERT INTO project_record(id,type_id,template_snapshot,name,department_id,manager_id,created_by) VALUES (?,?,'{\"source\":\"TYPE\",\"definition\":{\"modules\":[]}}','共享范围项目',?,?,?)",project,type,adminDepartment(admin),admin.id(),admin.id());
        UUID linked=UUID.fromString(data(write(post("/api/v1/races"),input(project),admin)).asText()); String linkedUrl="/api/v1/races/"+linked;
        write(put(linkedUrl+"/viewers"),Map.of("revision",0,"employeeIds",List.of(outsider.id())),admin).andExpect(status().isBadRequest());
        jdbc.update("INSERT INTO project_membership(project_id,employee_id,responsibility) VALUES (?,?,'MEMBER')",project,outsider.id());
        write(put(linkedUrl+"/viewers"),Map.of("revision",0,"employeeIds",List.of(outsider.id())),admin).andExpect(status().isOk());
        getAs(linkedUrl,outsider).andExpect(status().isOk());
        jdbc.update("UPDATE project_membership SET left_at=now() WHERE project_id=? AND employee_id=?",project,outsider.id());
        getAs(linkedUrl,outsider).andExpect(status().isNotFound());
    }

    /** 删除只隐藏比赛并拒绝旧播放/文件入口，既有成绩和指令审计完整保留。 */
    @Test void deletionChecksManagementAndRevisionThenClosesEveryEntry() throws Exception {
        User admin=user("SYSTEM_ADMIN",department()); UUID race=UUID.fromString(data(write(post("/api/v1/races"),input(null),admin)).asText()); String url="/api/v1/races/"+race;
        UUID file=backgroundFixture(race,admin);
        write(put(url+"/viewers"),Map.of("revision",0,"employeeIds",List.of(owner.id())),admin).andExpect(status().isOk());
        write(post(url+"/commands"),command(1,30),admin).andExpect(status().isOk());
        write(delete(url),Map.of("revision",2),owner).andExpect(status().isForbidden());
        write(delete(url),Map.of("revision",1),admin).andExpect(status().isConflict());
        write(delete(url),Map.of("revision",2),admin).andExpect(status().isOk());
        for(User reader:List.of(admin,owner)) {
            getAs(url,reader).andExpect(status().isNotFound()); getAs(url+"/history",reader).andExpect(status().isNotFound());
            getAs("/api/v1/races",reader).andExpect(jsonPath("$.data.items[?(@.id=='"+race+"')]").isEmpty());
            write(post(url+"/backgrounds/"+file+"/preview"),Map.of(),reader).andExpect(status().isNotFound());
        }
        write(post(url+"/commands"),command(3,10),admin).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT deleted_by FROM race_session WHERE id=? AND deleted_at IS NOT NULL",UUID.class,race)).isEqualTo(admin.id());
        assertThat(jdbc.queryForObject("SELECT (state->'teams'->0->>'round2Score')::int FROM race_session WHERE id=?",Integer.class,race)).isEqualTo(30);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM race_command WHERE race_id=?",Long.class,race)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM race_background WHERE race_id=?",Long.class,race)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE resource_id=? AND action='RACE_DELETE'",Long.class,race.toString())).isEqualTo(1);
    }
    @Test void simultaneousOperatorsCannotOverwriteEachOther() throws Exception {
        UUID race=create(); String url="/api/v1/races/"+race+"/commands"; var start=new CountDownLatch(1);
        try (var executor=Executors.newFixedThreadPool(2)) {
            List<Future<Integer>> results=new ArrayList<>();
            for(int points:List.of(10,30)) results.add(executor.submit(()->{ start.await(); return write(post(url),command(0,points),owner).andReturn().getResponse().getStatus(); }));
            start.countDown(); assertThat(List.of(results.get(0).get(15,TimeUnit.SECONDS),results.get(1).get(15,TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,409);
        }
        getAs("/api/v1/races/"+race,owner).andExpect(jsonPath("$.data.revision").value(1));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM race_command WHERE race_id=?",Long.class,race)).isEqualTo(1);
    }
    @Test void optionalProjectLinkAddsLiveProjectScopeWithoutGrantingProjectManagement() throws Exception {
        User manager=user("PROJECT_MANAGER",department); UUID type=UUID.randomUUID(), project=UUID.randomUUID();
        jdbc.update("INSERT INTO project_type(id,code,name,status) VALUES (?,?,?,'ACTIVE')",type,"RACE_"+type,"比赛归档类型");
        jdbc.update("INSERT INTO project_record(id,type_id,template_snapshot,name,department_id,manager_id,created_by) VALUES (?,?,'{\"source\":\"TYPE\",\"definition\":{\"modules\":[]}}','关联归档项目',?,?,?)",project,type,department,manager.id(),manager.id());
        var body=input(project);
        write(post("/api/v1/races"),body,owner).andExpect(status().isNotFound());
        UUID membership=UUID.randomUUID();
        jdbc.update("INSERT INTO project_membership(id,project_id,employee_id,responsibility) VALUES (?,?,?,'MEMBER')",membership,project,owner.id());
        write(post("/api/v1/races"),body,owner).andExpect(status().isForbidden());
        UUID race=UUID.fromString(data(write(post("/api/v1/races"),body,manager)).asText());
        getAs("/api/v1/races/"+race,owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.canManage").value(false));
        jdbc.update("UPDATE project_membership SET left_at=now() WHERE id=?",membership);
        getAs("/api/v1/races/"+race,owner).andExpect(status().isNotFound());
        getAs("/api/v1/races/"+race,manager).andExpect(status().isOk());
        jdbc.update("UPDATE project_record SET status='CANCELLED',deleted_at=now(),deleted_by=? WHERE id=?",manager.id(),project);
        getAs("/api/v1/races/"+race,manager).andExpect(status().isNotFound());
    }
    @Test void backgroundReferencesAreIndependentScopedAndUploadsKeepExistingSafetyGate() throws Exception {
        UUID race=create(), other=create(), left=UUID.randomUUID(), right=UUID.randomUUID(); String url="/api/v1/races/"+race;
        for(UUID file:List.of(left,right)) jdbc.update("INSERT INTO race_background(id,race_id,screen,object_key,filename,content_type,size_bytes,sha256,uploaded_by) VALUES (?,?,?,?,'主视觉.png','image/png',100,?,?)",file,race,file.equals(left)?"left":"right",file.toString(),"0".repeat(64),owner.id());
        jdbc.update("UPDATE race_session SET state=jsonb_set(jsonb_set(state,'{leftBackground}',to_jsonb(?::text)),'{rightBackground}',to_jsonb(?::text)) WHERE id=?",left.toString(),right.toString(),race);
        org.mockito.Mockito.when(objects.preview(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.anyString())).thenReturn("https://private.example.test/background?short-lived-signature");
        write(post(url+"/backgrounds/"+left+"/preview"),Map.of(),owner).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));
        write(post("/api/v1/races/"+other+"/backgrounds/"+left+"/preview"),Map.of(),owner).andExpect(status().isNotFound());
        write(delete(url+"/backgrounds/left?revision=0"),Map.of(),owner).andExpect(status().isOk()).andExpect(jsonPath("$.data.state.leftBackground").isEmpty()).andExpect(jsonPath("$.data.state.rightBackground").value(right.toString()));
        getAs("/api/v1/races/file-policy",owner).andExpect(jsonPath("$.data.available").value(false)).andExpect(jsonPath("$.data.secretKey").doesNotExist());
        mvc.perform(multipart(url+"/backgrounds/left").file(new org.springframework.mock.web.MockMultipartFile("file","背景.png","image/png",new byte[]{1})).param("revision","1").cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.token()))
            .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("FILES_UNAVAILABLE"));
        org.mockito.Mockito.verify(objects,org.mockito.Mockito.never()).put(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.anyString());
        getAs(url,owner).andExpect(jsonPath("$.data.revision").value(1));
    }
    /** 只模拟扫描器返回的清理后字节；验证真实上传事务的屏侧引用、冲突回滚和分数保留。 */
    @Test void acceptedBackgroundUploadsKeepSidesSeparateAndStaleUploadCannotPublish() throws Exception {
        UUID race=create(); String url="/api/v1/races/"+race;
        org.mockito.Mockito.doReturn(new com.runshang.ops.project.files.FileSafety.CleanFile("主视觉.png","image/png",new byte[]{1,2,3})).when(safety).prepare(org.mockito.ArgumentMatchers.any());
        var left=data(upload(url,"left",0)); String leftId=left.path("state").path("leftBackground").asText();
        assertThat(left.path("state").path("rightBackground").isNull()).isTrue();
        var right=data(upload(url,"right",1));
        assertThat(right.path("state").path("leftBackground").asText()).isEqualTo(leftId);
        assertThat(right.path("state").path("rightBackground").asText()).isNotEqualTo(leftId).isNotBlank();
        upload(url,"left",1).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM race_background WHERE race_id=?",Long.class,race)).isEqualTo(2);
        org.mockito.Mockito.verify(objects,org.mockito.Mockito.times(3)).put(org.mockito.ArgumentMatchers.startsWith("resources/races/"+race+"/"),org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.eq("image/png"));
        getAs(url,owner).andExpect(jsonPath("$.data.revision").value(2)).andExpect(jsonPath("$.data.state.teams[0].round2Score").value(0)).andExpect(jsonPath("$.data.state.leftBackground").value(leftId));
    }

    /** 心跳允许授权只读播放，诊断仅向管理者开放；不会修改成绩、绕过 CSRF 或撤权。 */
    @Test void playbackReportsAreScopedEphemeralAndCannotClaimFutureScores() throws Exception {
        UUID race=create();String url="/api/v1/races/"+race+"/playback";
        User viewer=user("PROJECT_MEMBER",department),outsider=user("PROJECT_MEMBER",department());
        var report=Map.of("receivedRevision",0,"appliedRevision",0,"state","READY","visible",true,"fullscreen",true,"screen","both");
        mvc.perform(post(url).cookie(viewer.session()).contentType("application/json").content(mapper.writeValueAsString(report))).andExpect(status().isForbidden());
        write(post(url),report,viewer).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));
        getAs(url,viewer).andExpect(status().isForbidden());
        write(post(url),report,outsider).andExpect(status().isNotFound());
        getAs(url,owner).andExpect(jsonPath("$.data.players.length()").value(1)).andExpect(jsonPath("$.data.players[0].online").value(true))
            .andExpect(jsonPath("$.data.players[0].playback.appliedRevision").value(0));
        var invalid=new HashMap<String,Object>(report);invalid.put("appliedRevision",1);
        write(post(url),invalid,viewer).andExpect(status().isBadRequest());
        getAs("/api/v1/races/"+race,owner).andExpect(jsonPath("$.data.revision").value(0));
        getAs("/api/v1/races/"+race+"/history",owner).andExpect(jsonPath("$.data").isEmpty());
        // 通过诊断缓存模拟心跳过期，不在测试中等待真实十五秒或一分钟。
        String key=redis.keys("*:race-playback:"+race).iterator().next();
        assertThat(key).startsWith(environment.getProperty("spring.session.data.redis.namespace")+":race-playback:");
        var entries=redis.opsForHash().entries(key);Object field=entries.keySet().iterator().next();
        var saved=(com.fasterxml.jackson.databind.node.ObjectNode)mapper.readTree(entries.get(field).toString());
        saved.put("reportedAt",System.currentTimeMillis()-16000);redis.opsForHash().put(key,field,saved.toString());
        getAs(url,owner).andExpect(jsonPath("$.data.players[0].online").value(false));
        saved.put("reportedAt",System.currentTimeMillis()-61000);redis.opsForHash().put(key,field,saved.toString());
        getAs(url,owner).andExpect(jsonPath("$.data.players").isEmpty());
        jdbc.update("UPDATE iam_employee SET status='DISABLED' WHERE id=?",viewer.id());
        write(post(url),report,viewer).andExpect(status().isUnauthorized());
    }

    /** 本人设备返回不可登录的摘要；不能退出别人或当前会话，撤销其他设备立即生效且保留审计。 */
    @Test void employeeCanRevokeOnlyOwnOtherSessionsWithoutExposingCredentials() throws Exception {
        User second=signIn(owner.id()),other=user("PROJECT_MEMBER",department());
        var sessions=data(getAs("/api/v1/auth/sessions",owner));assertThat(sessions.size()).isEqualTo(2);
        JsonNode target=null,current=null;
        for(JsonNode row:sessions){if(row.path("current").asBoolean())current=row;else target=row;assertThat(row.path("id").asText()).matches("[a-f0-9]{64}");}
        assertThat(sessions.toString()).doesNotContain(owner.session().getValue(),second.session().getValue());
        String targetUrl="/api/v1/auth/sessions/"+target.path("id").asText();
        mvc.perform(delete(targetUrl).cookie(owner.session())).andExpect(status().isForbidden());
        write(delete(targetUrl),Map.of(),other).andExpect(status().isNotFound());
        write(delete("/api/v1/auth/sessions/"+current.path("id").asText()),Map.of(),owner).andExpect(status().isConflict());
        write(delete(targetUrl),Map.of(),owner).andExpect(status().isOk());
        getAs("/api/v1/auth/me",second).andExpect(status().isUnauthorized());
        getAs("/api/v1/auth/me",owner).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_audit_log WHERE action='SESSION_SELF_REVOKE' AND actor_employee_id=?",Long.class,owner.id())).isEqualTo(1);
    }

    // 测试账号通过真实滑动验证与正式登录建立会话，避免 @WithMockUser 跳过员工停用和安全版本检查。
    UUID department() { UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO iam_department(id,code,name) VALUES (?,?,?)",id,"R-"+id,"赛事测试部门"); return id; }
    User user(String role,UUID dept) throws Exception {
        UUID id=UUID.randomUUID(); String username="race-"+id, password="Race-test-password-2026";
        jdbc.update("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash) VALUES (?,?,?,?,?)",id,dept,username,"赛事测试员工",passwords.encode(password));
        jdbc.update("INSERT INTO iam_employee_role(employee_id,role_id) SELECT ?,id FROM iam_role WHERE code=?",id,role);
        return signIn(id);
    }
    UUID adminDepartment(User admin) { return jdbc.queryForObject("SELECT department_id FROM iam_employee WHERE id=?",UUID.class,admin.id()); }
    // 仅建立已有私有背景元数据，用于验证授权和删除边界；上传扫描沿用独立的文件集成用例。
    UUID backgroundFixture(UUID race,User uploader) {
        UUID file=UUID.randomUUID();
        jdbc.update("INSERT INTO race_background(id,race_id,screen,object_key,filename,content_type,size_bytes,sha256,uploaded_by) VALUES (?,?,'left',?,'主视觉.png','image/png',100,?,?)",file,race,file.toString(),"0".repeat(64),uploader.id());
        return file;
    }
    // 对同一员工重新执行正式登录，获得互不共享 Cookie 的第二浏览器会话。
    User signIn(UUID id) throws Exception {
        String username="race-"+id, password="Race-test-password-2026";
        var login=mvc.perform(SlideFixture.login(mvc,new HashMap<>(Map.of("username",username,"password",password)),redis)).andExpect(status().isOk()).andReturn();
        Cookie session=login.getResponse().getCookie("RUNSHANG_SESSION"); var csrf=mvc.perform(get("/api/v1/auth/csrf").cookie(session)).andExpect(status().isOk()).andReturn();
        return new User(id,session,csrf.getResponse().getCookie("XSRF-TOKEN"),mapper.readTree(csrf.getResponse().getContentAsString()).path("data").path("token").asText());
    }
    Map<String,Object> input(UUID project) { var body=new HashMap<String,Object>(Map.of("name","独立比赛","teams",IntStream.rangeClosed(1,10).mapToObj(n->"队伍"+n).toList(),"revision",0)); body.put("projectId",project); return body; }
    Map<String,Object> command(long revision,int delta) { return Map.of("commandId",UUID.randomUUID(),"revision",revision,"action","SCORE","teamNo",1,"delta",delta,"reason","人工计分复核"); }
    UUID create() throws Exception { return UUID.fromString(data(write(post("/api/v1/races"),input(null),owner)).asText()); }
    ResultActions upload(String url,String screen,long revision) throws Exception { return mvc.perform(multipart(url+"/backgrounds/"+screen).file(new org.springframework.mock.web.MockMultipartFile("file","背景.png","image/png",new byte[]{1})).param("revision",String.valueOf(revision)).cookie(owner.session(),owner.csrf()).header("X-XSRF-TOKEN",owner.token())); }
    ResultActions getAs(String url,User user) throws Exception { return mvc.perform(get(url).cookie(user.session())); }
    ResultActions write(MockHttpServletRequestBuilder request,Object body,User user) throws Exception { return mvc.perform(request.cookie(user.session(),user.csrf()).header("X-XSRF-TOKEN",user.token()).contentType("application/json").content(mapper.writeValueAsString(body))); }
    JsonNode data(ResultActions result) throws Exception { return mapper.readTree(result.andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).path("data"); }
    record User(UUID id,Cookie session,Cookie csrf,String token) {}
}
