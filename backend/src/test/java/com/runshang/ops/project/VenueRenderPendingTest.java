package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** 暂存保留已收费响应及FC请求编号，任务隔离且不覆盖旧图；不使用真实密钥或收费服务。 */
class VenueRenderPendingTest {
    @TempDir Path directory;
    @Test void keepsReturnedImageUntilSuccessfulProcessingAndNeverOverwrites() throws Exception {
        var pending=new VenueRenderPending(new ObjectMapper(),directory.toString());var id=UUID.randomUUID();var other=UUID.randomUUID();
        var result=new VenueRenderClient.Result(new byte[]{1,2,3},Map.of("x-fc-request-id","test-request"));
        pending.checkReady();pending.save(id,result);assertThat(pending.has(id)).isTrue();assertThat(pending.has(other)).isFalse();
        assertThat(pending.read(id).png()).containsExactly(1,2,3);assertThat(pending.read(id).metadata()).containsEntry("x-fc-request-id","test-request");
        assertThatThrownBy(()->pending.save(id,result)).isInstanceOf(FileAlreadyExistsException.class);
        pending.remove(other);assertThat(pending.has(id)).isTrue();pending.remove(id);assertThat(pending.has(id)).isFalse();
    }
    @Test void invalidConfiguredDirectoryFailsBeforePaidRequestAndLegacyDeploymentStaysOptional() throws Exception {
        var pending=new VenueRenderPending(new ObjectMapper(),directory.resolve("missing").toString());
        assertThatThrownBy(pending::checkReady).isInstanceOf(java.io.IOException.class);
        var disabled=new VenueRenderPending(new ObjectMapper(),"");disabled.checkReady();assertThat(disabled.read(UUID.randomUUID())).isNull();
    }
}
