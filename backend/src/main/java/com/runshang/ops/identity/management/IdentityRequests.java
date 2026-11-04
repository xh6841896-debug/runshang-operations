package com.runshang.ops.identity.management;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** 管理端只接受明确字段；操作原因选填并限制长度，修订号继续保护并发更新。 */
public final class IdentityRequests {
    private IdentityRequests() {}

    public record DepartmentInput(
            @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{1,64}") String code,
            @NotBlank @Size(max = 128) String name, UUID parentId, UUID managerEmployeeId,
            @NotBlank @Pattern(regexp = "ACTIVE|DISABLED") String status,
            @Min(0) int sortOrder, @Min(0) long revision,
            @Size(max = 1024) String reason) {}

    public record EmployeeInput(
            @NotBlank @Pattern(regexp = "[A-Za-z0-9_.@+-]{1,128}") String username,
            @NotBlank @Size(max = 128) String displayName, @NotNull UUID departmentId,
            @NotNull @Size(min = 1, max = 30) Set<@NotNull UUID> roleIds,
            @NotBlank @Pattern(regexp = "ACTIVE|DISABLED") String status,
            @Size(max = 72) String initialPassword, @Min(0) long revision,
            @Size(max = 1024) String reason,
            @Size(max = 30) Set<@NotNull UUID> positionIds) {
        // 旧客户端未传岗位时保留原分配；显式空集合表示清空，兼容现有批量导入调用。
        public EmployeeInput(String username, String displayName, UUID departmentId, Set<UUID> roleIds,
                             String status, String initialPassword, long revision, String reason) {
            this(username, displayName, departmentId, roleIds, status, initialPassword, revision, reason, null);
        }
    }

    public record PositionInput(
            @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{1,64}") String code,
            @NotBlank @Size(max = 128) String name, @Size(max = 512) String description,
            @NotBlank @Pattern(regexp = "ACTIVE|DISABLED") String status,
            @Min(0) int sortOrder, @Min(0) long revision, @Size(max = 1024) String reason) {}

    public record RoleInput(
            @NotBlank @Pattern(regexp = "[A-Z][A-Z0-9_]{0,63}") String code,
            @NotBlank @Size(max = 128) String name, @Size(max = 512) String description,
            boolean importantRole,
            @NotBlank @Pattern(regexp = "ACTIVE|DISABLED") String status,
            @NotNull @Size(max = 100) Set<@NotNull UUID> permissionIds,
            @Min(0) long revision, @Size(max = 1024) String reason,
            @Pattern(regexp="NONE|PARTICIPATING|DEPARTMENT|COMPANY|SELECTED") String readScope,
            @Pattern(regexp="NONE|RESPONSIBLE|DEPARTMENT|COMPANY|SELECTED") String writeScope,
            @Size(max=200) Set<@NotNull UUID> readProjectIds,@Size(max=200) Set<@NotNull UUID> writeProjectIds) {}
    public record PermissionPreview(@Size(max=30) Set<@NotNull UUID> roleIds,UUID employeeId,UUID departmentId,
            UUID roleId,@Valid RoleInput role,@Pattern(regexp="ACTIVE|DISABLED") String status) {}

    public record ActionInput(@Min(1) long revision, @Size(max = 1024) String reason) {}
    public record PasswordInput(@Min(1) long revision, @NotBlank @Size(max = 72) String password,
                                @Size(max = 1024) String reason) {}
    public record BatchInput(@NotNull @Size(min = 1, max = 100) List<@NotNull @Valid EmployeeInput> employees) {}
}
