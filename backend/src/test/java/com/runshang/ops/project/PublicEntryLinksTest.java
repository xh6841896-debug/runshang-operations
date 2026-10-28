package com.runshang.ops.project;

import static org.assertj.core.api.Assertions.*;
import com.runshang.ops.common.exception.ApiException;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** 子目录只来自部署配置，允许固定目录而拒绝可改变路由含义或泄漏凭据的地址。 */
class PublicEntryLinksTest {
    @ParameterizedTest
    @ValueSource(strings={"https://h5.vdian.cc/hwpx", "https://h5.vdian.cc/hwpx/"})
    void keepsTheConfiguredDirectory(String base) {
        assertThat(new PublicEntryLinks(base).base()).isEqualTo("https://h5.vdian.cc/hwpx");
    }
    @ParameterizedTest
    @ValueSource(strings={"https://events.example.com", "http://127.0.0.1:5173", "https://events.example.com/"})
    void preservesExistingRootDeployments(String base) {
        assertThat(new PublicEntryLinks(base).base()).isEqualTo(base.replaceAll("/+$", ""));
    }
    @ParameterizedTest
    @ValueSource(strings={"http://106.55.4.200:8080", "https://user:secret@h5.vdian.cc/hwpx/", "https://h5.vdian.cc/hwpx?next=x", "https://h5.vdian.cc/hwpx#x", "https://h5.vdian.cc/hwpx/../other", "https://h5.vdian.cc/hwpx/%2e%2e/other", "https://h5.vdian.cc//other", "https://h5.vdian.cc/hwpx%2fother"})
    void rejectsUnsafeOrPublicHttpAddresses(String base) {
        assertThatThrownBy(() -> new PublicEntryLinks(base).base()).isInstanceOf(ApiException.class);
    }
}
