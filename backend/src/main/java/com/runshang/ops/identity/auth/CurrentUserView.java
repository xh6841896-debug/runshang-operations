package com.runshang.ops.identity.auth;

import com.runshang.ops.identity.security.UserPrincipal;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

/** 返回给前端的当前员工视图，刻意排除密码哈希和会话内部信息。 */
public record CurrentUserView(
        UUID id,
        UUID departmentId,
        String username,
        String displayName,
        List<String> roles,
        List<String> permissions,
        boolean passwordChangeRequired
) {
    /** 从会话主体提取并稳定排序角色、权限，保证响应便于比较和测试。 */
    public static CurrentUserView from(UserPrincipal principal) {
        List<String> permissions = principal.authorities().stream()
                .map(authority -> authority.getAuthority())
                .filter(authority -> !authority.startsWith("ROLE_"))
                .sorted()
                .toList();
        return new CurrentUserView(
                principal.employeeId(),
                principal.departmentId(),
                principal.username(),
                principal.displayName(),
                principal.roles().stream().sorted(Comparator.naturalOrder()).toList(),
                permissions,
                principal.passwordChangeRequired()
        );
    }

}
