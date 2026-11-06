package com.runshang.ops.project;

import jakarta.validation.constraints.*;
import jakarta.validation.Valid;
import java.time.OffsetDateTime;
import java.util.Set;
import java.util.UUID;

/** 活动、议程及名单使用固定输入；外部人员只有业务资料，不能提交身份或权限字段。 */
public final class ActivityRequests {
    private ActivityRequests() {}
    /** 活动内容与举办方式独立；空容量表示不限，旧接口的固定类型仍可正确推导线上方式。 */
    public record Activity(@NotBlank @Size(max=160) String name,@Size(max=100) String kind,
            // 活动地区属于创建与编辑的必填资料，服务端也拒绝空白，不能只依靠页面红星。
            @NotNull OffsetDateTime startsAt,@NotNull OffsetDateTime endsAt,@NotBlank(message="请选择地区") @Size(max=100) String region,
            @Min(0) @Max(100000) Integer capacity,OffsetDateTime rosterDeadline,UUID venueId,
            @Size(max=2000) String venueDetails,@Size(max=2000) String logistics,
            @Size(max=1000) String meetingUrl,@NotNull @PositiveOrZero Long revision,@Size(max=1000) String reason,
            @Pattern(regexp="OFFLINE|ONLINE|HYBRID") String deliveryMode) {
        public Activity {
            if (deliveryMode==null) deliveryMode=Set.of("ONLINE","HYBRID").contains(kind==null?"":kind)?kind:"OFFLINE";
            kind=switch(kind==null?"":kind.trim()) { case "TRAINING" -> "集中培训"; case "VISIT" -> "上门辅导"; case "ONLINE","HYBRID" -> "培训"; case "" -> "其他活动"; default -> kind.trim(); };
            region=region==null?"":region; venueDetails=venueDetails==null?"":venueDetails;
            logistics=logistics==null?"":logistics; meetingUrl=meetingUrl==null?"":meetingUrl;
        }
        public Activity(String name,String kind,OffsetDateTime startsAt,OffsetDateTime endsAt,String region,Integer capacity,OffsetDateTime rosterDeadline,UUID venueId,String venueDetails,String logistics,String meetingUrl,Long revision,String reason) {
            this(name,kind,startsAt,endsAt,region,capacity,rosterDeadline,venueId,venueDetails,logistics,meetingUrl,revision,reason,null);
        }
    }
    public record Agenda(@NotBlank @Size(max=160) String name,@NotBlank @Size(max=100) String kind,
            @Min(0) @Max(10000) int sortOrder,@NotNull OffsetDateTime startsAt,@NotNull OffsetDateTime endsAt,UUID lecturerId,
            @Size(max=2000) String description,@NotNull @PositiveOrZero Long revision,boolean conflictAcknowledged,@Size(max=1000) String reason) {
        // 自定义文字只改变议程分类；讲师排期和聘请依据仍以明确的讲师关联执行。
        public Agenda { kind=kind==null?null:kind.trim(); description=description==null?"":description; }
    }
    /** 整批议程携带活动及每条原修订号；数组顺序就是显示顺序，不接受跨场次记录。 */
    public record AgendaItem(UUID id,@NotNull @Valid Agenda value) {}
    public record AgendaBatch(@NotNull @PositiveOrZero Long activityRevision,
            @NotNull @Size(min=1,max=1000) java.util.List<@NotNull @Valid AgendaItem> items) {}
    public record Roster(@NotBlank @Size(max=100) String name,@NotNull @Pattern(regexp="[+0-9 -]{0,40}") String phone,
            UUID enterpriseId,@NotNull @Size(max=160) String enterpriseName,@NotNull @Size(max=100) String position,
            @NotNull @Size(max=100) String source,@NotNull @PositiveOrZero Long revision,boolean duplicateAcknowledged,@Size(max=1000) String reason) {}
    public record State(@NotBlank @Size(max=20) String status,@NotNull @PositiveOrZero Long revision,
            @Size(max=3000) String result,@Size(max=1000) String reason) {
        public State { result=result==null?"":result; }
    }
    public record Node(@NotBlank @Size(max=100) String name,@NotNull OffsetDateTime occursAt,@Size(max=1000) String reason) {}
    public record Attendance(@NotNull @Size(min=1,max=200) Set<@NotNull UUID> rosterIds,
            @NotNull @Pattern(regexp="PRESENT|LATE|EARLY|LEAVE|ABSENT|MAKEUP") String status,
            boolean confirmed,@Size(max=1000) String reason) {}
}
