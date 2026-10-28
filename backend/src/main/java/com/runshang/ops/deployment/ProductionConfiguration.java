package com.runshang.ops.deployment;

import com.runshang.ops.identity.config.SecurityProperties;
import com.runshang.ops.project.files.FileProperties;
import com.runshang.ops.project.files.FileSafety;
import java.net.URI;
import java.util.Arrays;
import java.util.HashSet;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/** 正式配置不完整时启动失败，防止误用试用配置、迁移权限或未批准文件服务向公网提供业务。 */
@Component
@Profile("production")
public final class ProductionConfiguration {
    public ProductionConfiguration(Environment env,SecurityProperties security,FileProperties fileConfig,FileSafety files) {
        if(Arrays.asList(env.getActiveProfiles()).contains("local")) fail("正式环境不能同时启用 local");
        if(!env.getProperty("server.servlet.session.cookie.secure",Boolean.class,true)) fail("正式Cookie必须启用Secure");
        if(env.getProperty("spring.flyway.enabled",Boolean.class,true)) fail("正式迁移必须在独立任务中完成");
        if(env.getProperty("app.bootstrap-admin.enabled",Boolean.class,false)) fail("正式应用不得开启开发管理员引导");
        if(!"runshang_app".equals(env.getProperty("spring.datasource.username"))) fail("正式业务必须使用受限运行账号");
        if(security.trustedProxies()==null || security.trustedProxies().isEmpty()) fail("未指定固定可信代理");
        // 后台与公众号 H5 可分别使用一个域名；最多两个明确 HTTPS 来源，仍拒绝通配、重复和带路径配置。
        if(security.allowedOrigins()==null || security.allowedOrigins().isEmpty() || security.allowedOrigins().size()>2
            || new HashSet<>(security.allowedOrigins()).size()!=security.allowedOrigins().size()
            || security.allowedOrigins().stream().anyMatch(origin->!httpsOrigin(origin))) fail("正式入口必须为一至两个明确且不重复的HTTPS来源");
        // 文件服务可由部署明确关闭；启用后仍须完整审批和扫描配置，关闭不放宽其他正式安全边界。
        if(fileConfig.enabled() && !files.available()) fail("文件策略、私有存储审批或扫描配置不完整");
    }
    /** 只允许服务根地址，不接受通配、用户信息或带路径的来源，拒绝明显的示例域名。 */
    private static boolean httpsOrigin(String value) {
        try {
            var uri=URI.create(value);
            return "https".equals(uri.getScheme()) && uri.getHost()!=null && !uri.getHost().endsWith(".example.com")
                    && uri.getUserInfo()==null && uri.getQuery()==null && uri.getFragment()==null
                    && (uri.getPath().isEmpty() || uri.getPath().equals("/"));
        } catch(IllegalArgumentException e) {return false;}
    }
    private static void fail(String message) {throw new IllegalStateException(message);}
}
