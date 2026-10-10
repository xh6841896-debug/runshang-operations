import type { Project } from "./projects";

/** 项目图标由真实类型名称和编码决定，只表达分类，不推测进展或业务数据。 */
export function projectIcon(project: Pick<Project, "snapshot">): string {
  const type = (project.snapshot.typeName + " " + project.snapshot.typeCode).toLowerCase();
  if (/培训|研修|课程|training|education/.test(type)) return "graduation";
  if (/活动|对接|event|match/.test(type)) return "calendar";
  if (/服务|咨询|service|trade/.test(type)) return "building";
  return "layers";
}

/** 项目周期不做浏览器时区换算，按服务端业务本地时间显示到分，兼容旧日期记录。 */
export function projectDateTime(value: string | null | undefined): string {
  return value ? value.slice(0, 16).replace("T", " ") : "待定";
}
