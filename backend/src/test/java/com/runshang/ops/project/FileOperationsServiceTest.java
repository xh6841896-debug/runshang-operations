package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.nullable;
import java.util.*;
import java.util.zip.ZipInputStream;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.common.exception.ApiException;
import org.springframework.http.HttpStatus;

/** 仅隔离传输和事务边界，验证真实打包内容及发送前撤权；不连接业务库或扫描器。 */
class FileOperationsServiceTest {
    /** 项目日志是员工可见输出，生命周期审计不能顺带披露内部存储键。 */
    @Test void lifecycleAuditDoesNotExposeStorageKeys() {
        var files=mock(FileCenterService.class);var directory=mock(ProjectDirectory.class);var jdbc=mock(org.springframework.jdbc.core.JdbcTemplate.class);
        var projects=mock(ProjectService.class);var audit=mock(ProjectAudit.class);var actor=mock(com.runshang.ops.identity.security.UserPrincipal.class);
        UUID id=UUID.randomUUID(),project=UUID.randomUUID();when(directory.actor()).thenReturn(actor);when(actor.employeeId()).thenReturn(UUID.randomUUID());
        doReturn(List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("project:read"))).when(actor).getAuthorities();
        when(projects.require(project)).thenReturn(Map.of("id",project));
        when(jdbc.queryForList(anyString(),eq(id))).thenReturn(List.of(Map.of("project_id",project,"filename","说明.pdf","recycle_revision",0L,"object_key","private/internal-key")));
        var operations=new FileOperationsService(files,mock(MaterialFileService.class),mock(ResourceFileService.class),mock(ResourceService.class),projects,directory,jdbc,audit,mock(PlatformTransactionManager.class),mock(com.runshang.ops.project.files.PrivateObjectStore.class));
        operations.recycle("PROJECT",id,new FileOperationsService.Change(0),false);
        var before=org.mockito.ArgumentCaptor.forClass(Object.class);var after=org.mockito.ArgumentCaptor.forClass(Object.class);
        verify(audit).record(eq("FILE_TRASH"),eq("material_file_version"),eq(id),eq(project),anyString(),before.capture(),after.capture());
        assertThat(((Map<?,?>)before.getValue()).containsKey("object_key")).isFalse();
        assertThat(((Map<?,?>)before.getValue()).get("state")).isEqualTo("ACTIVE");assertThat(((Map<?,?>)after.getValue()).get("state")).isEqualTo("RECYCLED");
    }
    @Test void archiveContainsOriginalBytesAndRechecksBeforeReturning() throws Exception {
        var files=mock(FileCenterService.class);var materials=mock(MaterialFileService.class);
        var manager=mock(PlatformTransactionManager.class);
        when(manager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        UUID project=UUID.randomUUID(),material=UUID.randomUUID(),file=UUID.randomUUID();
        var row=Map.<String,Object>of("id",file,"projectId",project,"materialId",material,"source","PROJECT",
                "sizeBytes",3L,"ownerName","测试项目","activityName","项目整体","categoryName","方案","filename","说明.txt");
        when(files.exportEntries(anyString(),anyList(),anyString(),anyString(),nullable(FileCenterService.Filters.class))).thenReturn(List.of(row));
        when(materials.content(project,material,file)).thenReturn(new ResourceFileService.PreviewContent("说明.txt",new byte[]{1,2,3}));
        var operations=new FileOperationsService(files,materials,mock(ResourceFileService.class),mock(ResourceService.class),
                mock(ProjectService.class),mock(ProjectDirectory.class),mock(org.springframework.jdbc.core.JdbcTemplate.class),mock(ProjectAudit.class),manager,mock(com.runshang.ops.project.files.PrivateObjectStore.class));
        var selection=new FileOperationsService.Selection("PROJECT/"+project,List.of(),"");
        var archive=operations.archive(selection);
        try(var zip=new ZipInputStream(archive.getInputStream())) {
            assertThat(zip.getNextEntry().getName()).endsWith("/说明.txt");
            assertThat(zip.readAllBytes()).containsExactly(1,2,3);
            assertThat(zip.getNextEntry()).isNull();
        }
        verify(files).exportEntries("",List.of(file),"PROJECT");
        // 慢读取期间撤权时，不得把已读取的字节作为成功响应交出。
        when(files.exportEntries("",List.of(file),"PROJECT")).thenThrow(new ApiException("SESSION_REVOKED","会话已撤销",HttpStatus.UNAUTHORIZED));
        assertThatThrownBy(()->operations.archive(selection)).isInstanceOf(ApiException.class).hasMessage("会话已撤销");
    }
}
