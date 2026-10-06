package com.runshang.ops.identity.management;

import java.util.Collection;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** 数据库安全版本是撤销的最终保障；事务提交后同时清除 Redis 员工索引中的旧会话。 */
@Service
public class SessionRevocation {
    private final FindByIndexNameSessionRepository<? extends Session> sessions;
    public SessionRevocation(FindByIndexNameSessionRepository<? extends Session> sessions) { this.sessions = sessions; }

    /** 登录绑定 MFA 时先捕获旧会话 ID，提交后只删旧会话，不能误删即将建立的新会话。 */
    public void existingAfterCommit(String username) {
        var existing = java.util.Set.copyOf(sessions.findByPrincipalName(username).keySet());
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                try { existing.forEach(sessions::deleteById); }
                catch (RuntimeException exception) {
                    org.slf4j.LoggerFactory.getLogger(SessionRevocation.class)
                            .warn("MFA 注册后的旧会话清理失败，数据库安全版本将拒绝旧会话");
                }
            }
        });
    }

    public void afterCommit(Collection<String> usernames) {
        var names = java.util.Set.copyOf(usernames);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                for (String username : names) {
                    // Redis 暂不可用时旧会话仍被数据库版本拒绝；不把已提交的管理动作误报为失败。
                    try {
                        sessions.findByPrincipalName(username).keySet().forEach(sessions::deleteById);
                    } catch (RuntimeException exception) {
                        org.slf4j.LoggerFactory.getLogger(SessionRevocation.class)
                                .warn("Redis 会话清理失败，数据库安全版本将拒绝旧会话");
                    }
                }
            }
        });
    }
}
