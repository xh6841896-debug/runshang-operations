package com.runshang.ops.identity.security;

import com.runshang.ops.identity.domain.Employee;
import com.runshang.ops.identity.domain.RecordStatus;
import java.time.Instant;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

/**
 * 登录时写入服务端会话的员工安全快照。
 * 除角色和权限外保存 securityVersion，便于后续请求发现账号安全状态已经变化。
 */
public record UserPrincipal(
        UUID employeeId,
        UUID departmentId,
        String username,
        String displayName,
        String password,
        boolean enabled,
        boolean accountNonLocked,
        long securityVersion,
        boolean mfaRequired,
        boolean passwordChangeRequired,
        Set<String> roles,
        Collection<? extends GrantedAuthority> authorities
) implements UserDetails {

    /** 只汇总启用角色，并把角色编码及原子权限转换为 Spring Security authority。 */
    public static UserPrincipal from(Employee employee) {
        Set<String> roleCodes = new LinkedHashSet<>();
        Set<GrantedAuthority> authorities = new LinkedHashSet<>();
        boolean importantRole = false;

        for (var role : employee.getRoles()) {
            if (role.getStatus() != RecordStatus.ACTIVE) {
                continue;
            }
            roleCodes.add(role.getCode());
            authorities.add(new SimpleGrantedAuthority("ROLE_" + role.getCode()));
            role.getPermissions().forEach(permission ->
                    authorities.add(new SimpleGrantedAuthority(permission.getCode()))
            );
            importantRole = importantRole || role.isImportantRole();
        }

        return new UserPrincipal(
                employee.getId(),
                employee.getDepartment().getId(),
                employee.getUsername(),
                employee.getDisplayName(),
                employee.getPasswordHash(),
                employee.getStatus() == RecordStatus.ACTIVE && employee.getDepartment().getStatus() == RecordStatus.ACTIVE,
                employee.getLockedUntil() == null || employee.getLockedUntil().isBefore(Instant.now()),
                employee.getSecurityVersion(),
                employee.isMfaRequired() || importantRole,
                employee.isPasswordChangeRequired(),
                Set.copyOf(roleCodes),
                Set.copyOf(authorities)
        );
    }

    /** 认证完成后移除密码哈希，避免敏感凭据长期停留在会话和 Redis 中。 */
    public UserPrincipal withoutCredentials() {
        return new UserPrincipal(
                employeeId,
                departmentId,
                username,
                displayName,
                null,
                enabled,
                accountNonLocked,
                securityVersion,
                mfaRequired,
                passwordChangeRequired,
                roles,
                authorities
        );
    }

    /** 注册 MFA 后数据库版本已递增，新会话必须携带最新值而非密码验证时的旧快照。 */
    public UserPrincipal withSecurityVersion(long version) {
        return new UserPrincipal(employeeId, departmentId, username, displayName, password, enabled,
                accountNonLocked, version, mfaRequired, passwordChangeRequired, roles, authorities);
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return password;
    }

    @Override
    public String getUsername() {
        return username;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }

    @Override
    public boolean isAccountNonLocked() {
        return accountNonLocked;
    }
}
