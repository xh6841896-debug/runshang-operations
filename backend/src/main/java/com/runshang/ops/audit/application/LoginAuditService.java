package com.runshang.ops.audit.application;

import com.runshang.ops.audit.domain.LoginLog;
import com.runshang.ops.audit.domain.LoginResult;
import com.runshang.ops.audit.repository.LoginLogRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
/** 专门记录认证事件，所有外部字符串在入库前按字段容量安全截断。 */
public class LoginAuditService {

    private final LoginLogRepository logs;

    public LoginAuditService(LoginLogRepository logs) {
        this.logs = logs;
    }

    /** 独立事务确保失败登录即使没有建立业务事务也能留下审计轨迹。 */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(
            UUID employeeId,
            String username,
            LoginResult result,
            String failureReason,
            String ipAddress,
            String userAgent,
            String requestId
    ) {
        logs.save(new LoginLog(
                employeeId,
                bounded(username, 128),
                result,
                bounded(failureReason, 64),
                bounded(ipAddress, 64),
                bounded(userAgent, 512),
                bounded(requestId, 128)
        ));
    }

    /** 按 Unicode 码点截断，避免从代理对中间切开中文扩展字符或表情。 */
    static String bounded(String value, int maxCodePoints) {
        if (value == null) {
            return null;
        }
        int codePoints = value.codePointCount(0, value.length());
        if (codePoints <= maxCodePoints) {
            return value;
        }
        return value.substring(0, value.offsetByCodePoints(0, maxCodePoints));
    }
}
