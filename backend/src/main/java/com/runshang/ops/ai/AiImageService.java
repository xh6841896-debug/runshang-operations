package com.runshang.ops.ai;

import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.ProjectAudit;
import com.runshang.ops.project.files.FileSafety;
import com.runshang.ops.project.files.PrivateObjectStore;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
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
    public enum Kind { GENERATE, EDIT, SPLIT }
    public enum Format { LANDSCAPE, PORTRAIT, SQUARE }
    public record Job(UUID id, Kind kind, String prompt, Format format, String status, boolean psd,
                      OffsetDateTime createdAt, String failure) {}
    public record WorkerJob(UUID id, UUID lease, Kind kind, String prompt, Format format, int megapixels, boolean source) {}
    public record Availability(boolean enabled, boolean online) {}

    private static final String ONLINE_KEY = "runshang:ai-image-worker:online";
    private static final String SUMMARY = """
        SELECT id,kind,prompt,format,status,psd_key IS NOT NULL AS has_psd,created_at,failure FROM ai_image_job
        """;
    private static final Logger log = LoggerFactory.getLogger(AiImageService.class);
    private final JdbcTemplate db;
    private final TransactionTemplate transaction;
    private final ProjectDirectory directory;
    private final ProjectAudit audit;
    private final FileSafety files;
    private final PrivateObjectStore store;
    private final StringRedisTemplate redis;
    private final HttpServletRequest request;
    private final boolean configured;

    public AiImageService(JdbcTemplate db, PlatformTransactionManager manager, ProjectDirectory directory,
                          ProjectAudit audit, FileSafety files, PrivateObjectStore store,
                          StringRedisTemplate redis, HttpServletRequest request,
                          @Value("${APP_AI_IMAGE_WORKER_TOKEN:}") String token) {
        this.db = db;
        this.transaction = new TransactionTemplate(manager);
        this.directory = directory;
        this.audit = audit;
        this.files = files;
        this.store = store;
        this.redis = redis;
        this.request = request;
        this.configured = token.length() >= 32;
    }

    public Availability availability() {
        boolean enabled = configured && files.available();
        return new Availability(enabled, enabled && Boolean.TRUE.equals(redis.hasKey(ONLINE_KEY)));
    }

    private UUID employee() { return directory.actor().employeeId(); }

    /** 员工只能读取本人任务，独立入口无需额外项目权限，也不授予任何项目档案权限。 */
    public List<Job> list() {
        return db.query(SUMMARY + " WHERE created_by=? ORDER BY created_at DESC,id DESC LIMIT 30", (row, index) ->
                new Job(row.getObject("id", UUID.class), Kind.valueOf(row.getString("kind")), row.getString("prompt"),
                    Format.valueOf(row.getString("format")), row.getString("status"), row.getBoolean("has_psd"),
                    row.getObject("created_at", OffsetDateTime.class), row.getString("failure")), employee());
    }

    public UUID create(Kind kind, String prompt, Format format, int megapixels, MultipartFile image, UUID from) {
        if (!configured) throw new ApiException("AI_IMAGES_DISABLED","AI 工作机尚未配置",HttpStatus.SERVICE_UNAVAILABLE);
        files.requireAvailable();
        if (megapixels != 4 && megapixels != 16) throw invalid("请选择标准或高清尺寸");
        String message = Objects.toString(prompt,"").strip();
        if (message.length() > 2000 || (kind != Kind.SPLIT && message.isBlank()))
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
            String source = from == null ? uploaded : object(from, owner, false);
            transaction.executeWithoutResult(tx -> {
                // 扫描可能耗时，提交前重新校验员工身份及权限状态。
                directory.lockForWrite();
                if (!employee().equals(owner)) throw missing();
                db.execute("SELECT pg_advisory_xact_lock(712091059)");
                if (db.queryForObject("SELECT count(*) FROM ai_image_job WHERE status IN ('QUEUED','RUNNING')", Integer.class) >= 20)
                    throw new ApiException("AI_QUEUE_FULL","工作机队列已满，请稍后再提交",HttpStatus.CONFLICT);
                db.update("""
                    INSERT INTO ai_image_job(id, created_by, kind, prompt, format, megapixels, source_key, status)
                    VALUES (?,?,?,?,?,?,?,'QUEUED')
                    """,id,owner,kind.name(),message,format.name(),megapixels,source);
                audit.record("AI_IMAGE_CREATE","ai_image_job",id,null,"提交 AI 图片任务",null,Map.of("kind",kind,"format",format,"megapixels",megapixels));
            });
        } catch (RuntimeException error) {
            remove(uploaded);
            throw error;
        }
        return id;
    }

    public String link(UUID id, boolean psd, boolean download) {
        String key = object(id, employee(), psd);
        return psd || download ? store.sign(key, psd ? "分层图像.psd" : "生成图像.png")
            : store.preview(key,"生成图像.png","image/png");
    }

    private String object(UUID id, UUID owner, boolean psd) {
        String column = psd ? "psd_key" : "image_key";
        return db.query("SELECT " + column + " FROM ai_image_job WHERE id=? AND created_by=? AND status='SUCCEEDED' AND " + column + " IS NOT NULL",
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
                RETURNING id,kind,prompt,format,megapixels,source_key IS NOT NULL AS has_source
                """,(row,index) -> new WorkerJob(row.getObject("id",UUID.class),lease,
                    Kind.valueOf(row.getString("kind")),row.getString("prompt"),
                    Format.valueOf(row.getString("format")),row.getInt("megapixels"),row.getBoolean("has_source")),lease)
                .stream().findFirst().orElse(null);
        });
    }

    public byte[] source(UUID id, UUID lease) {
        String key = db.query("""
            SELECT source_key FROM ai_image_job WHERE id=? AND lease=? AND lease_until>now() AND source_key IS NOT NULL
            """,(row,index) -> row.getString(1),id,lease).stream().findFirst().orElseThrow(AiImageService::missing);
        return store.read(key, FileSafety.AI_IMAGE_MAX_BYTES);
    }

    public void complete(UUID id, UUID lease, MultipartFile png, MultipartFile psd) {
        Kind kind = db.query("SELECT kind FROM ai_image_job WHERE id=? AND lease=? AND lease_until>now()",
            (row,index) -> Kind.valueOf(row.getString(1)),id,lease).stream().findFirst().orElseThrow(AiImageService::missing);
        if ((kind == Kind.SPLIT) != (psd != null)) throw invalid("工作机返回的图层文件不完整");
        var image = files.prepareAiImage(png);
        if (!image.type().equals("image/png")) throw invalid("工作机结果须为 PNG");
        byte[] layers = psd == null ? null : files.prepareGeneratedPsd(psd);
        // 每次回传独立对象键，过期或并发回传都不能覆盖已发布的文件。
        String output = prefix(id) + UUID.randomUUID();
        String imageKey = output + ".png";
        String psdKey = layers == null ? null : output + ".psd";
        try {
            store.put(imageKey,image.bytes(),image.type());
            if (layers != null) store.put(psdKey,layers,"image/vnd.adobe.photoshop");
            finish(id,lease,imageKey,psdKey,null);
        } catch (RuntimeException error) {
            remove(imageKey);
            remove(psdKey);
            throw error;
        }
    }

    public void fail(UUID id, UUID lease) {
        finish(id,lease,null,null,"WORKER_FAILED");
    }

    private void finish(UUID id, UUID lease, String imageKey, String psdKey, String failure) {
        transaction.executeWithoutResult(tx -> {
            String status = failure == null ? "SUCCEEDED" : "FAILED";
            if (db.update("""
                UPDATE ai_image_job SET status=?,image_key=?,psd_key=?,failure=?,finished_at=now(),lease=NULL,lease_until=NULL
                WHERE id=? AND lease=? AND lease_until>now()
                """,status,imageKey,psdKey,failure,id,lease) != 1) throw missing();
            // 工作机没有员工会话，审计记录仅关联任务及请求，不冒充发起人。
            db.update("""
                INSERT INTO business_audit_log(action,resource_type,resource_id,request_id,reason,before_data,after_data)
                VALUES (?,'ai_image_job',?,?,?,'{"status":"RUNNING"}'::jsonb,jsonb_build_object('status',CAST(? AS text)))
                """,failure == null ? "AI_IMAGE_COMPLETE" : "AI_IMAGE_FAILED",id.toString(),
                RequestIdFilter.current(request),"GPU 工作机回传结果",status);
        });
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
