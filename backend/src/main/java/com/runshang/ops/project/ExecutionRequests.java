package com.runshang.ops.project;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;

/** 通用执行输入白名单；成员进度使用独立 DTO，不能夹带改派、名称或计划字段。 */
public final class ExecutionRequests {
    private ExecutionRequests() {}
    public enum Kind { STAGE, MILESTONE, TASK, EXECUTION, ISSUE }
    public enum State { NOT_STARTED, IN_PROGRESS, COMPLETED, BLOCKED, CANCELLED }
    public enum Priority { LOW, NORMAL, HIGH }
    public enum Action { SUBMIT, CONFIRM, RETURN, WITHDRAW, CANCEL, REOPEN }
    public record Transition(@NotNull @Min(0) Long revision, @NotNull Action action, UUID confirmerId,
                             @Size(max=1000) String reason) {}
    public record Work(@NotNull @Min(0) Long revision, @NotNull Kind kind,
                       @NotBlank @Size(max=160) String name, @NotNull @Size(max=3000) String description,
                       UUID stageId, UUID executionId, @NotNull @Size(max=100) String executionType,
                       UUID ownerId, @NotNull @Size(max=50) Set<@NotNull UUID> collaborators,
                       LocalDate startDate, LocalDate dueDate, @NotNull Priority priority,
                       @NotNull @Size(max=500) String location, @NotNull @Size(max=1000) String participants,
                       // 活动和材料限本项目；企业使用共享主档，服务端记录项目使用快照。
                       UUID activityId, UUID enterpriseId, UUID materialId,
                       @Size(max=1000) String reason) {}
    public record Progress(@NotNull @Min(0) Long revision, @NotNull State status,
                           @Min(0) @Max(100) int progress, @Size(max=3000) String result,
                           @Size(max=1000) String reason) {
        /** 结果为选填文本，省略和空串保持同一含义，不影响状态、进度和审计校验。 */
        public Progress { if (result==null) result=""; }
    }
    public record Indicator(@NotNull @Min(0) Long revision, @NotBlank @Size(max=100) String name,
                            @NotBlank @Size(max=30) String unit,
                            @NotNull @DecimalMin("0") @Digits(integer=9,fraction=3) BigDecimal target,
                            @NotNull @DecimalMin("0") @Digits(integer=9,fraction=3) BigDecimal actual,
                            @NotBlank @Size(max=1000) String calculation,
                            @NotNull @Size(max=3000) String explanation,
                            @Size(max=1000) String reason) {}
    public record Log(@NotBlank @Size(max=3000) String content) {}
    /** 成员只提交问题描述，不能夹带负责人、状态、进度或计划分配字段。 */
    public record IssueReport(@NotBlank @Size(max=160) String name,@NotBlank @Size(max=3000) String description) {}
}
