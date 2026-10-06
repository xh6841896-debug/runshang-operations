package com.runshang.ops.audit.repository;

import com.runshang.ops.audit.domain.LoginLog;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

/** 登录审计日志写入入口；业务代码不通过仓储执行更新或删除。 */
public interface LoginLogRepository extends JpaRepository<LoginLog, UUID> {
}
