package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.identity.security.UserPrincipal;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

/** 场地草稿沿用正式编辑范围，普通表单的64KiB限制不因新编辑器而放宽。 */
class VenueDraftTest {
    @Test void draftReadsRecheckVenueAndActivityWriteScope(){
        var jdbc=mock(JdbcTemplate.class);var layouts=mock(VenueLayoutService.class);var directory=mock(ProjectDirectory.class);var actor=mock(UserPrincipal.class);when(directory.actor()).thenReturn(actor);when(actor.employeeId()).thenReturn(UUID.randomUUID());
        var service=new FormDraftService(jdbc,new ObjectMapper(),directory,mock(ProjectService.class),layouts);var venue=UUID.randomUUID();var project=UUID.randomUUID();var activity=UUID.randomUUID();
        service.get("venue-layout:"+venue);service.get("venue-layout:"+venue+":"+project+":"+activity);
        verify(layouts).authorizeModelAnalysis(venue,null,null);verify(layouts).authorizeModelAnalysis(venue,project,activity);
        doThrow(new org.springframework.security.access.AccessDeniedException("denied")).when(layouts).authorizeModelAnalysis(venue,project,activity);
        clearInvocations(jdbc);assertThatThrownBy(()->service.get("venue-layout:"+venue+":"+project+":"+activity)).isInstanceOf(org.springframework.security.access.AccessDeniedException.class);verifyNoInteractions(jdbc);
    }
    @Test void ordinaryFormsKeepTheirExistingPayloadLimit(){
        var content=new ObjectMapper().createObjectNode().put("value","x".repeat(65537));
        assertThatThrownBy(()->FormDraftService.validateContent(content)).hasMessageContaining("过长");
    }
}
