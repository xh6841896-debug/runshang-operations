package com.runshang.ops.identity.auth;

import com.runshang.ops.common.api.ApiResponse;
import com.runshang.ops.common.web.ClientAddress;
import com.runshang.ops.common.web.RequestIdFilter;
import com.runshang.ops.identity.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** 修改密码仅供本人操作，所有写请求均经过会话和 CSRF 验证。 */
@RestController
@RequestMapping("/api/v1/auth")
public class PersonalSecurityController {
    private final PersonalSecurityService service;
    private final ClientAddress address;
    public PersonalSecurityController(PersonalSecurityService service, ClientAddress address) { this.service = service; this.address = address; }
    public record ChangePassword(@NotBlank @Size(max=256) String currentPassword, @NotBlank @Size(max=72) String newPassword) {}
    public record RecoveryRequest(@NotBlank @Size(max=256) String currentPassword, @NotBlank @Size(max=64) String code) {}

    @PostMapping("/password")
    public ApiResponse<Void> password(@AuthenticationPrincipal UserPrincipal user, @Valid @RequestBody ChangePassword body, HttpServletRequest request) {
        service.changePassword(user, body.currentPassword(), body.newPassword(), address.from(request));
        return ApiResponse.success(null, RequestIdFilter.current(request));
    }
}
