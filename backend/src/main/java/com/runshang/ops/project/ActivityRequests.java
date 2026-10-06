package com.runshang.ops.project;

import jakarta.validation.constraints.*;
import java.time.OffsetDateTime;
import java.util.Set;
import java.util.UUID;

/** 活动、议程及名单使用固定输入；外部人员只有业务资料，不能提交身份或权限字段。 */
public final class ActivityRequests {
    private ActivityRequests() {}
    public record Activity(@NotBlank @Size(max=160) String name,@NotNull @Pattern(regexp="TRAINING|VISIT|ONLINE|HYBRID") String kind,
            @NotNull OffsetDateTime startsAt,@NotNull OffsetDateTime endsAt,@NotNull @Size(max=100) String region,
            @Min(0) @Max(100000) int capacity,OffsetDateTime rosterDeadline,UUID venueId,
            @NotNull @Size(max=2000) String venueDetails,@NotNull @Size(max=2000) String logistics,
            @NotNull @Size(max=1000) String meetingUrl,@NotNull @PositiveOrZero Long revision,@NotBlank @Size(max=1000) String reason) {}
    public record Agenda(@NotBlank @Size(max=160) String name,@NotNull @Pattern(regexp="CHECKIN|SPEECH|POLICY|COURSE|INTERACTION") String kind,
            @Min(0) @Max(10000) int sortOrder,@NotNull OffsetDateTime startsAt,@NotNull OffsetDateTime endsAt,UUID lecturerId,
            @NotNull @Size(max=2000) String description,@NotNull @PositiveOrZero Long revision,boolean conflictAcknowledged,@NotBlank @Size(max=1000) String reason) {}
    public record Roster(@NotBlank @Size(max=100) String name,@NotNull @Pattern(regexp="[+0-9 -]{0,40}") String phone,
            UUID enterpriseId,@NotNull @Size(max=160) String enterpriseName,@NotNull @Size(max=100) String position,
            @NotNull @Size(max=100) String source,@NotNull @PositiveOrZero Long revision,boolean duplicateAcknowledged,@NotBlank @Size(max=1000) String reason) {}
    public record State(@NotBlank @Size(max=20) String status,@NotNull @PositiveOrZero Long revision,
            @NotNull @Size(max=3000) String result,@NotBlank @Size(max=1000) String reason) {}
    public record Node(@NotBlank @Size(max=100) String name,@NotNull OffsetDateTime occursAt,@NotBlank @Size(max=1000) String reason) {}
    public record Attendance(@NotNull @Size(min=1,max=200) Set<@NotNull UUID> rosterIds,
            @NotNull @Pattern(regexp="PRESENT|LATE|EARLY|LEAVE|ABSENT|MAKEUP") String status,
            boolean confirmed,@NotBlank @Size(max=1000) String reason) {}
}
