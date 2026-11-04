package com.runshang.ops.project;

import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.UUID;

/** 材料元数据输入不接受文件状态，完成状态只能由安全文件流程产生。 */
public final class MaterialRequests {
    private MaterialRequests() {}
    public record Category(@NotBlank @Size(max=100) String name,
            @NotNull @Size(max=1000) String description,
            @NotNull @Pattern(regexp="ACTIVE|DISABLED") String status,
            @PositiveOrZero Long revision,@Size(max=1000) String reason) {}
    public record Item(@NotBlank @Size(max=160) String name,
            @NotNull @Size(max=1000) String description,boolean required,UUID categoryId,
            UUID workId,UUID ownerId,LocalDate dueDate,UUID activityId,UUID serviceId,
            @NotBlank @Size(max=100) @Pattern(regexp="[^\\\\/:*?\"<>|\\p{Cntrl}]+") String directoryName,
            @PositiveOrZero Long revision,@Size(max=1000) String reason,UUID customModuleId) {}
}
