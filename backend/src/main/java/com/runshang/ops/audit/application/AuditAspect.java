package com.runshang.ops.audit.application;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.stereotype.Component;

@Aspect
@Component
/** 拦截 @AuditedAction 方法，并在方法成功返回后统一写入业务审计。 */
public class AuditAspect {

    private final AuditService audit;

    public AuditAspect(AuditService audit) {
        this.audit = audit;
    }

    /** 先执行真实业务；如果业务抛出异常，则不把失败操作误记为已完成。 */
    @Around("@annotation(action)")
    public Object recordSuccessfulAction(ProceedingJoinPoint joinPoint, AuditedAction action) throws Throwable {
        Object result = joinPoint.proceed();
        audit.record(action.action(), action.resourceType(), null, "completed");
        return result;
    }
}
