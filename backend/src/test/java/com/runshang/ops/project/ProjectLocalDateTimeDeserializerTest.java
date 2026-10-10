package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;

/** 验证真实请求 DTO 的分钟精度和旧日期兼容，防止界面选择后时间被后端默默丢失。 */
class ProjectLocalDateTimeDeserializerTest {
    private final ObjectMapper mapper=new ObjectMapper();
    @Test void keepsMinuteAndAcceptsLegacyDateWithoutGuessingTimezone() throws Exception {
        var input=mapper.readValue("{\"name\":\"分钟测试\",\"startDate\":\"2026-10-10T09:35\",\"endDate\":\"2026-10-11\"}",ProjectRequests.Details.class);
        assertThat(input.startDate()).isEqualTo(LocalDateTime.of(2026,10,10,9,35));
        assertThat(input.endDate()).isEqualTo(LocalDateTime.of(2026,10,11,0,0));
    }
    @Test void rejectsInvalidDateSecondsAndOffsetsRatherThanTruncating() {
        for (String value:java.util.List.of("2026-02-30","2026-10-10T09:35:59","2026-10-10T09:35+08:00","2026-10-10T25:00"))
            assertThatThrownBy(() -> mapper.readValue("{\"name\":\"无效时间\",\"startDate\":\""+value+"\"}",ProjectRequests.Details.class))
                .isInstanceOf(com.fasterxml.jackson.databind.exc.InvalidFormatException.class);
    }
    @Test void optionalDatesRemainAbsent() throws Exception {
        var input=mapper.readValue("{\"name\":\"不设周期\",\"startDate\":null}",ProjectRequests.Details.class);
        assertThat(input.startDate()).isNull(); assertThat(input.endDate()).isNull();
    }
}
