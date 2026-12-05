package com.runshang.ops.ai;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.project.MaterialFileService;
import com.runshang.ops.project.ProjectAudit;
import com.runshang.ops.project.files.FileSafety;
import com.runshang.ops.project.files.PrivateObjectStore;
import jakarta.servlet.http.HttpServletRequest;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import javax.imageio.ImageIO;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.multipart.MultipartFile;

/** 管理员工私有任务、工作机领取和产物发布。提示词及对象键不会写入业务审计。 */
@Service
public class AiImageService {
    public enum Kind { GENERATE, EDIT, SPLIT, UPSCALE }
    public enum ImageModel { H3, QWEN_IMAGE_2_1 }
    public enum Format { LANDSCAPE, PORTRAIT, SQUARE, ORIGINAL, FOUR_THREE, THREE_FOUR, THREE_TWO, TWO_THREE, ULTRAWIDE, CUSTOM }
    // 在提交边界验证选项；旧任务的空选项由工作机应用默认值。
    public record Options(Integer width,Integer height,Integer scale,Integer layers,
                          Integer cropX,Integer cropY,Integer cropWidth,Integer cropHeight,Boolean expandPrompt,
                          Boolean optimizePrompt,String approvedPlan,String approvedCopy,ImageModel model,
                          String referenceNotes,UUID approvedPlanId) {}
    public record Plan(String status,String text,String copy,String failure) {}
    public record GalleryItem(UUID id, Kind kind, String prompt, Format format, boolean psd,
                              OffsetDateTime createdAt, boolean favorite, String thumbnail, String model) {}
    public record Gallery(List<GalleryItem> items,boolean hasMore) {}
    public record Job(UUID id, Kind kind, String prompt, Format format, String status, boolean psd,
                      OffsetDateTime createdAt, String failure, Integer samplingPercent, Integer canvasWidth, Integer canvasHeight, boolean optimizePrompt,String model) {}
    public record WorkerJob(UUID id, UUID lease, Kind kind, String prompt, Format format, int megapixels,
                            boolean source, JsonNode options) {}
    public record Availability(boolean enabled, boolean online,List<ImageModel> models) {}

    private static final String ONLINE_KEY = "runshang:ai-image-worker:online";
    private static final String SUMMARY = """
        SELECT id,kind,prompt,format,status,psd_key IS NOT NULL AS has_psd,created_at,failure,
               CASE WHEN status='RUNNING' THEN sampling_percent END AS sampling_percent,
               coalesce(options->>'canvasWidth',options->>'width')::integer AS canvas_width,
               coalesce(options->>'canvasHeight',options->>'height')::integer AS canvas_height,
               coalesce((options->>'optimizePrompt')::boolean,false) AS optimize_prompt,
               CASE WHEN kind IN ('GENERATE','EDIT') THEN coalesce(options->>'model','H3') END AS image_model
        FROM ai_image_job
        """;
    private static final Logger log = LoggerFactory.getLogger(AiImageService.class);
    private static final int PAGE_SIZE = 9;
    private final JdbcTemplate db;
    private final TransactionTemplate transaction;
    private final ProjectDirectory directory;
    private final ProjectAudit audit;
    private final FileSafety files;
    private final PrivateObjectStore store;
    private final StringRedisTemplate redis;
    private final HttpServletRequest request;
    private final boolean configured;
    private final boolean qwenEnabled;
    private final ObjectMapper mapper;
    private final MaterialFileService materialFiles;

    public AiImageService(JdbcTemplate db, PlatformTransactionManager manager, ProjectDirectory directory,
                          ProjectAudit audit, FileSafety files, PrivateObjectStore store,
                          StringRedisTemplate redis, HttpServletRequest request,
                          ObjectMapper mapper, MaterialFileService materialFiles,
                          @Value("${APP_AI_IMAGE_WORKER_TOKEN:}") String token,
                          @Value("${APP_AI_IMAGE_QWEN_ENABLED:false}") boolean qwenEnabled) {
        this.db = db;
        this.transaction = new TransactionTemplate(manager);
        this.directory = directory;
        this.audit = audit;
        this.files = files;
        this.store = store;
        this.redis = redis;
        this.request = request;
        this.configured = token.length() >= 32;
        this.qwenEnabled = qwenEnabled;
        this.mapper = mapper;
        this.materialFiles = materialFiles;
    }

    public Availability availability() {
        boolean enabled = configured && files.available();
        // 部门端仅公开确认授权且已完成工作机安装的模型，由部署配置显式启用。
        // 可用模型顺序体现网页默认项，旧客户端省略模型时沿用其原有行为。
        List<ImageModel> models = enabled && qwenEnabled ? List.of(ImageModel.QWEN_IMAGE_2_1,ImageModel.H3) : List.of(ImageModel.H3);
        return new Availability(enabled, enabled && Boolean.TRUE.equals(redis.hasKey(ONLINE_KEY)),models);
    }

    private UUID employee() { return directory.actor().employeeId(); }

    /** 员工只能读取本人任务，独立入口无需额外项目权限，也不授予任何项目档案权限。 */
    public List<Job> list(boolean queue) {
        // 非终态置顶，避免近期结果把仍在等待或执行的任务挤出轮询窗口。
        String order = queue ? """
             ORDER BY CASE status WHEN 'RUNNING' THEN 0 WHEN 'QUEUED' THEN 1 ELSE 2 END,
                 CASE WHEN status='QUEUED' THEN created_at END,
                 CASE WHEN status='QUEUED' THEN id END,created_at DESC,id DESC
            """ :
                " ORDER BY created_at DESC,id DESC";
        return db.query(SUMMARY + " WHERE created_by=? AND deleted_at IS NULL AND options->>'planOnly' IS DISTINCT FROM 'true'" + order + " LIMIT 30", (row, index) ->
                new Job(row.getObject("id", UUID.class), Kind.valueOf(row.getString("kind")), row.getString("prompt"),
                    Format.valueOf(row.getString("format")), row.getString("status"), row.getBoolean("has_psd"),
                    row.getObject("created_at", OffsetDateTime.class), row.getString("failure"),
                    row.getObject("sampling_percent", Integer.class),row.getObject("canvas_width",Integer.class),
                    row.getObject("canvas_height",Integer.class),row.getBoolean("optimize_prompt"),row.getString("image_model")), employee());
    }

    /** 先按员工范围选择当前页再签发短时地址，分页和搜索覆盖全部成图。 */
    public Gallery gallery(int page,String query,Kind kind,LocalDate day,boolean favorites) {
        if (page<1 || query.length()>200) throw invalid("请检查页码或缩短搜索词");
        StringBuilder sql = new StringBuilder("""
            SELECT id,kind,prompt,format,created_at,psd_key IS NOT NULL AS has_psd,favorite,
                   coalesce(thumbnail_key,image_key) AS preview_key,
                   CASE WHEN kind IN ('GENERATE','EDIT') THEN coalesce(options->>'model','H3') END AS image_model
            FROM ai_image_job WHERE created_by=? AND status='SUCCEEDED' AND deleted_at IS NULL
            """);
        var args = new ArrayList<Object>();
        args.add(employee());
        if (!query.isBlank()) {
            sql.append(" AND strpos(lower(prompt),lower(?))>0");
            args.add(query.strip());
        }
        if (kind!=null) {
            sql.append(" AND kind=?");
            args.add(kind.name());
        }
        if (day!=null) {
            var zone=ZoneId.of("Asia/Shanghai");
            sql.append(" AND created_at>=? AND created_at<?");
            args.add(day.atStartOfDay(zone).toOffsetDateTime());
            args.add(day.plusDays(1).atStartOfDay(zone).toOffsetDateTime());
        }
        if (favorites) sql.append(" AND favorite");
        sql.append(" ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?");
        args.add(PAGE_SIZE+1);
        args.add((page-1L)*PAGE_SIZE);
        boolean previewsAvailable=files.available();
        var rows=db.query(sql.toString(),(row,index) -> new GalleryItem(row.getObject("id",UUID.class),
            Kind.valueOf(row.getString("kind")),row.getString("prompt"),Format.valueOf(row.getString("format")),
            row.getBoolean("has_psd"),row.getObject("created_at",OffsetDateTime.class),row.getBoolean("favorite"),
            previewsAvailable && index<PAGE_SIZE ? store.preview(row.getString("preview_key"),"成图预览.png","image/png") : null,
            row.getString("image_model")),args.toArray());
        return new Gallery(rows.subList(0,Math.min(rows.size(),PAGE_SIZE)),rows.size()>PAGE_SIZE);
    }

    /** 收藏仅影响发起人的个人图库；相同状态的重复请求不重复审计。 */
    public void favorite(UUID id,boolean selected) {
        transaction.executeWithoutResult(tx -> {
            directory.lockForWrite();
            var before=db.query("""
                SELECT favorite FROM ai_image_job WHERE id=? AND created_by=? AND status='SUCCEEDED' AND deleted_at IS NULL FOR UPDATE
                """,
                (row,index)->row.getBoolean(1),id,employee()).stream().findFirst().orElseThrow(AiImageService::missing);
            if (before==selected) return;
            db.update("UPDATE ai_image_job SET favorite=? WHERE id=?",selected,id);
            audit.record("AI_IMAGE_FAVORITE","ai_image_job",id,null,"更新个人成图收藏",Map.of("favorite",before),Map.of("favorite",selected));
        });
    }

    /** 只有发起人可删除个人成图，已领取的参考图和项目资料的独立副本仍可读取。 */
    public void delete(UUID id) {
        transaction.executeWithoutResult(tx -> {
            directory.lockForWrite();
            UUID owner=employee();
            if (db.update("""
                UPDATE ai_image_job SET deleted_at=now(),favorite=false
                WHERE id=? AND created_by=? AND status='SUCCEEDED' AND deleted_at IS NULL
                """,id,owner)==1) {
                audit.record("AI_IMAGE_DELETE","ai_image_job",id,null,"删除个人成图",null,Map.of("deleted",true));
            } else if (!Boolean.TRUE.equals(db.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM ai_image_job WHERE id=? AND created_by=? AND deleted_at IS NOT NULL)
                """,Boolean.class,id,owner))) {
                throw missing();
            }
        });
    }

    /** 回收已删除任务独占的对象。复用中的原图等工作机结束后再清理，失败保留标记供重试。 */
    @org.springframework.scheduling.annotation.Scheduled(initialDelay=60000,fixedDelay=60000)
    public void reclaimDeletedImages() {
        var ids=db.queryForList("""
            SELECT j.id FROM ai_image_job j WHERE j.deleted_at IS NOT NULL AND j.storage_cleaned_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM ai_image_job r WHERE r.source_key=j.image_key AND r.status IN ('QUEUED','RUNNING'))
            ORDER BY j.deleted_at LIMIT 32
            """,UUID.class);
        for (var id:ids) {
            try {
                transaction.executeWithoutResult(tx -> db.query("""
                    SELECT image_key,thumbnail_key,psd_key,source_key FROM ai_image_job
                    WHERE id=? AND deleted_at IS NOT NULL AND storage_cleaned_at IS NULL FOR UPDATE SKIP LOCKED
                    """, (org.springframework.jdbc.core.RowCallbackHandler) row -> {
                        for (int i=1;i<=4;i++) {
                            String key=row.getString(i);
                            if (key!=null && key.startsWith(prefix(id))) store.remove(key);
                        }
                        db.update("UPDATE ai_image_job SET storage_cleaned_at=now() WHERE id=?",id);
                    },id));
            } catch (ApiException error) {
                log.warn("已删除成图文件回收待重试 id={}",id);
            }
        }
    }

    /** 只传入本人已扫描的原图；材料服务独立复核归档项目的权限。 */
    public UUID archive(UUID id,UUID project,String name) {
        String key=object(id,employee(),false);
        return materialFiles.archiveAiImage(project,id,name.strip(),() -> store.read(key,FileSafety.AI_IMAGE_MAX_BYTES));
    }

    public UUID create(Kind kind, String prompt, Format requested, int megapixels, MultipartFile image, UUID from, Options options) {
        return create(kind,prompt,requested,megapixels,image,from,options,false);
    }

    public UUID createPlan(String prompt,Format format,Options options) {
        return create(Kind.GENERATE,prompt,format,4,null,null,options,true);
    }

    /** 员工只能查询本人的文本方案，成图编号不能被当作方案读取。 */
    public Plan plan(UUID id) {
        return db.query("""
            SELECT status,plan_text,plan_copy,failure FROM ai_image_job
            WHERE id=? AND created_by=? AND options->>'planOnly'='true'
            """,(row,index)->new Plan(row.getString("status"),row.getString("plan_text"),row.getString("plan_copy"),row.getString("failure")),id,employee())
            .stream().findFirst().orElseThrow(AiImageService::missing);
    }

    private UUID create(Kind kind,String prompt,Format requested,int megapixels,MultipartFile image,UUID from,Options options,boolean planOnly) {
        Format format=requested==null?(kind==Kind.EDIT?Format.ORIGINAL:Format.LANDSCAPE):requested;
        validateOptions(kind,format,options);
        if (options.model()==ImageModel.QWEN_IMAGE_2_1) {
            if (!qwenEnabled) throw new ApiException("AI_MODEL_DISABLED","Qwen‑Image‑2.1 尚未启用",HttpStatus.CONFLICT);
            // Qwen 使用 2K 档推理。改图可恢复原图比例，H3 仍提供高清和自定义画布。
            if (megapixels!=4 || format==Format.CUSTOM || format==Format.ULTRAWIDE)
                throw invalid("Qwen‑Image‑2.1 只支持标准清晰度和预设画幅，改图可保持原图比例");
            if (Boolean.TRUE.equals(options.expandPrompt()))
                throw invalid("提示词扩写只适用于 MiniMax H3 参考图改图");
        }
        if (planOnly && (options.approvedPlan()!=null || Boolean.TRUE.equals(options.optimizePrompt())))
            throw invalid("请用原始图片需求创建方案");
        String referenceNotes=Objects.toString(options.referenceNotes(),"").strip();
        if (referenceNotes.length()>1000 || (!referenceNotes.isEmpty() && !planOnly && !Boolean.TRUE.equals(options.optimizePrompt())))
            throw invalid("参考案例批注只用于生成设计方案或优化生图，最多 1000 个字符");
        if (!configured) throw new ApiException("AI_IMAGES_DISABLED","AI 工作机尚未配置",HttpStatus.SERVICE_UNAVAILABLE);
        files.requireAvailable();
        if (megapixels != 4 && megapixels != 16) throw invalid("请选择标准或高清尺寸");
        String message = Objects.toString(prompt,"").strip();
        if (message.length() > 2000 || ((kind == Kind.GENERATE || kind == Kind.EDIT) && message.isBlank()))
            throw invalid("请输入 1 至 2000 个字符的描述");
        if (kind == Kind.GENERATE ? image != null || from != null : (image == null) == (from == null))
            throw invalid("请为改图或拆层选择一张上传图片或自己的历史成图");
        var owner = employee();
        var id = UUID.randomUUID();
        String uploaded = null;
        try {
            if (image != null) {
                var clean = files.prepareAiImage(image);
                uploaded = prefix(id) + "source" + ("image/png".equals(clean.type()) ? ".png" : ".jpg");
                store.put(uploaded, clean.bytes(), clean.type());
            }
            String uploadedSource = uploaded;
            transaction.executeWithoutResult(tx -> {
                // 扫描可能耗时，提交前重新校验员工身份及权限状态。
                directory.lockForWrite();
                if (!employee().equals(owner)) throw missing();
                // 复用与图库删除按行锁排序；提交成功后，工作机仍能读取该任务引用的对象。
                String source = from == null ? uploadedSource : object(from,owner,false,true);
                db.execute("SELECT pg_advisory_xact_lock(712091059)");
                if (db.queryForObject("SELECT count(*) FROM ai_image_job WHERE status IN ('QUEUED','RUNNING')", Integer.class) >= 20)
                    throw new ApiException("AI_QUEUE_FULL","工作机队列已满，请稍后再提交",HttpStatus.CONFLICT);
                var storedOptions=mapper.<com.fasterxml.jackson.databind.node.ObjectNode>valueToTree(options);
                if (planOnly) storedOptions.put("planOnly",true);
                storedOptions.put("referenceNotes",referenceNotes);
                if (options.approvedPlanId()!=null && megapixels==4) {
                    // 仅原方案的员工可沿用成图指令；描述、画幅、批注或方案改动后仍走正常改写。
                    db.query("""
                        SELECT options->>'planRenderPrompt' FROM ai_image_job
                        WHERE id=? AND created_by=? AND kind='GENERATE' AND status='PLANNED'
                          AND options->>'planOnly'='true' AND options->>'planRenderPrompt' IS NOT NULL
                          AND prompt=? AND format=? AND coalesce(options->>'model','H3')=?
                          AND coalesce(options->>'width','')=? AND coalesce(options->>'height','')=?
                          AND coalesce(options->>'referenceNotes','')=? AND plan_text=? AND coalesce(plan_copy,'')=?
                        """,(row,index)->row.getString(1),options.approvedPlanId(),owner,message,format.name(),
                        Objects.requireNonNullElse(options.model(),ImageModel.H3).name(),Objects.toString(options.width(),""),
                        Objects.toString(options.height(),""),referenceNotes,options.approvedPlan().strip(),Objects.toString(options.approvedCopy(),""))
                        .stream().findFirst().ifPresent(value->storedOptions.put("approvedRenderPrompt",value));
                }
                db.update("""
                    INSERT INTO ai_image_job(id, created_by, kind, prompt, format, megapixels, source_key, status, options)
                    VALUES (?,?,?,?,?,?,?,'QUEUED',?::jsonb)
                    """,id,owner,kind.name(),message,format.name(),megapixels,source,storedOptions.toString());
                audit.record("AI_IMAGE_CREATE","ai_image_job",id,null,planOnly?"提交 AI 画面方案任务":"提交 AI 图片任务",null,
                    Map.of("kind",kind,"format",format,"megapixels",megapixels));
            });
        } catch (RuntimeException error) {
            remove(uploaded);
            throw error;
        }
        return id;
    }

    private static void validateOptions(Kind kind,Format format,Options input) {
        boolean edit=kind==Kind.EDIT;
        if (input.model()!=null && kind!=Kind.GENERATE && !edit) throw invalid("模型选择只用于生图和改图");
        if (format==Format.ORIGINAL && !edit) throw invalid("保持原图比例只用于参考图改图");
        if (format==Format.CUSTOM && (kind==Kind.EDIT || kind==Kind.GENERATE)) {
            if (input.width()==null || input.height()==null || input.width()<32 || input.height()<32 ||
                input.width()>8192 || input.height()>8192 || (long)input.width()*input.height()>20_000_000 ||
                input.width()>input.height()*8 || input.height()>input.width()*8)
                throw invalid("自定义宽高须为 32 至 8192，长宽比不超过 8，最多 2000 万像素");
        } else if (format==Format.CUSTOM || input.width()!=null || input.height()!=null) throw invalid("请选择适用的画幅");
        if (kind==Kind.UPSCALE ? !List.of(2,4).contains(Objects.requireNonNullElse(input.scale(),0)) : input.scale()!=null)
            throw invalid("请选择 2 倍或 4 倍等比放大");
        if (input.layers()!=null && (kind!=Kind.SPLIT || !List.of(4,6,8).contains(input.layers())))
            throw invalid("请选择 4、6 或 8 个图层");
        if (Boolean.TRUE.equals(input.expandPrompt()) && !edit) throw invalid("提示词扩写只用于改图");
        boolean optimize=Boolean.TRUE.equals(input.optimizePrompt());
        if (optimize && kind!=Kind.GENERATE) throw invalid("画面方案优化只用于生成图片");
        if (input.approvedPlan()!=null && (!optimize || input.approvedPlan().isBlank() || input.approvedPlan().length()>3000))
            throw invalid("画面方案须为 1 至 3000 个字符");
        if (input.approvedCopy()!=null && (input.approvedPlan()==null || input.approvedCopy().length()>2000))
            throw invalid("画面文字须随确认方案提交，最多 2000 个字符");
        if (input.approvedPlanId()!=null && input.approvedPlan()==null) throw invalid("请先确认设计方案");
        boolean crop=input.cropX()!=null || input.cropY()!=null || input.cropWidth()!=null || input.cropHeight()!=null;
        if (crop && (!edit || format!=Format.ORIGINAL || input.cropX()==null || input.cropY()==null ||
            input.cropWidth()==null || input.cropHeight()==null || input.cropX()<0 || input.cropY()<0 ||
            input.cropWidth()<16 || input.cropHeight()<16))
            throw invalid("请在保持原图比例下选择至少 16×16 像素的区域");
    }

    public String link(UUID id, boolean psd, boolean download) {
        String key = object(id, employee(), psd);
        return psd || download ? store.sign(key, psd ? "分层图像.psd" : "生成图像.png")
            : store.preview(key,"生成图像.png","image/png");
    }

    private String object(UUID id, UUID owner, boolean psd) {
        return object(id,owner,psd,false);
    }

    private String object(UUID id,UUID owner,boolean psd,boolean lockForReuse) {
        String column = psd ? "psd_key" : "image_key";
        return db.query("SELECT " + column + " FROM ai_image_job WHERE id=? AND created_by=? "
                        + "AND status='SUCCEEDED' AND deleted_at IS NULL AND " + column + " IS NOT NULL"
                        + (lockForReuse ? " FOR SHARE" : ""),
                (row,index) -> row.getString(1),id,owner).stream().findFirst().orElseThrow(AiImageService::missing);
    }

    public void heartbeat() {
        redis.opsForValue().set(ONLINE_KEY,"1",Duration.ofSeconds(55));
    }

    public WorkerJob claim() {
        files.requireAvailable();
        heartbeat();
        return transaction.execute(tx -> {
            db.execute("SELECT pg_advisory_xact_lock(712091059)");
            db.update("""
                UPDATE ai_image_job SET status='FAILED', failure='WORKER_TIMEOUT', finished_at=now(),lease=NULL,lease_until=NULL
                WHERE status='RUNNING' AND lease_until <= now()
                """);
            var lease = UUID.randomUUID();
            // 固定租期避免断线任务永久阻塞，超时不自动重复推理。
            return db.query("""
                UPDATE ai_image_job SET status='RUNNING',lease=?,lease_until=now()+interval '40 minutes'
                WHERE id=(SELECT id FROM ai_image_job WHERE status='QUEUED' ORDER BY created_at,id LIMIT 1)
                    AND NOT EXISTS(SELECT 1 FROM ai_image_job WHERE status='RUNNING')
                RETURNING id,kind,prompt,format,megapixels,source_key IS NOT NULL AS has_source,options::text AS options
                """,(row,index) -> new WorkerJob(row.getObject("id",UUID.class),lease,
                    Kind.valueOf(row.getString("kind")),row.getString("prompt"),
                    Format.valueOf(row.getString("format")),row.getInt("megapixels"),row.getBoolean("has_source"),readOptions(row.getString("options"))),lease)
                .stream().findFirst().orElse(null);
        });
    }

    private JsonNode readOptions(String json) {
        try { return mapper.readTree(json); }
        catch (JsonProcessingException e) { throw new IllegalStateException("无法读取图片任务选项",e); }
    }

    public byte[] source(UUID id, UUID lease) {
        String key = db.query("""
            SELECT source_key FROM ai_image_job WHERE id=? AND lease=? AND lease_until>now() AND source_key IS NOT NULL
            """,(row,index) -> row.getString(1),id,lease).stream().findFirst().orElseThrow(AiImageService::missing);
        return store.read(key, FileSafety.AI_IMAGE_MAX_BYTES);
    }

    /** 进度仅描述采样阶段；过期租约和已结束任务无法写入，重复或乱序回传也不会让进度倒退。 */
    public void progress(UUID id, UUID lease, Integer percent, Integer width, Integer height) {
        if (percent!=null && (percent<0 || percent>100)) throw invalid("采样进度须在 0 至 100 之间");
        boolean canvas=width!=null || height!=null;
        if (canvas && (width==null || height==null || width<1 || height<1 || (long)width*height>20_000_000))
            throw invalid("任务画布尺寸无效");
        if (percent==null && !canvas) throw invalid("请提供采样进度或画布尺寸");
        // 初次回传画布时采样可能还没开始，空步数仍显示等待，不用 0% 代替。
        if (db.update("""
            UPDATE ai_image_job SET sampling_percent=GREATEST(sampling_percent,?),
                options=CASE WHEN ? THEN options||jsonb_build_object('canvasWidth',?::integer,'canvasHeight',?::integer) ELSE options END
            WHERE id=? AND lease=? AND status='RUNNING' AND lease_until>now()
            """,percent,canvas,width,height,id,lease) != 1) throw missing();
    }

    /** 文本结果只更新有效租约下的方案任务，审计记录不包含员工提示或模型输出。 */
    public void completePlan(UUID id,UUID lease,String text,String copy,String renderPrompt) {
        transaction.executeWithoutResult(tx -> {
            if (db.update("""
                UPDATE ai_image_job SET status='PLANNED',plan_text=?,plan_copy=?,finished_at=now(),
                    options=options||jsonb_build_object('planRenderPrompt',?::text),
                    result_receipt=lease,lease=NULL,lease_until=NULL
                WHERE id=? AND lease=? AND lease_until>now() AND options->>'planOnly'='true'
                """,text.strip(),copy,renderPrompt,id,lease)!=1) {
                if (resultAlreadySaved(id,lease,"PLANNED")) return;
                throw missing();
            }
            auditWorkerResult(id,"AI_IMAGE_PLAN_COMPLETE","PLANNED");
        });
    }

    public void complete(UUID id, UUID lease, MultipartFile png, MultipartFile psd) {
        Kind kind = db.query("""
            SELECT kind FROM ai_image_job WHERE id=? AND lease=? AND lease_until>now()
                AND options->>'planOnly' IS DISTINCT FROM 'true'
            """,
            (row,index) -> Kind.valueOf(row.getString(1)),id,lease).stream().findFirst().orElse(null);
        if (kind == null) {
            // 上一次已经提交但响应丢失时，只确认持有原租约的补传请求。
            if (resultAlreadySaved(id,lease,"SUCCEEDED")) return;
            throw missing();
        }
        if ((kind == Kind.SPLIT) != (psd != null)) throw invalid("工作机返回的图层文件不完整");
        var image = files.prepareAiImage(png);
        if (!image.type().equals("image/png")) throw invalid("工作机结果须为 PNG");
        byte[] layers = psd == null ? null : files.prepareGeneratedPsd(psd);
        // 每次回传独立对象键，过期或并发回传都不能覆盖已发布的文件。
        String output = prefix(id) + UUID.randomUUID();
        String imageKey = output + ".png";
        String psdKey = layers == null ? null : output + ".psd";
        String thumbnailKey=output+"-thumb.png";
        boolean published=false;
        try {
            store.put(imageKey,image.bytes(),image.type());
            if (layers != null) store.put(psdKey,layers,"image/vnd.adobe.photoshop");
            String thumbnail=saveThumbnail(thumbnailKey,image.bytes()) ? thumbnailKey : null;
            published=finish(id,lease,imageKey,psdKey,thumbnail,null);
        } finally {
            // 并发补传只有一份能提交，另一份只清理自己的独立对象。
            if (!published) {
                remove(imageKey);
                remove(psdKey);
                remove(thumbnailKey);
            }
        }
    }

    /** 回执只供通过工作机鉴权且持有原租约的补传请求使用。 */
    private boolean resultAlreadySaved(UUID id,UUID lease,String status) {
        return Boolean.TRUE.equals(db.queryForObject("""
            SELECT EXISTS(SELECT 1 FROM ai_image_job WHERE id=? AND status=? AND result_receipt=?)
            """,Boolean.class,id,status,lease));
    }

    /** 从已扫描重编码的 PNG 生成缩略图；采样解码限制内存，缩略图失败时仍可保存原图。 */
    private boolean saveThumbnail(String key,byte[] bytes) {
        var reader=ImageIO.getImageReadersByFormatName("png").next();
        try (var input=ImageIO.createImageInputStream(new ByteArrayInputStream(bytes));
             var output=new ByteArrayOutputStream()) {
            reader.setInput(input,true,true);
            int width=reader.getWidth(0),height=reader.getHeight(0);
            int side=Math.max(width,height),step=Math.max(1,side/960);
            double ratio=Math.min(1,480.0/side);
            var param=reader.getDefaultReadParam();
            param.setSourceSubsampling(step,step,0,0);
            var thumbnail=new BufferedImage(Math.max(1,(int)Math.round(width*ratio)),Math.max(1,(int)Math.round(height*ratio)),BufferedImage.TYPE_INT_ARGB);
            var graphics=thumbnail.createGraphics();
            try {
                graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION,RenderingHints.VALUE_INTERPOLATION_BICUBIC);
                graphics.drawImage(reader.read(0,param),0,0,thumbnail.getWidth(),thumbnail.getHeight(),null);
            } finally { graphics.dispose(); }
            ImageIO.write(thumbnail,"png",output);
            store.put(key,output.toByteArray(),"image/png");
            return true;
        } catch (IOException | ApiException e) {
            log.warn("成图缩略图暂不可用，将使用原图预览");
            remove(key);
            return false;
        } finally { reader.dispose(); }
    }

    public void fail(UUID id, UUID lease, String reason) {
        String failure=switch (reason) {
            case "IMAGE_SIZE_LIMIT","INVALID_SELECTION","EXPANSION_UNAVAILABLE","WORKER_TIMEOUT",
                 "PROMPT_OPTIMIZATION_FAILED","QWEN_UNAVAILABLE","INVALID_IMAGE_FORMAT","RESULT_TRANSFER_FAILED" -> reason;
            default -> "WORKER_FAILED";
        };
        finish(id,lease,null,null,null,failure);
    }

    /** 同一租约只发布并审计一次，返回值用于清理并发补传的未发布对象。 */
    private boolean finish(UUID id, UUID lease, String imageKey, String psdKey, String thumbnailKey, String failure) {
        String status = failure == null ? "SUCCEEDED" : "FAILED";
        UUID receipt = failure == null ? lease : null;
        return Boolean.TRUE.equals(transaction.execute(tx -> {
            if (db.update("""
                UPDATE ai_image_job SET status=?,image_key=?,psd_key=?,thumbnail_key=?,failure=?,finished_at=now(),
                    result_receipt=?,lease=NULL,lease_until=NULL
                WHERE id=? AND lease=? AND lease_until>now()
                """,status,imageKey,psdKey,thumbnailKey,failure,receipt,id,lease) != 1) {
                if (receipt!=null && resultAlreadySaved(id,receipt,status)) return false;
                throw missing();
            }
            auditWorkerResult(id,failure == null ? "AI_IMAGE_COMPLETE" : "AI_IMAGE_FAILED",status);
            return true;
        }));
    }

    // 工作机没有员工会话，审计仅记录任务状态和请求，不冒充发起人。
    private void auditWorkerResult(UUID id,String action,String status) {
        db.update("""
            INSERT INTO business_audit_log(action,resource_type,resource_id,request_id,reason,before_data,after_data)
            VALUES (?,'ai_image_job',?,?,?,'{"status":"RUNNING"}'::jsonb,jsonb_build_object('status',CAST(? AS text)))
            """,action,id.toString(),RequestIdFilter.current(request),"GPU 工作机回传结果",status);
    }

    private static String prefix(UUID id) { return "resources/ai-images/" + id + "/"; }

    private void remove(String key) {
        if (key == null) return;
        try { store.remove(key); }
        catch (ApiException ignored) { log.warn("AI 图片暂存对象清理失败 key={}",key); }
    }

    private static ApiException invalid(String message) {
        return new ApiException("AI_IMAGE_INPUT",message,HttpStatus.BAD_REQUEST);
    }

    private static ApiException missing() {
        return new ApiException("AI_IMAGE_NOT_FOUND","找不到此任务或文件",HttpStatus.NOT_FOUND);
    }
}
