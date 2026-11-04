package com.runshang.ops.project;

/** 项目范围按角色和动作成对计算；SQL 只使用服务端固定别名，预览与真实查询复用同一范围表达式。 */
public final class ProjectScopePolicy {
 private ProjectScopePolicy(){}
 public static String scope(boolean write){
  String field=write?"r.write_scope":"r.read_scope",ids=write?"r.write_projects":"r.read_projects";
  String participating="(p.manager_id=e.id OR EXISTS(SELECT 1 FROM project_membership membership WHERE membership.project_id=p.id AND membership.employee_id=e.id AND membership.left_at IS NULL"+(write?" AND membership.responsibility='MANAGER'":"")+"))";
  return "("+field+"='COMPANY' OR ("+field+"='DEPARTMENT' AND (p.department_id=e.department_id OR "+participating+")) OR ("+field+"='"+(write?"RESPONSIBLE":"PARTICIPATING")+"' AND "+participating+") OR ("+field+"='SELECTED' AND p.id=ANY("+ids+")))";
 }
 public static String permission(String code,boolean write,boolean preview){
  // 查看范围不与其他角色的写权限交叉相乘；维护动作还须落在本角色的查看范围内。
  String allowed=code.equals("MANAGE")?"('project:manage','project:assigned-manage')":"('"+code+"')";
  String permission=preview?(code.equals("MANAGE")?"(ARRAY['project:manage','project:assigned-manage'] && r.permissions)":"'"+code+"'=ANY(r.permissions)"):
    "EXISTS(SELECT 1 FROM iam_role_permission rp JOIN iam_permission permission ON permission.id=rp.permission_id WHERE rp.role_id=r.id AND permission.code IN "+allowed+")";
  return "("+permission+" AND "+scope(false)+(write?" AND "+scope(true):"")+")";
 }
 public static String sql(String code,boolean write){
  return "EXISTS(SELECT 1 FROM iam_employee e JOIN iam_department department ON department.id=e.department_id AND department.status='ACTIVE' JOIN iam_employee_role er ON er.employee_id=e.id JOIN iam_role r ON r.id=er.role_id AND r.status='ACTIVE' WHERE e.id=? AND e.status='ACTIVE' AND "+permission(code,write,false)+")";
 }
}
