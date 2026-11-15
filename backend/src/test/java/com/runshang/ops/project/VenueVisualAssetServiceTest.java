package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.AdditionalMatchers.aryEq;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.identity.management.ProjectDirectory;
import com.runshang.ops.identity.security.UserPrincipal;
import com.runshang.ops.project.files.FileSafety;
import com.runshang.ops.project.files.PrivateObjectStore;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

/** 替代数据库/扫描/存储边界，验证越权先拒绝、图片失败不发布、快照只携带授权的不可变字节。 */
class VenueVisualAssetServiceTest {
    private final JdbcTemplate jdbc=mock(JdbcTemplate.class);private final VenueLayoutService layouts=mock(VenueLayoutService.class);
    private final ProjectDirectory directory=mock(ProjectDirectory.class);private final FileSafety safety=mock(FileSafety.class);private final PrivateObjectStore store=mock(PrivateObjectStore.class);
    private final PlatformTransactionManager manager=mock(PlatformTransactionManager.class);private final UUID venue=UUID.randomUUID(),project=UUID.randomUUID(),activity=UUID.randomUUID(),id=UUID.randomUUID();
    private VenueVisualAssetService service(){when(manager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());return new VenueVisualAssetService(jdbc,layouts,directory,safety,store,mock(ProjectAudit.class),manager);}
    @Test void authorizationAndScanningPrecedeObjectPublication(){
        var image=new MockMultipartFile("image","visual.png","image/png",new byte[]{1});
        doThrow(new org.springframework.security.access.AccessDeniedException("denied")).when(layouts).authorizeModelAnalysis(venue,project,activity);
        assertThatThrownBy(()->service().upload(venue,project,activity,image)).isInstanceOf(org.springframework.security.access.AccessDeniedException.class);verifyNoInteractions(safety,store,jdbc);
        reset(layouts);when(safety.prepareVenueVisual(image)).thenThrow(new IllegalStateException("scan unavailable"));
        assertThatThrownBy(()->service().upload(venue,project,activity,image)).hasMessageContaining("scan");verifyNoInteractions(store,jdbc);
    }
    @Test void unauthorizedAssetCannotBePublishedOrReadFromStorage()throws Exception{
        var doc=new ObjectMapper().readTree("{\"objects\":[{\"visual\":{\"assetId\":\""+id+"\"}}]}");
        assertThatThrownBy(()->VenueVisualAssetService.requireReferences(jdbc,doc,venue,project,activity)).hasMessageContaining("不属于");
        assertThatThrownBy(()->service().preview(venue,null,null,id)).hasMessageContaining("不属于");verifyNoInteractions(store);
        verify(jdbc,times(2)).queryForList(contains("project_id IS NULL OR (project_id=? AND activity_id=?)"),eq(id),eq(venue),nullable(UUID.class),nullable(UUID.class));
    }
    @Test void snapshotCopiesAuthorizedImageBytesAndRechecksWriteAccess()throws Exception{
        var scene=(com.fasterxml.jackson.databind.node.ObjectNode)new ObjectMapper().readTree("{\"document\":{\"objects\":[{\"type\":\"SCREEN\",\"visual\":{\"assetId\":\""+id+"\",\"fit\":\"contain\",\"brightness\":1}}]}}");
        when(jdbc.queryForList(anyString(),eq(id),eq(venue),eq(project),eq(activity))).thenReturn(List.of(Map.of("object_key","private/visual","content_type","image/png","size_bytes",3)));
        when(store.read("private/visual",VenueVisualImage.MAX_UPLOAD_BYTES)).thenReturn(new byte[]{1,2,3});service().attach(scene,venue,project,activity);
        var visual=scene.path("document").path("objects").get(0).path("visual");assertThat(visual.has("assetId")).isFalse();assertThat(visual.path("image").asText()).isEqualTo("AQID");assertThat(scene.toString()).doesNotContain("private/visual");verify(layouts).authorizeModelAnalysis(venue,project,activity);
    }
    @Test void uploadsRetainOnlyPrivateObjectReferences(){
        var image=new MockMultipartFile("image","visual.png","image/png",new byte[]{1,2,3});when(safety.prepareVenueVisual(image)).thenReturn(new FileSafety.CleanFile("visual.png","image/png",new byte[]{1,2,3}));
        var actor=mock(UserPrincipal.class);when(actor.employeeId()).thenReturn(UUID.randomUUID());when(directory.actor()).thenReturn(actor);
        assertThat(service().upload(venue,project,activity,image).get("url")).isEqualTo("data:image/png;base64,AQID");
        verify(layouts,times(2)).authorizeModelAnalysis(venue,project,activity);verify(store).put(startsWith("resources/venue-visuals/"),aryEq(new byte[]{1,2,3}),eq("image/png"));
    }
    @Test void sameScopedContentReusesAssetAndRemovesUnusedObject(){
        var image=new MockMultipartFile("image","visual.png","image/png",new byte[]{1,2,3});when(safety.prepareVenueVisual(image)).thenReturn(new FileSafety.CleanFile("visual.png","image/png",new byte[]{1,2,3}));
        when(jdbc.queryForList(contains("content_sha256=?"),eq(venue),eq(project),eq(activity),anyString())).thenReturn(List.of(Map.of("id",id)));
        assertThat(service().upload(venue,project,activity,image).get("id")).isEqualTo(id);
        verify(store).remove(startsWith("resources/venue-visuals/"));verify(jdbc).update("UPDATE venue_visual_asset SET last_used_at=now() WHERE id=?",id);
    }
    /** 30MB原图进入既有扫描边界，超限在读取和对象发布前拒绝。 */
    @Test void thirtyMegabyteInputReachesSafetyAndLargerInputIsRejected(){
        var image=mock(org.springframework.web.multipart.MultipartFile.class);when(image.getContentType()).thenReturn("image/png");
        when(image.getSize()).thenReturn((long)VenueVisualImage.MAX_UPLOAD_BYTES);
        when(safety.prepareVenueVisual(image)).thenThrow(new IllegalStateException("scanner reached"));
        assertThatThrownBy(()->service().upload(venue,project,activity,image)).hasMessage("scanner reached");
        reset(safety);when(image.getSize()).thenReturn((long)VenueVisualImage.MAX_UPLOAD_BYTES+1);
        assertThatThrownBy(()->service().upload(venue,project,activity,image)).hasMessageContaining("30MB");verifyNoInteractions(safety,store);
    }

    /** 编码期间撤销读取范围，最终响应必须拒绝，不能返回已经生成的私有预览。 */
    @Test void previewRechecksAccessAfterImageEncoding(){
        when(jdbc.queryForList(anyString(),eq(id),eq(venue),nullable(UUID.class),nullable(UUID.class))).thenReturn(List.of(Map.of("object_key","private/visual","content_type","image/png")));
        when(store.read("private/visual",VenueVisualImage.MAX_UPLOAD_BYTES)).thenReturn(new byte[]{1,2,3});
        try(var images=mockStatic(VenueVisualImage.class)){
            images.when(()->VenueVisualImage.fit(any(byte[].class),eq("image/png"),eq(VenueVisualImage.PREVIEW_BYTES))).thenAnswer(call->{
                doThrow(new org.springframework.security.access.AccessDeniedException("revoked after encoding")).when(layouts).get(venue);
                return new VenueVisualImage.Image(new byte[]{1,2,3},"image/png");
            });
            assertThatThrownBy(()->service().preview(venue,null,null,id)).hasMessageContaining("revoked after encoding");
        }
    }
    /** 上传编码完成后仍由原写事务复核身份；撤权时未引用对象必须清理。 */
    @Test void uploadEncodingPrecedesFinalWriteAuthorization(){
        var image=new MockMultipartFile("image","visual.png","image/png",new byte[]{1,2,3});when(safety.prepareVenueVisual(image)).thenReturn(new FileSafety.CleanFile("visual.png","image/png",new byte[]{1,2,3}));
        try(var images=mockStatic(VenueVisualImage.class)){
            images.when(()->VenueVisualImage.fit(any(byte[].class),eq("image/png"),eq(VenueVisualImage.PREVIEW_BYTES))).thenAnswer(call->{
                doThrow(new org.springframework.security.access.AccessDeniedException("revoked after encoding")).when(layouts).authorizeModelAnalysis(venue,project,activity);
                return new VenueVisualImage.Image(new byte[]{1,2,3},"image/png");
            });
            assertThatThrownBy(()->service().upload(venue,project,activity,image)).hasMessageContaining("revoked after encoding");verify(store).remove(startsWith("resources/venue-visuals/"));verifyNoInteractions(jdbc);
        }
    }

}
