package com.runshang.ops.identity.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.security.EmployeeUserDetailsService;
import com.runshang.ops.identity.security.SessionSecurityFilter;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.session.web.http.CookieSerializer;
import org.springframework.session.web.http.DefaultCookieSerializer;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
@EnableMethodSecurity
/**
 * 集中声明密码校验、服务端会话、CSRF、CORS 和接口授权规则。
 * 默认要求员工认证；外部报名、绑定、签到只开放指定方法，分别由活动凭证及已验证微信再次授权。
 */
public class SecurityConfiguration {

    /** 显式保持会话 Cookie 安全契约，避免 Boot 4 在嵌入式与 Servlet 测试上下文中采用不同默认值。 */
    @Bean
    CookieSerializer sessionCookieSerializer(
            @Value("${server.servlet.session.cookie.name:RUNSHANG_SESSION}") String name,
            @Value("${server.servlet.session.cookie.secure:true}") boolean secureCookie) {
        DefaultCookieSerializer serializer = new DefaultCookieSerializer();
        serializer.setCookieName(name);
        serializer.setCookiePath("/");
        serializer.setUseHttpOnlyCookie(true);
        serializer.setUseSecureCookie(secureCookie);
        serializer.setSameSite("Lax");
        return serializer;
    }

    /** 使用带算法前缀的委托编码器，当前密码可升级算法而无需一次性重置。 */
    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    /** 数据库账号认证提供器；统一隐藏“账号不存在”和“密码错误”的差异。 */
    @Bean
    DaoAuthenticationProvider authenticationProvider(
            EmployeeUserDetailsService userDetailsService,
            PasswordEncoder passwordEncoder
    ) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(userDetailsService);
        provider.setPasswordEncoder(passwordEncoder);
        provider.setHideUserNotFoundExceptions(true);
        return provider;
    }

    @Bean
    AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }

    /** 将认证上下文保存在 Spring Session 中，底层由 Redis 持久化。 */
    @Bean
    SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    SessionSecurityFilter sessionSecurityFilter(
            com.runshang.ops.identity.repository.EmployeeRepository employees,
            ObjectMapper objectMapper
    ) {
        return new SessionSecurityFilter(employees, objectMapper);
    }

    /** 禁止 Servlet 容器自动注册，确保过滤器只在 Spring Security 链的指定位置执行一次。 */
    @Bean
    FilterRegistrationBean<SessionSecurityFilter> sessionSecurityFilterRegistration(SessionSecurityFilter filter) {
        FilterRegistrationBean<SessionSecurityFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setEnabled(false);
        return registration;
    }

    /** GPU 工作机仅凭专用请求头通过独立的无会话过滤链，员工接口仍受 CSRF 保护。 */
    @Bean
    @org.springframework.core.annotation.Order(1)
    SecurityFilterChain gpuWorkerChain(HttpSecurity http, ObjectMapper mapper,
            @Value("${APP_AI_IMAGE_WORKER_TOKEN:}") String workerToken) throws Exception {
        byte[] expected = workerToken.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        http.securityMatcher("/api/v1/ai-worker/**")
                .csrf(csrf -> csrf.disable())
                .requestCache(cache -> cache.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(
                        org.springframework.security.config.http.SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(authorize -> authorize.anyRequest().permitAll())
                .addFilterBefore((rawRequest, rawResponse, chain) -> {
                    var request = (jakarta.servlet.http.HttpServletRequest) rawRequest;
                    var response = (jakarta.servlet.http.HttpServletResponse) rawResponse;
                    String supplied = java.util.Objects.toString(request.getHeader("X-AI-Worker-Token"), "");
                    if (expected.length < 32 || !java.security.MessageDigest.isEqual(expected,
                            supplied.getBytes(java.nio.charset.StandardCharsets.UTF_8))) {
                        writeSecurityError(response, mapper, HttpServletResponse.SC_FORBIDDEN,
                                "ACCESS_DENIED", "工作机认证失败", RequestIdFilter.current(request));
                        return;
                    }
                    chain.doFilter(request, response);
                }, org.springframework.security.web.access.intercept.AuthorizationFilter.class);
        return http.build();
    }

    /** 组装完整安全过滤链和 URL 级最小权限规则。 */
    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            ObjectMapper objectMapper,
            SecurityContextRepository securityContextRepository,
            CorsConfigurationSource corsConfigurationSource,
            SessionSecurityFilter sessionSecurityFilter,
            @Value("${server.servlet.session.cookie.secure:true}") boolean secureCookie
    ) throws Exception {
        // Cookie 允许前端读取仅为实现“双重提交”；会话 Cookie 本身仍保持 HttpOnly。
        CookieCsrfTokenRepository csrf = CookieCsrfTokenRepository.withHttpOnlyFalse();
        csrf.setCookieName("XSRF-TOKEN");
        csrf.setHeaderName("X-XSRF-TOKEN");
        // HTTPS 在可信入口终止；CSRF Cookie 与会话使用同一安全配置，内部 HTTP 不得使其失去 Secure。
        csrf.setCookieCustomizer(cookie -> cookie.secure(secureCookie).sameSite("Lax").path("/"));

        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                .csrf(configurer -> configurer
                        .csrfTokenRepository(csrf)
                        .ignoringRequestMatchers("/api/v1/auth/login"))
                .securityContext(context -> context.securityContextRepository(securityContextRepository))
                // 登录后迁移 Session ID，阻断会话固定攻击。
                .sessionManagement(session -> session.sessionFixation(fixation -> fixation.migrateSession()))
                .authorizeHttpRequests(authorize -> authorize
                        // 微信回调使用一次性 state 绑定发起浏览器；报名、绑定和签到 POST 均不豁免 CSRF。
                        .requestMatchers(HttpMethod.GET, "/api/v1/public/surveys/*", "/api/v1/public/registrations/*", "/api/v1/public/participant-bindings/*", "/api/v1/public/check-ins/*", "/api/v1/public/wechat/start", "/api/v1/public/wechat/callback").permitAll()
                        // 回执查验依旧要求匿名 CSRF，并在业务层核对当前活动、随机凭证与微信归属。
                        .requestMatchers(HttpMethod.POST, "/api/v1/public/surveys/*", "/api/v1/public/registrations/*", "/api/v1/public/registrations/*/receipt", "/api/v1/public/participant-bindings/*", "/api/v1/public/check-ins/*").permitAll()
                        .requestMatchers(
                                "/api/v1/auth/login",
                                "/api/v1/auth/csrf",
                                "/api/v1/auth/slide",
                                "/api/v1/system/health",
                                "/actuator/health"
                        ).permitAll()
                        .requestMatchers(HttpMethod.GET, "/actuator/info").permitAll()
                        .requestMatchers("/actuator/**").hasRole("SYSTEM_ADMIN")
                        // 模板权限独立于项目管理，方法级再核验系统管理员角色。
                        .requestMatchers("/api/v1/admin/project-templates/**").hasAuthority("template:manage")
                        .requestMatchers("/api/v1/admin/**").hasAuthority("identity:manage")
                        .anyRequest().authenticated())
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, exception) -> writeSecurityError(
                                response,
                                objectMapper,
                                HttpServletResponse.SC_UNAUTHORIZED,
                                "AUTHENTICATION_REQUIRED",
                                "请先登录后再继续",
                                RequestIdFilter.current(request)
                        ))
                        .accessDeniedHandler((request, response, exception) -> writeSecurityError(
                                response,
                                objectMapper,
                                HttpServletResponse.SC_FORBIDDEN,
                                "ACCESS_DENIED",
                                "当前账号无权执行此操作",
                                RequestIdFilter.current(request)
                        )))
                // 本系统使用 JSON 登录接口，关闭浏览器表单登录和 HTTP Basic 等旁路入口。
                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())
                .logout(logout -> logout.disable());

        http.addFilterAfter(sessionSecurityFilter, SecurityContextHolderFilter.class);

        return http.build();
    }

    /** 只允许配置中的可信前端来源携带 Cookie 跨域访问 API。 */
    @Bean
    CorsConfigurationSource corsConfigurationSource(SecurityProperties properties) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(properties.allowedOrigins());
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of(HttpHeaders.CONTENT_TYPE, "X-XSRF-TOKEN", RequestIdFilter.HEADER_NAME));
        configuration.setExposedHeaders(List.of(RequestIdFilter.HEADER_NAME));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", configuration);
        return source;
    }

    /** 安全过滤器层异常无法进入 ControllerAdvice，因此在这里写成相同响应格式。 */
    private static void writeSecurityError(
            HttpServletResponse response,
            ObjectMapper objectMapper,
            int status,
            String code,
            String message,
            String requestId
    ) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(response.getOutputStream(), ApiResponse.failure(code, message, null, requestId));
    }
}
