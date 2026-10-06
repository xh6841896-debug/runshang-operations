package com.runshang.ops.project;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.UUID;

/** 写接口采用白名单字段，状态、项目编号、发布版与审计操作者不能由客户端任意覆盖。 */
public final class ProjectRequests {
    private ProjectRequests() {}
    public record TypeInput(@NotBlank @Pattern(regexp="[A-Z][A-Z0-9_-]{0,63}") String code,
            @NotBlank @Size(max=100) String name, @NotNull @Size(max=1000) String description,
            @NotNull @Pattern(regexp="ACTIVE|DISABLED") String status, @Min(0) @Max(99999) int sortOrder,
            @PositiveOrZero Long revision, @NotBlank @Size(max=1000) String reason) {}
    public record TemplateInput(@NotNull UUID typeId,
            @NotBlank @Pattern(regexp="[A-Z][A-Z0-9_-]{0,63}") String code,
            @NotBlank @Size(max=100) String name, @NotNull @Size(max=1000) String description,
            @NotNull @Pattern(regexp="ACTIVE|DISABLED") String status,
            @NotNull @Valid TemplateDefinition definition, @PositiveOrZero Long revision,
            @NotBlank @Size(max=1000) String reason) {}
    public record RevisionInput(@NotNull @PositiveOrZero Long revision, @NotBlank @Size(max=1000) String reason) {}
    public record Details(@NotBlank @Size(max=160) String name, @NotNull UUID departmentId, @NotNull UUID managerId,
            @NotNull @Size(max=200) String serviceUnit, @NotNull @Size(max=100) String region,
            @NotNull @Size(max=500) String targetAudience, @NotNull @Size(max=3000) String objective,
            LocalDate startDate, LocalDate endDate) {}
    public record CreateInput(@NotNull UUID typeId, @NotNull UUID templateVersionId,
            @NotNull @Valid Details details, @NotBlank @Size(max=1000) String reason) {}
    public record UpdateInput(@NotNull @Valid Details details, @NotNull @PositiveOrZero Long revision,
            @NotBlank @Size(max=1000) String reason) {}
    public record MemberInput(@NotNull UUID employeeId, @NotNull @Pattern(regexp="MANAGER|MEMBER") String responsibility,
            @NotNull @Size(max=500) String duties, @NotNull @PositiveOrZero Long revision,
            @NotBlank @Size(max=1000) String reason) {}
}
