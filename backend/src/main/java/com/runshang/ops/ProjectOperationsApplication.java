package com.runshang.ops;

import com.runshang.ops.identity.config.SecurityProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(SecurityProperties.class)
/** 项目运营管理系统后端进程入口，同时启用类型安全的安全配置。 */
public class ProjectOperationsApplication {

    public static void main(String[] args) {
        SpringApplication.run(ProjectOperationsApplication.class, args);
    }
}
