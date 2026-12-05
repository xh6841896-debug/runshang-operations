import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { defineComponent, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../src/api/http";
import { raceApi, type RaceSession } from "../src/api/races";
import { useRaceSession } from "../src/composables/useRaceSession";
import { useRaceBackgrounds } from "../src/composables/useRaceBackgrounds";
import RaceEditor from "../src/components/races/RaceEditor.vue";
import RaceWall from "../src/components/races/RaceWall.vue";
import RaceScorePanel from "../src/components/races/RaceScorePanel.vue";
import RaceViewersDialog from "../src/components/races/RaceViewersDialog.vue";
import RaceControlView from "../src/views/RaceControlView.vue";

// 仅替换传输层；测试真实组件与轮询生命周期，不依赖浏览器间共享 storage。
vi.mock("../src/api/races", async original => ({ ...await original<typeof import("../src/api/races")>(), raceApi: { detail:vi.fn(), command:vi.fn(), preview:vi.fn(), update:vi.fn(), create:vi.fn(), viewers:vi.fn(), saveViewers:vi.fn(), remove:vi.fn(), history:vi.fn(),playbackStatus:vi.fn(),reportPlayback:vi.fn() } }));
vi.mock("../src/stores/auth",()=>({useAuthStore:()=>({can:()=>false})}));
const {replace}=vi.hoisted(()=>({replace:vi.fn()}));
vi.mock("vue-router",()=>({useRoute:()=>({params:{id:"race-1"},query:{}}),useRouter:()=>({replace})}));
function session(revision=0): RaceSession {
  return {id:"race-1",name:"单一窗口知识竞赛",projectId:null,projectName:null,revision,canManage:true,updatedAt:"2026-10-12T00:00:00Z",state:{phase:"ROUND2",teams:Array.from({length:10},(_,i)=>({no:i+1,name:`队伍${i+1}`,round2Score:0,round3Score:0})),finalists:[],finishers:[],leftBackground:null,rightBackground:null,reducedMotion:true}};
}
let wrapper:VueWrapper | undefined;
beforeEach(()=>{ vi.useFakeTimers(); vi.clearAllMocks(); });
afterEach(()=>{ wrapper?.unmount(); wrapper=undefined; vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function connect() {
  let result!:ReturnType<typeof useRaceSession>;
  wrapper=mount(defineComponent({setup(){result=useRaceSession(ref("race-1"));return()=>null;}})); return result;
}
describe("赛事同步与冲突复核",()=>{
  it("同版本快照刷新管理授权，不重置已确认的成绩",async()=>{
    // 详情是权限的来源；同一成绩版本也要接受最新授权和撤权。
    vi.mocked(raceApi.detail).mockResolvedValueOnce({...session(),canManage:false,canManageViewers:false})
      .mockResolvedValueOnce({...session(),canManage:true,canManageViewers:true})
      .mockResolvedValueOnce({...session(),canManage:false,canManageViewers:false});
    const state=connect();await flushPromises();const confirmed=state.session.value!.state;
    await state.refresh();
    expect(state.session.value?.canManage).toBe(true);expect(state.session.value?.canManageViewers).toBe(true);
    await state.refresh();
    expect(state.session.value?.canManage).toBe(false);expect(state.session.value?.canManageViewers).toBe(false);
    expect(state.session.value?.state).toBe(confirmed);
  });
  it("慢速旧查询不能覆盖刚保存的新分数",async()=>{
    let complete!:(value:RaceSession)=>void;
    vi.mocked(raceApi.detail).mockResolvedValueOnce(session()).mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve;}));
    const state=connect(); await flushPromises(); await vi.advanceTimersByTimeAsync(500);
    const latest=session(2); latest.state.teams[0]!.round2Score=30; vi.mocked(raceApi.command).mockResolvedValue(latest);
    await state.command({action:"SCORE",teamNo:1,delta:30}); complete(session(1)); await flushPromises();
    expect(state.session.value?.revision).toBe(2); expect(state.session.value?.state.teams[0]?.round2Score).toBe(30);
  });
  it("并发冲突只刷新复核，不自动重放计分",async()=>{
    vi.mocked(raceApi.detail).mockResolvedValueOnce(session()).mockResolvedValueOnce(session(1));
    vi.mocked(raceApi.command).mockRejectedValueOnce(new ApiError(409,"REVISION_CONFLICT","成绩已更新"));
    const state=connect(); await flushPromises();
    await expect(state.command({action:"SCORE",teamNo:1,delta:10})).rejects.toMatchObject({code:"REVISION_CONFLICT"});
    expect(raceApi.command).toHaveBeenCalledTimes(1); expect(state.session.value?.revision).toBe(1); expect(state.busy.value).toBe(false);
  });
  it("撤权后迟到的计分成功响应不能把已清除的比分带回屏幕",async()=>{
    // 计分在服务器先保存，但响应留在网络中；此时独立轮询已经收到撤权。
    let complete!:(value:RaceSession)=>void;
    vi.mocked(raceApi.detail).mockResolvedValueOnce(session()).mockRejectedValueOnce(new ApiError(403,"FORBIDDEN","权限已撤销"));
    vi.mocked(raceApi.command).mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve;}));
    const state=connect();await flushPromises();
    const saved=state.command({action:"SCORE",teamNo:1,delta:10});
    await state.refresh();
    expect(state.session.value).toBeUndefined();
    const late=session(1);late.state.teams[0]!.round2Score=10;
    complete(late);
    await expect(saved).resolves.toBe(false);
    expect(state.session.value).toBeUndefined();expect(state.connected.value).toBe(false);
    state.accept(late);
    expect(state.session.value).toBeUndefined();expect(raceApi.command).toHaveBeenCalledTimes(1);
    // 后续若真正重新授权，新的详情请求仍能恢复当前场次和刚才保存的比分。
    vi.mocked(raceApi.detail).mockResolvedValueOnce(late);
    await state.refresh();
    expect(state.session.value?.state.teams[0]?.round2Score).toBe(10);
  });
  it("降为只读时可看到已保存的成绩，但迟到的写回不能恢复管理和奖项预览",async()=>{
    let complete!:(value:RaceSession)=>void;
    vi.mocked(raceApi.detail).mockResolvedValueOnce({...session(),canManageViewers:true})
      .mockResolvedValueOnce({...session(),canManage:false,canManageViewers:false});
    vi.mocked(raceApi.command).mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve;}));
    const state=connect();await flushPromises();
    const saved=state.command({action:"SCORE",teamNo:1,delta:10});
    await state.refresh();
    const late={...session(1),canManageViewers:true,awardPreview:{firstPrize:[1],secondPrize:[],thirdPrize:[]}};
    late.state.teams[0]!.round2Score=10;complete(late);await saved;
    expect(state.session.value?.state.teams[0]?.round2Score).toBe(10);
    expect(state.session.value?.canManage).toBe(false);
    expect(state.session.value?.canManageViewers).toBe(false);
    expect(state.session.value?.awardPreview).toBeUndefined();
    await expect(state.command({action:"SCORE",teamNo:1,delta:10})).resolves.toBe(false);
    expect(raceApi.command).toHaveBeenCalledTimes(1);
  });
  it("断网保留确认画面，权限失效清除画面且卸载停止轮询",async()=>{
    vi.mocked(raceApi.detail).mockResolvedValueOnce(session()).mockRejectedValueOnce(new TypeError("network")).mockRejectedValueOnce(new ApiError(403,"FORBIDDEN","权限已撤销"));
    const state=connect(); await flushPromises(); await state.refresh();
    expect(state.session.value).toBeDefined(); expect(state.connected.value).toBe(false);
    await state.refresh(); expect(state.session.value).toBeUndefined();
    wrapper?.unmount(); wrapper=undefined; await vi.advanceTimersByTimeAsync(5000); expect(raceApi.detail).toHaveBeenCalledTimes(3);
  });
  it("计分快照更新不重复申请背景签名，到期主动续签",async()=>{
    const value=ref(session()); value.value.state.leftBackground="left-file"; value.value.state.rightBackground="right-file";
    vi.mocked(raceApi.preview).mockResolvedValue({url:"https://private.example.test/short-lived",expiresIn:60});
    wrapper=mount(defineComponent({setup(){useRaceBackgrounds(value);return()=>null;}})); await flushPromises();
    const next=session(1); next.state.leftBackground="left-file"; next.state.rightBackground="right-file"; value.value=next; await flushPromises();
    expect(raceApi.preview).toHaveBeenCalledTimes(2); await vi.advanceTimersByTimeAsync(55000); expect(raceApi.preview).toHaveBeenCalledTimes(4);
  });
  it("打开设置后有人计分，仍提交打开时修订号以触发冲突检查",async()=>{
    vi.mocked(raceApi.update).mockResolvedValue(session(2));
    wrapper=mount(RaceEditor,{props:{session:session()},global:{stubs:{ElDialog:{template:"<div><slot /></div>"}}}});
    await wrapper.setProps({session:session(1)}); await wrapper.get("form").trigger("submit"); await flushPromises();
    expect(raceApi.update).toHaveBeenCalledWith("race-1",expect.objectContaining({revision:0,projectId:null}));
  });
});
describe("现场直接计分与原版展示",()=>{
  it("创建只保存名称，队伍在创建后单独设置",async()=>{
    vi.mocked(raceApi.create).mockResolvedValue("race-1");
    wrapper=mount(RaceEditor,{global:{stubs:{ElDialog:{template:"<div><slot /></div>"}}}});
    expect(wrapper.find('textarea').exists()).toBe(false);
    await wrapper.get('input').setValue('现场竞赛');await wrapper.get('form').trigger('submit');await flushPromises();
    expect(raceApi.create).toHaveBeenCalledWith({name:'现场竞赛',projectId:null,teams:[],revision:0,rulesVersion:2});
  });
  it("行内按钮绑定本队，名次变化保持行顺序，零分禁扣分",async()=>{
    const value=session();wrapper=mount(RaceScorePanel,{props:{session:value,disabled:false}});
    expect(wrapper.find('select').exists()).toBe(false);
    expect(wrapper.get('[data-team="3"] [aria-label$="减10分"]').attributes('disabled')).toBeDefined();
    await wrapper.get('[data-team="3"] [aria-label$="加30分"]').trigger('click');
    expect(wrapper.emitted('command')?.[0]).toEqual([{action:'SCORE',teamNo:3,delta:30}]);
    const next=session(1);next.state.teams[2]!.round2Score=30;await wrapper.setProps({session:next});
    expect(wrapper.findAll('.race-score-row').map(row=>row.attributes('data-team'))).toEqual(Array.from({length:10},(_,i)=>String(i+1)));
    expect(wrapper.get('[data-team="3"] .race-score-team').text()).toContain('当前第 1 名');
    await wrapper.get('[data-team="3"] [aria-label$="减10分"]').trigger('click');
    expect(wrapper.emitted('command')?.[1]).toEqual([{action:'SCORE',teamNo:3,delta:-10}]);
    await wrapper.setProps({disabled:true});expect(wrapper.findAll('.race-score-buttons button').every(button=>button.attributes('disabled')!==undefined)).toBe(true);
  });
  it("只向同源当前渲染器发送一次快照，两侧背景仍分别传递",async()=>{
    const value=session();wrapper=mount(RaceWall,{props:{state:value.state,name:value.name,backgrounds:{left:'left.png',right:'right.png'}}});
    const element=wrapper.get('iframe').element as HTMLIFrameElement;
    // 单元环境不加载 iframe 文档，只替换消息传输对象；真实渲染脚本在浏览器回归中执行。
    Object.defineProperty(element,'contentWindow',{value:window});
    const post=vi.spyOn(window,'postMessage');
    window.dispatchEvent(new MessageEvent('message',{origin:'https://external.invalid',source:element.contentWindow,data:{type:'race:projection-ready'}}));
    expect(post).not.toHaveBeenCalled();
    window.dispatchEvent(new MessageEvent('message',{origin:window.location.origin,source:element.contentWindow,data:{type:'race:projection-ready'}}));
    // 播放状态明确传递编辑与静态模式，背景和版本仍必须完整且只发送一次。
    expect(post).toHaveBeenCalledOnce();
    expect(post).toHaveBeenCalledWith({type:'race:demo-snapshot',snapshot:{demo:value.state,backgrounds:{left:'left.png',right:'right.png'},layouts:{},revision:0,resume:0,editing:false,still:true}},window.location.origin);
  });
});

/** 画布仅在素材加载并实际应用快照后回执，外站消息和未来版本均不算成功。 */
it('播放回执只接受同源当前 iframe，媒体失败不误报就绪',async()=>{
  const value=session(4);wrapper=mount(RaceWall,{props:{state:value.state,name:value.name,backgrounds:{left:'',right:''},revision:4,preflight:true}});
  const frame=wrapper.get('iframe').element as HTMLIFrameElement;Object.defineProperty(frame,'contentWindow',{value:window});
  const send=(type:string,revision?:number,origin=window.location.origin)=>window.dispatchEvent(new MessageEvent('message',{origin,source:window,data:{type,revision}}));
  send('race:projection-ready');send('race:projection-applied',5);send('race:projection-applied',4,'https://foreign.invalid');expect(wrapper.emitted('applied')).toBeUndefined();
  send('race:projection-error');expect(wrapper.emitted('status')?.at(-1)).toEqual(['ERROR']);
  send('race:projection-applied',4);expect(wrapper.emitted('applied')).toEqual([[4]]);expect(wrapper.emitted('status')?.at(-1)).toEqual(['READY']);
});

// 真实表单验证授权版本与删除确认；服务端权限和跨账号数据范围另由集成测试覆盖。
describe("指定查看员工与删除场次",()=>{
  it("跨部门选人、搜索及保存使用打开名单时的版本",async()=>{
    vi.mocked(raceApi.viewers).mockResolvedValue({revision:4,employeeIds:["employee-2"],employees:[{id:"employee-2",displayName:"播放员",departmentName:"执行部",available:true},{id:"employee-3",displayName:"协助员",departmentName:"设计部",available:true}]});
    vi.mocked(raceApi.saveViewers).mockResolvedValue(session(5));
    wrapper=mount(RaceViewersDialog,{props:{session:session()},global:{stubs:{ElDialog:{template:"<div><slot /></div>"}}}}); await flushPromises();
    await wrapper.get('input[type="search"]').setValue('设计部');
    expect(wrapper.findAll('input[type="checkbox"]')).toHaveLength(1);
    await wrapper.get('input[value="employee-3"]').setValue(true); await wrapper.setProps({session:session(7)});
    await wrapper.get('form').trigger('submit'); await flushPromises();
    expect(raceApi.saveViewers).toHaveBeenCalledWith('race-1',4,['employee-2','employee-3']);
    expect(wrapper.emitted('saved')?.[0]).toEqual([session(5)]);
  });
  it("员工目录加载失败不能保存空名单误撤授权",async()=>{
    vi.mocked(raceApi.viewers).mockRejectedValueOnce(new Error('暂时无法读取员工目录'));
    wrapper=mount(RaceViewersDialog,{props:{session:session()},global:{stubs:{ElDialog:{template:"<div><slot /></div>"}}}}); await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('暂时无法读取员工目录');
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined();
    await wrapper.get('form').trigger('submit'); expect(raceApi.saveViewers).not.toHaveBeenCalled();
  });
  async function control(readOnly=false) {
    const value=session(); value.canManage=!readOnly; value.canManageViewers=!readOnly;
    vi.mocked(raceApi.detail).mockResolvedValue(value); vi.mocked(raceApi.history).mockResolvedValue([]);
    // 这里验证业务授权与删除事务；浮层展开及真实菜单定位由浏览器回归覆盖。
    wrapper=mount(RaceControlView,{global:{stubs:{RouterLink:{template:'<a><slot /></a>'},ActionMenu:{template:'<div><slot name="primary"/><slot/></div>'},RaceWall:true,RaceBackgroundPanel:true}}}); await flushPromises();
    return wrapper;
  }
  it("取消删除不写入，确认后以当前版本删除并退出控制台",async()=>{
    // happy-dom 不实现原生确认框；这里只替换用户选择，真实对话框在浏览器回归中验证。
    const confirm=vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);vi.stubGlobal('confirm',confirm);vi.mocked(raceApi.remove).mockResolvedValue(undefined);
    await control();const button=wrapper!.findAll('button').find(b=>b.text()==='删除比赛场次')!;
    await button.trigger('click');expect(raceApi.remove).not.toHaveBeenCalled();
    await button.trigger('click');await flushPromises();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('成绩及审计记录保留'));
    expect(raceApi.remove).toHaveBeenCalledWith('race-1',0);expect(replace).toHaveBeenCalledWith('/races');
  });
  it("删除遇到计分冲突只复核，不自动重试删除",async()=>{
    await control();vi.mocked(raceApi.remove).mockRejectedValueOnce(new ApiError(409,'REVISION_CONFLICT','比赛已更新，请重新核对'));
    vi.mocked(raceApi.detail).mockResolvedValue(session(1));vi.stubGlobal('confirm',vi.fn(()=>true));
    await wrapper!.findAll('button').find(b=>b.text()==='删除比赛场次')!.trigger('click');await flushPromises();
    expect(wrapper!.get('[role="alert"]').text()).toContain('比赛已更新');expect(raceApi.remove).toHaveBeenCalledTimes(1);expect(replace).not.toHaveBeenCalled();
  });
  it("只读账号没有授权和删除入口",async()=>{
    await control(true);const buttons=wrapper!.findAll('button').map(button=>button.text());expect(buttons).not.toContain('删除比赛场次');expect(buttons).not.toContain('指定查看员工');
  });
});
