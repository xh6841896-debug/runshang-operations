package com.runshang.ops.identity.domain;

/** 组织、员工和角色共用的启用状态；禁用记录保留历史关系但不能参与认证授权。 */
public enum RecordStatus {
    ACTIVE,
    DISABLED
}
