package com.runshang.ops.project;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import com.runshang.ops.project.EvaluationRequests.Question;

/** 有限的模板预设，不提供任意表单或脚本；发布与项目快照使用同一结构。 */
public record TemplateDefinition(
        @NotNull @Size(max=6) Set<@NotNull Module> modules,
        @NotNull @Size(max=50) List<@NotNull @Valid Stage> stages,
        @NotNull @Size(max=100) List<@NotNull @Valid PlanItem> milestones,
        @NotNull @Size(max=200) List<@NotNull @Valid PlanItem> tasks,
        @NotNull @Size(max=100) List<@NotNull @Valid Indicator> indicators,
        @NotNull @Size(max=100) List<@NotNull @Valid Material> materials,
        @NotNull @Size(max=30) List<@NotNull @Valid ExecutionType> executionTypes,
        @NotNull ConfirmationRole confirmationRole,
        @Size(max=50) List<@NotNull @Valid Question> evaluationQuestions
) {
    /** 评价题目随模板发布快照保存；老版本无题目时为空，不自动启用评价模块。 */
    public TemplateDefinition {
        if (evaluationQuestions==null) evaluationQuestions=List.of();
    }
    public TemplateDefinition(Set<Module> modules,List<Stage> stages,List<PlanItem> milestones,List<PlanItem> tasks,
            List<Indicator> indicators,List<Material> materials,List<ExecutionType> executionTypes,ConfirmationRole confirmationRole) {
        this(modules,stages,milestones,tasks,indicators,materials,executionTypes,confirmationRole,List.of());
    }
    public enum Module { activities, lecturers, roster, attendance, evaluation, enterpriseService }
    public enum ConfirmationRole { SYSTEM_ADMIN, COMPANY_LEADER, DEPARTMENT_MANAGER }
    public enum ExecutionField { location, result, participants }
    /** 类型直接建项目时只冻结模块与确认职责，不生成模板、版本或计划；通用事项仍可独立使用。 */
    static TemplateDefinition forType(Set<Module> modules, ConfirmationRole confirmationRole) {
        return new TemplateDefinition(modules,List.of(),List.of(),List.of(),List.of(),List.of(),
                List.of(new ExecutionType("通用事项","",Set.of(ExecutionField.location,ExecutionField.result,ExecutionField.participants))),confirmationRole);
    }
    public record Stage(@NotBlank @Pattern(regexp="[A-Z][A-Z0-9_-]{0,31}") String code,
                        @NotBlank @Size(max=100) String name, @NotNull @Size(max=500) String description) {}
    public record PlanItem(@NotBlank @Size(max=160) String name, @NotNull @Size(max=32) String stageCode,
                           @NotNull @Size(max=1000) String description) {}
    public record Indicator(@NotBlank @Size(max=100) String name, @NotBlank @Size(max=30) String unit,
                            @NotNull @DecimalMin("0") @DecimalMax("999999999.999") @Digits(integer=9,fraction=3) BigDecimal target,
                            @NotBlank @Size(max=1000) String calculation) {}
    public record Material(@NotBlank @Size(max=160) String name, boolean required,
                           @NotNull @Size(max=1000) String description,UUID categoryId,
                           @Size(max=100) @Pattern(regexp="[^\\\\/:*?\"<>|\\p{Cntrl}]+") String directoryName) {
        /** 老模板缺少分类和目录时保持可读取，分类明确待补充，不推断业务类别。 */
        public Material(String name,boolean required,String description) { this(name,required,description,null,"项目材料"); }
        public Material { if (directoryName==null || directoryName.isBlank()) directoryName="项目材料"; }
    }
    public record ExecutionType(@NotBlank @Size(max=100) String name, @NotNull @Size(max=500) String description,
                                @NotNull @Size(max=3) Set<@NotNull ExecutionField> fields,
                                @Size(max=100) List<@NotNull @Valid Material> materials) {
        /** 事项材料为可选的固定清单，兼容此前只有补充字段的模板。 */
        public ExecutionType(String name,String description,Set<ExecutionField> fields) { this(name,description,fields,List.of()); }
        public ExecutionType { if (materials==null) materials=List.of(); }
    }
}
