package com.runshang.ops.project;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.deser.std.StdDeserializer;
import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;

/** 项目周期按业务本地时间保存到分钟；兼容旧客户端日期，拒绝不明确的时区或隐式秒数截断。 */
public final class ProjectLocalDateTimeDeserializer extends StdDeserializer<LocalDateTime> {
    public ProjectLocalDateTimeDeserializer() { super(LocalDateTime.class); }
    @Override public LocalDateTime deserialize(JsonParser parser,DeserializationContext context) throws IOException {
        String value=parser.getValueAsString();
        try {
            if (value!=null && value.matches("\\d{4}-\\d{2}-\\d{2}")) return LocalDate.parse(value).atStartOfDay();
            if (value!=null && value.matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}")) return LocalDateTime.parse(value);
        } catch (DateTimeParseException invalid) { /* 统一交给 Jackson 生成安全的输入校验异常，不回退或猜测时间。 */ }
        return (LocalDateTime)context.handleWeirdStringValue(LocalDateTime.class,value,"项目时间格式须为 yyyy-MM-dd'T'HH:mm 或 yyyy-MM-dd");
    }
}
