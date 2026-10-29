import java.sql.*;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;

/** 独立数据库先迁到 V21 并写入虚构旧数据，再向前迁到 V22；不连接试用库。 */
class UnifiedMigrationCheck {
    public static void main(String[] args) throws Exception {
        String url=System.getenv("UNIFIED_MIGRATION_URL"),password=System.getenv("UNIFIED_MIGRATION_PASSWORD");
        if(url==null || !url.endsWith("/runshang_unified_upgrade"))throw new IllegalArgumentException("仅允许专用升级测试库");
        String location="filesystem:"+args[0];
        Flyway.configure().dataSource(url,"runshang_owner",password).locations(location).target(MigrationVersion.fromVersion("21")).load().migrate();
        try(var connection=DriverManager.getConnection(url,"runshang_owner",password);var statement=connection.createStatement()){
            statement.executeUpdate("INSERT INTO iam_department(id,code,name) VALUES ('11111111-1111-4111-8111-111111111111','UPGRADE_TEST','迁移前虚构部门')");
        }
        var flyway=Flyway.configure().dataSource(url,"runshang_owner",password).locations(location).load();
        var result=flyway.migrate();flyway.validate();
        try(var connection=DriverManager.getConnection(url,"runshang_owner",password);var statement=connection.createStatement()){
            try(var rows=statement.executeQuery("SELECT count(*) FROM iam_department WHERE code='UPGRADE_TEST'")){rows.next();if(rows.getInt(1)!=1)throw new AssertionError("旧数据丢失");}
            try(var rows=statement.executeQuery("SELECT count(*) FROM flyway_schema_history WHERE success AND version='22'")){rows.next();if(rows.getInt(1)!=1)throw new AssertionError("V22 未成功应用");}
        }
        System.out.println("PASS V21→V22：新增迁移="+result.migrationsExecuted+"，旧部门数据保留，Flyway validate 通过");
    }
}
