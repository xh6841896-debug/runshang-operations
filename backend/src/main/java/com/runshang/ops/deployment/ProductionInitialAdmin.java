package com.runshang.ops.deployment;

import java.nio.charset.StandardCharsets;
import java.sql.*;
import java.util.UUID;
import com.runshang.ops.identity.management.IdentityManagementService;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;

/** 首个正式管理员只通过离线命令创建；密码由标准输入读取，绝不重置已有账号或绕过正常登录。 */
public final class ProductionInitialAdmin {
    private ProductionInitialAdmin() {}
    public static void main(String[] args) throws Exception {
        if(args.length!=1 || !args[0].matches("[A-Za-z0-9._-]{3,64}")) throw new IllegalArgumentException("请提供3至64字符的内部管理员账号");
        byte[] input=System.in.readNBytes(257);
        String password;
        try { password=passwordFromInput(input); }
        finally { java.util.Arrays.fill(input,(byte)0); }
        String hash=PasswordEncoderFactories.createDelegatingPasswordEncoder().encode(password);
        UUID department=UUID.randomUUID(), employee=UUID.randomUUID();
        try(var c=DriverManager.getConnection(ProductionMigration.required("DB_URL"),ProductionMigration.required("DB_MIGRATION_USERNAME"),ProductionMigration.required("DB_MIGRATION_PASSWORD"))) {
            c.setAutoCommit(false);
            try {
                // 事务锁防止两个初始化命令同时创建管理员；只允许在尚无员工的正式库执行。
                try(var s=c.createStatement()) {
                    s.execute("SELECT pg_advisory_xact_lock(95613842)");
                    try(var r=s.executeQuery("SELECT count(*) FROM iam_employee")) {
                        r.next(); if(r.getLong(1)!=0) throw new IllegalStateException("已有员工账号，拒绝重复初始化");
                    }
                }
                try(var s=c.prepareStatement("INSERT INTO iam_department(id,code,name) VALUES (?,'INITIAL','初始管理部门')")) {
                    s.setObject(1,department); s.executeUpdate();
                }
                try(var s=c.prepareStatement("INSERT INTO iam_employee(id,department_id,username,display_name,password_hash,password_change_required) VALUES (?,?,?,'初始管理员',?,true)")) {
                    s.setObject(1,employee); s.setObject(2,department); s.setString(3,args[0]); s.setString(4,hash); s.executeUpdate();
                }
                try(var s=c.prepareStatement("INSERT INTO iam_employee_role(employee_id,role_id,assigned_by) SELECT ?,id,? FROM iam_role WHERE code='SYSTEM_ADMIN' AND status='ACTIVE'")) {
                    s.setObject(1,employee); s.setObject(2,employee);
                    if(s.executeUpdate()!=1) throw new IllegalStateException("预置管理员角色不完整");
                }
                // 初始化也追加审计，仅记录身份和职责，不保存临时密码或哈希。
                try(var s=c.prepareStatement("INSERT INTO business_audit_log(actor_employee_id,action,resource_type,resource_id,department_id,request_id,reason,after_data) VALUES (?,'PRODUCTION_ADMIN_BOOTSTRAP','employee',?,?,?,'正式环境首个管理员初始化','{\"passwordChangeRequired\":true}'::jsonb)")) {
                    s.setObject(1,employee); s.setString(2,employee.toString()); s.setObject(3,department);
                    s.setString(4,"bootstrap-"+UUID.randomUUID()); s.executeUpdate();
                }
                c.commit();
                System.out.println("PASS: 首个管理员已创建；首次登录必须修改临时密码");
            } catch(Exception e) {c.rollback(); throw e;}
        }
    }

    /** 仅移除终端提交的一次换行，保留密码自身的空格；与员工入口共用八字符及字节边界。 */
    static String passwordFromInput(byte[] input) {
        if(input.length>256) throw new IllegalArgumentException("首次临时密码输入过长");
        String password=new String(input,StandardCharsets.UTF_8);
        if(password.endsWith("\n")) {
            password=password.substring(0,password.length()-1);
            if(password.endsWith("\r")) password=password.substring(0,password.length()-1);
        }
        IdentityManagementService.validatePassword(password);
        return password;
    }
}
