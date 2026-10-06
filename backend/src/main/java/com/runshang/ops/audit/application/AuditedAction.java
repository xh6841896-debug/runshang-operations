package com.runshang.ops.audit.application;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
/** 标记需要在成功完成后写入业务审计日志的应用服务方法。 */
public @interface AuditedAction {
    String action();

    String resourceType();
}
