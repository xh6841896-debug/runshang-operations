package com.runshang.ops.project;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.*;

/** 固定四种评价题型，不接受脚本或自定义计算；实名信息可选，匿名明细照常计入统计。 */
public final class EvaluationRequests {
    private EvaluationRequests() {}
    public record Question(@NotBlank @Pattern(regexp="[A-Za-z][A-Za-z0-9_-]{0,31}") String code,
            @NotBlank @Size(max=200) String title,@NotNull @Pattern(regexp="SCORE|SINGLE|MULTI|TEXT") String type,
            boolean required,@NotNull @Size(max=20) List<@NotBlank @Size(max=100) String> options) {}
    public record Survey(@NotBlank @Size(max=160) String name,@NotNull @Pattern(regexp="ACTIVITY|COURSE|LECTURER") String targetKind,
            UUID agendaId,@NotNull @Size(min=1,max=50) List<@NotNull @Valid Question> questions,boolean enabled,
            @NotNull @PositiveOrZero Long revision,@NotBlank @Size(max=1000) String reason) {}
    public record Response(@NotNull @Size(max=100) String respondentName,@NotNull @Pattern(regexp="[+0-9 -]{0,40}") String phone,UUID rosterId,
            @NotNull @Size(max=50) Map<@NotBlank @Size(max=32) String,@NotNull JsonNode> answers,boolean duplicateAcknowledged,
            @NotBlank @Size(max=1000) String reason) {}
    public record Feedback(@NotNull LocalDate feedbackDate,@NotBlank @Size(max=100) String channel,
            @NotBlank @Size(max=2000) String notes,@NotBlank @Size(max=1000) String reason) {}
}
