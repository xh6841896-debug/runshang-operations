package com.runshang.ops.deployment;

import java.sql.DriverManager;
import org.flywaydb.core.Flyway;

/** 独立一次性迁移命令；它持有结构所有者凭据，业务服务不会加载或执行此入口。 */
public final class ProductionMigration {
    private ProductionMigration() {}
    public static void main(String[] args) throws Exception {
        String url=required("DB_URL"), user=required("DB_MIGRATION_USERNAME"), password=required("DB_MIGRATION_PASSWORD");
        try(var connection=DriverManager.getConnection(url,user,password);
            var statement=connection.createStatement();
            var roles=statement.executeQuery("SELECT rolsuper,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user")) {
            if(!roles.next() || roles.getBoolean(1) || roles.getBoolean(2) || roles.getBoolean(3))
                throw new IllegalStateException("迁移账号不得拥有集群管理权限");
        }
        var result=Flyway.configure().dataSource(url,user,password).locations("classpath:db/migration").load().migrate();
        System.out.println("PASS: 数据库迁移完成；本次执行 "+result.migrationsExecuted+" 个版本");
    }
    /** 配置缺失只报告变量名，不回显连接凭据。 */
    static String required(String name) {
        String value=System.getenv(name);
        if(value==null || value.isBlank()) throw new IllegalStateException("缺少部署变量："+name);
        return value;
    }
}
