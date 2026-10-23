package com.runshang.ops.race;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.exception.ApiException;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.Map.Entry;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.HashOperations;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.ResponseEntity.BodyBuilder;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 只读播放接口独立校验赛事观看授权，不扩大后台管理权限。 */
@RestController
@RequestMapping("/api/v1/races/{id}/playback")
public class RacePlaybackController {
    private final RaceService races;
    private final StringRedisTemplate redis;
    private final ObjectMapper mapper;
    private final String namespace;

    public RacePlaybackController(
        RaceService races, StringRedisTemplate redis, ObjectMapper mapper, @Value("${spring.session.data.redis.namespace:runshang:session}") String namespace
    ) {
        this.races = races;
        this.redis = redis;
        this.mapper = mapper;
        this.namespace = namespace;
    }

    private String key(UUID id) {
        return this.namespace + ":race-playback:" + id;
    }

    private ResponseEntity<ApiResponse<Object>> result(Object value, HttpServletRequest request) {
        return ((BodyBuilder)ResponseEntity.ok().cacheControl(CacheControl.noStore())).body(ApiResponse.success(value, RequestIdFilter.current(request)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Object>> report(
        @PathVariable UUID id, @AuthenticationPrincipal UserPrincipal user, @Valid @RequestBody RacePlaybackController.Input input, HttpServletRequest request
    ) throws Exception {
        Map<String, Object> race = this.races.detail(id);
        long revision = ((Number)race.get("revision")).longValue();
        if (input.receivedRevision() <= revision && input.appliedRevision() <= input.receivedRevision()) {
            String field = HexFormat.of()
                    .formatHex(MessageDigest.getInstance("SHA-256").digest(request.getSession(false).getId().getBytes(StandardCharsets.UTF_8)))
                + ":"
                + input.screen();
            this.prune(id);
            HashOperations<String, Object, Object> hash = this.redis.opsForHash();
            if (!Boolean.TRUE.equals(hash.hasKey(this.key(id), field)) && hash.size(this.key(id)) >= 64L) {
                throw new ApiException("PLAYBACK_LIMIT", "播放设备过多，请稍后重试", HttpStatus.TOO_MANY_REQUESTS);
            }

            hash.put(this.key(id), field, this.mapper.writeValueAsString(new RacePlaybackController.Report(user.displayName(), System.currentTimeMillis(), input)));
            this.redis.expire(this.key(id), Duration.ofSeconds(60L));
            return this.result(Map.of("serverRevision", revision), request);
        } else {
            throw new ApiException("INVALID_PLAYBACK_REVISION", "播放版本超出当前场次，请刷新核对", HttpStatus.BAD_REQUEST);
        }
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Object>> status(@PathVariable UUID id, HttpServletRequest request) throws Exception {
        Map<String, Object> race = this.races.detail(id);
        if (!Boolean.TRUE.equals(race.get("canManage"))) {
            throw new ApiException("FORBIDDEN", "仅场次管理人员可查看播放设备状态", HttpStatus.FORBIDDEN);
        }

        List<RacePlaybackController.Status> reports = this.prune(id)
            .stream()
            .map(r -> new RacePlaybackController.Status(r.employeeName(), r.reportedAt(), r.playback(), System.currentTimeMillis() - r.reportedAt() <= 15000L))
            .sorted(Comparator.comparingLong(RacePlaybackController.Status::reportedAt).reversed())
            .toList();
        return this.result(Map.of("serverRevision", race.get("revision"), "players", reports), request);
    }

    private List<RacePlaybackController.Report> prune(UUID id) throws Exception {
        ArrayList<RacePlaybackController.Report> reports = new ArrayList<>();

        for (Entry<Object, Object> entry : this.redis.opsForHash().entries(this.key(id)).entrySet()) {
            RacePlaybackController.Report report = (RacePlaybackController.Report)this.mapper
                .readValue(entry.getValue().toString(), RacePlaybackController.Report.class);
            if (System.currentTimeMillis() - report.reportedAt() > 60000L) {
                this.redis.opsForHash().delete(this.key(id), new Object[]{entry.getKey()});
            } else {
                reports.add(report);
            }
        }

        return reports;
    }

    public record Input(
        @Min(0L) long receivedRevision,
        @Min(-1L) long appliedRevision,
        @NotBlank @Pattern(regexp = "STARTING|READY|ERROR|STATIC|CALIBRATION|EMPTY") String state,
        boolean visible,
        boolean fullscreen,
        @NotBlank @Pattern(regexp = "both|left|right") String screen
    ) {
    }

    public record Report(String employeeName, long reportedAt, RacePlaybackController.Input playback) {
    }

    public record Status(String employeeName, long reportedAt, RacePlaybackController.Input playback, boolean online) {
    }
}
