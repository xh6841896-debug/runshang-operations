package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.project.files.FileSafety;
import com.runshang.ops.project.files.PrivateObjectStore;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

/** 只替代数据库和外部服务边界，暂停、配置和额度的不同原因应直接呈现给员工，不发起云端任务。 */
class VenueRenderAvailabilityTest {
    private final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    private final VenueRenderClient client=mock(VenueRenderClient.class);
    private final FileSafety safety=mock(FileSafety.class);

    private VenueRenderService service(int limit) {
        return new VenueRenderService(jdbc,new ObjectMapper(),mock(VenueLayoutService.class),
                mock(ProjectDirectory.class),mock(ProjectAudit.class),client,safety,mock(PrivateObjectStore.class),limit);
    }

    @Test void pausedBudgetIsVisibleWithoutCallingCloudOrDatabase() {
        var status=service(0).availability();
        assertThat(status.available()).isFalse();assertThat(status.message()).contains("已暂停");
        verifyNoInteractions(client,safety,jdbc);
    }

    @Test void configurationAndFileServiceFailuresHaveSpecificReasons() {
        assertThat(service(1).availability().message()).contains("尚未配置");
        when(client.available()).thenReturn(true);
        assertThat(service(1).availability().message()).contains("文件安全服务");
        verifyNoInteractions(jdbc);
    }

    @Test void exhaustedQuotaIsReportedAndReadyQuotaAllowsSubmission() {
        when(client.available()).thenReturn(true);when(safety.available()).thenReturn(true);
        when(jdbc.queryForObject("SELECT count(*) FROM venue_render_job",Long.class)).thenReturn(1L,0L);
        assertThat(service(1).availability().message()).contains("额度已用完");
        assertThat(service(1).availability().available()).isTrue();
    }
}
