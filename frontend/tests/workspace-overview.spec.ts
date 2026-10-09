import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Project, ProjectLog } from "../src/api/projects";

/** 辅助面板必须守住授权数据边界；项目被撤权时局部容错，不能伪造事件或残留上次数据。 */
const mocks=vi.hoisted(()=>({projects:vi.fn(),logs:vi.fn(),activities:vi.fn(),todos:vi.fn()}));
vi.mock("../src/api/projects",()=>({projectApi:{list:mocks.projects,logs:mocks.logs}}));
vi.mock("../src/api/activities",()=>({activityApi:{list:mocks.activities}}));
vi.mock("../src/api/execution",()=>({executionApi:{workspace:mocks.todos},workTab:(kind:string)=>kind==="TASK" ? "tasks" : "issues"}));
import { workspaceOverview } from "../src/api/workspace";
function project(id:string,modules:string[]=["activities"]):Project{return {id,name:id,updatedAt:"2026-10-09T08:00:00+08:00",snapshot:{definition:{modules}}} as Project;}
function log(id:string,time:string):ProjectLog{return {id,action:"PROJECT_CREATE",reason:"",occurredAt:time,actorName:"实际员工",beforeData:{},afterData:{},requestId:id};}
beforeEach(()=>{vi.resetAllMocks();mocks.todos.mockResolvedValue({todos:{items:[],total:0,page:0}});mocks.logs.mockResolvedValue({items:[],total:0,page:0});mocks.activities.mockResolvedValue([]);});
describe("authorized workspace enhancement",()=>{
  it("never invents calendar or update entries when the authorized scope is empty",async()=>{mocks.projects.mockResolvedValue({items:[],total:0,page:0});const data=await workspaceOverview();expect(data.events).toEqual([]);expect(data.updates).toEqual([]);expect(mocks.activities).not.toHaveBeenCalled();expect(mocks.logs).not.toHaveBeenCalled();});
  it("keeps task due dates and excludes cancelled activities",async()=>{mocks.projects.mockResolvedValue({items:[project("p1")],total:1,page:0});mocks.todos.mockResolvedValue({todos:{items:[{id:"task1",kind:"TASK",name:"真实待办",dueDate:"2026-10-12",projectId:"p1",projectName:"p1"}]}});mocks.activities.mockResolvedValue([{id:"cancelled",name:"已取消活动",status:"CANCELLED",starts_at:"2026-10-12T12:00:00+08:00"}]);const data=await workspaceOverview();expect(data.events).toEqual([expect.objectContaining({id:"TASK-task1",date:"2026-10-12",tab:"tasks",projectId:"p1"})]);});
  it("does not retain revoked activity results in a later refresh",async()=>{mocks.projects.mockResolvedValue({items:[project("p1")],total:1,page:0});mocks.activities.mockResolvedValueOnce([{id:"visible",name:"活动",status:"PLANNED",starts_at:"2026-10-12T12:00:00+08:00"}]).mockRejectedValueOnce(new Error("403"));expect((await workspaceOverview()).events).toHaveLength(1);const refreshed=await workspaceOverview();expect(refreshed.events).toEqual([]);expect(refreshed.partial).toBe(true);});
  it("orders actual audit entries across projects and skips disabled activity modules",async()=>{mocks.projects.mockResolvedValue({items:[project("p1",[]),project("p2",[])],total:2,page:0});mocks.logs.mockImplementation((id:string)=>Promise.resolve({items:[log(id,id==="p1" ? "2026-10-08T08:00:00Z" : "2026-10-09T08:00:00Z")]}));const data=await workspaceOverview();expect(data.updates.map(item=>item.projectId)).toEqual(["p2","p1"]);expect(data.updates[0]?.actorName).toBe("实际员工");expect(mocks.activities).not.toHaveBeenCalled();});
});
