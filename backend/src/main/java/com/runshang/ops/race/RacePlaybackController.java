package com.runshang.ops.race;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** 播放心跳只报告网页状态，不能证明实体 LED 已亮屏；每次读写均复核当前员工与场次权限。 */
@RestController
@RequestMapping("/api/v1/races/{id}/playback")
public class RacePlaybackController {
    public record Input(@Min(0) long receivedRevision,@Min(-1) long appliedRevision,
            @NotBlank @Pattern(regexp="STARTING|READY|ERROR|STATIC|CALIBRATION|EMPTY") String state,
            boolean visible,boolean fullscreen,@NotBlank @Pattern(regexp="both|left|right") String screen,
            @Valid Metrics metrics) {}
    // 只收有界尺寸与缩放信息，不收显示器序列号、系统路径或额外权限，旧播放端可省略该字段。
    public record Metrics(@Min(1) @Max(32768) int viewportWidth,@Min(1) @Max(32768) int viewportHeight,
            @Min(1) @Max(32768) int screenWidth,@Min(1) @Max(32768) int screenHeight,
            @DecimalMin("0.1") @DecimalMax("16") double pixelRatio) {}
    public record Report(String employeeName,long reportedAt,Input playback) {}
    public record Status(String employeeName,long reportedAt,Input playback,boolean online) {}
    private final RaceService races;
    private final StringRedisTemplate redis;
    private final ObjectMapper mapper;
    private final String namespace;
    public RacePlaybackController(RaceService races,StringRedisTemplate redis,ObjectMapper mapper,@Value("${spring.session.data.redis.namespace:runshang:session}") String namespace) {
        this.races=races;this.redis=redis;this.mapper=mapper;this.namespace=namespace;
    }
    private String key(UUID id) { return namespace+":race-playback:"+id; }
    private ResponseEntity<ApiResponse<Object>> result(Object value,HttpServletRequest request) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(value,RequestIdFilter.current(request))); }

    @PostMapping
    public ResponseEntity<ApiResponse<Object>> report(@PathVariable UUID id,@AuthenticationPrincipal UserPrincipal user,@Valid @RequestBody Input input,HttpServletRequest request) throws Exception {
        var race=races.detail(id);long revision=((Number)race.get("revision")).longValue();
        if(input.receivedRevision()>revision || input.appliedRevision()>input.receivedRevision()) throw new ApiException("INVALID_PLAYBACK_REVISION","播放版本超出当前场次，请刷新核对",HttpStatus.BAD_REQUEST);
        // 同一播放电脑的两个独立窗口按屏幕分别报告，防止同一登录会话的 1、3 号屏互相覆盖。
        String field=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(request.getSession(false).getId().getBytes(StandardCharsets.UTF_8)))+":"+input.screen();
        prune(id);
        var hash=redis.opsForHash();
        if(!Boolean.TRUE.equals(hash.hasKey(key(id),field)) && hash.size(key(id))>=64) throw new ApiException("PLAYBACK_LIMIT","播放设备过多，请稍后重试",HttpStatus.TOO_MANY_REQUESTS);
        hash.put(key(id),field,mapper.writeValueAsString(new Report(user.displayName(),System.currentTimeMillis(),input)));
        redis.expire(key(id),Duration.ofSeconds(60));
        return result(Map.of("serverRevision",revision),request);
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Object>> status(@PathVariable UUID id,HttpServletRequest request) throws Exception {
        var race=races.detail(id);
        if(!Boolean.TRUE.equals(race.get("canManage"))) throw new ApiException("FORBIDDEN","仅场次管理人员可查看播放设备状态",HttpStatus.FORBIDDEN);
        var reports=prune(id).stream().map(r->new Status(r.employeeName(),r.reportedAt(),r.playback(),System.currentTimeMillis()-r.reportedAt()<=15000))
            .sorted(Comparator.comparingLong(Status::reportedAt).reversed()).toList();
        return result(Map.of("serverRevision",race.get("revision"),"players",reports),request);
    }
    /** 同一命名空间保存一分钟诊断窗口，十五秒无心跳即标离线；不更改会话有效期策略或绕过撤权。 */
    private List<Report> prune(UUID id) throws Exception {
        var reports=new ArrayList<Report>();
        for(var entry:redis.opsForHash().entries(key(id)).entrySet()) {
            Report report=mapper.readValue(entry.getValue().toString(),Report.class);
            if(System.currentTimeMillis()-report.reportedAt()>60000) redis.opsForHash().delete(key(id),entry.getKey());
            else reports.add(report);
        }
        return reports;
    }
}
