package com.runshang.ops.project;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import java.time.LocalDateTime;
import java.util.UUID;
import com.runshang.ops.project.TemplateDefinition.Module;

/** 写接口采用白名单字段；操作原因选填，状态、发布版与审计操作者仍不能由客户端覆盖；编号仅在新建时允许输入。 */
public final class ProjectRequests {
    private ProjectRequests() {}
    public record TypeInput(@Pattern(regexp="(?:[A-Z][A-Z0-9_-]{0,63})?") String code,
            @NotBlank @Size(max=100) String name, @NotNull @Size(max=1000) String description,
            @NotNull @Pattern(regexp="ACTIVE|DISABLED") String status, @Min(0) @Max(99999) int sortOrder,
            @PositiveOrZero Long revision, @Size(max=1000) String reason,
            @Size(max=6) java.util.Set<@NotNull Module> modules,
            TemplateDefinition.ConfirmationRole confirmationRole,
            @Size(max=20) java.util.List<@NotNull @Valid CustomMaterialModule> customModules) {}
    public record TemplateInput(@NotNull UUID typeId,
            @NotBlank @Pattern(regexp="[A-Z][A-Z0-9_-]{0,63}") String code,
            @NotBlank @Size(max=100) String name, @NotNull @Size(max=1000) String description,
            @NotNull @Pattern(regexp="ACTIVE|DISABLED") String status,
            @NotNull @Valid TemplateDefinition definition, @PositiveOrZero Long revision,
            @Size(max=1000) String reason) {}
    public record RevisionInput(@NotNull @PositiveOrZero Long revision, @Size(max=1000) String reason) {}
    /** 新建只要求名称；缺省组织归属由服务端根据已认证员工确定，选填文本统一存为空串。 */
    public record Details(@NotBlank @Size(max=160) String name, UUID departmentId, UUID managerId,
            @Size(max=200) String serviceUnit, @Size(max=100) String region,
            @Size(max=500) String targetAudience, @Size(max=3000) String objective,
            @JsonDeserialize(using=ProjectLocalDateTimeDeserializer.class) LocalDateTime startDate,
            @JsonDeserialize(using=ProjectLocalDateTimeDeserializer.class) LocalDateTime endDate) {}
    public record CreateInput(@NotNull UUID typeId, UUID templateVersionId,
            @NotNull @Valid Details details, @Size(max=1000) String reason,
            @Size(max=64) String code) {}
    public record UpdateInput(@NotNull @Valid Details details, @NotNull @PositiveOrZero Long revision,
            @Size(max=1000) String reason, boolean transferAssignments) {}
    /** 人员移出与待办转交同事务执行，接收人不能由通用修订接口顺带改写。 */
    public record MemberRemovalInput(@NotNull @PositiveOrZero Long revision,@Size(max=1000) String reason,UUID handoverTo) {}
    public record MemberInput(@NotNull UUID employeeId, @NotNull @Pattern(regexp="MANAGER|MEMBER") String responsibility,
            @Size(max=500) String duties, @NotNull @PositiveOrZero Long revision,
            @Size(max=1000) String reason) {}
    /** 批量添加采用同一版本号与职责；全部员工通过校验后才写入，避免部分授权成功。 */
    public record MembersInput(@NotNull @Size(min=1,max=200) java.util.List<@NotNull UUID> employeeIds,
            @NotNull @Pattern(regexp="MANAGER|MEMBER") String responsibility, @Size(max=500) String duties,
            @NotNull @PositiveOrZero Long revision, @Size(max=1000) String reason) {}
    /** 确认人资格由项目冻结角色及实时员工目录决定，不能通过客户端指定角色绕过。 */
    public record ConfirmerInput(@NotNull UUID employeeId,@NotNull @PositiveOrZero Long revision,
            @Size(max=1000) String reason) {}
}
