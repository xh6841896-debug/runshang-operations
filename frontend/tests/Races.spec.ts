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

// 仅替换传输层；测试真实组件与轮询生命周期，不依赖浏览器间共享 storage。
vi.mock("../src/api/races", async original => ({ ...await original<typeof import("../src/api/races")>(), raceApi: { detail:vi.fn(), command:vi.fn(), preview:vi.fn(), update:vi.fn(), create:vi.fn() } }));
vi.mock("../src/stores/auth",()=>({useAuthStore:()=>({can:()=>false})}));
function session(revision=0): RaceSession {
  return {id:"race-1",name:"单一窗口知识竞赛",projectId:null,projectName:null,revision,canManage:true,updatedAt:"2026-10-12T00:00:00Z",state:{phase:"ROUND2",teams:Array.from({length:10},(_,i)=>({no:i+1,name:`队伍${i+1}`,round2Score:0,round3Score:0})),finalists:[],finishers:[],leftBackground:null,rightBackground:null,reducedMotion:true}};
}
let wrapper:VueWrapper | undefined;
beforeEach(()=>{ vi.useFakeTimers(); vi.clearAllMocks(); });
afterEach(()=>{ wrapper?.unmount(); wrapper=undefined; vi.useRealTimers(); vi.unstubAllGlobals(); });
function connect() {
  let result!:ReturnType<typeof useRaceSession>;
  wrapper=mount(defineComponent({setup(){result=useRaceSession(ref("race-1"));return()=>null;}})); return result;
}
describe("赛事同步与冲突复核",()=>{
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
    expect(raceApi.create).toHaveBeenCalledWith({name:'现场竞赛',projectId:null,teams:[],revision:0});
  });
  it("行内按钮绑定本队，名次变化保持行顺序，零分禁扣分",async()=>{
    const value=session();wrapper=mount(RaceScorePanel,{props:{session:value,disabled:false}});
    expect(wrapper.find('select').exists()).toBe(false);
    expect(wrapper.get('[data-team="3"] [aria-label$="减10分"]').attributes('disabled')).toBeDefined();
    await wrapper.get('[data-team="3"] [aria-label$="加30分"]').trigger('click');
    expect(wrapper.emitted('command')?.[0]).toEqual([{action:'SCORE',teamNo:3,delta:30,reason:''}]);
    const next=session(1);next.state.teams[2]!.round2Score=30;await wrapper.setProps({session:next});
    expect(wrapper.findAll('.race-score-row').map(row=>row.attributes('data-team'))).toEqual(Array.from({length:10},(_,i)=>String(i+1)));
    expect(wrapper.get('[data-team="3"] .race-score-team').text()).toContain('当前第 1 名');
    await wrapper.get('[data-team="3"] [aria-label$="减10分"]').trigger('click');
    expect(wrapper.emitted('command')?.[1]).toEqual([{action:'SCORE',teamNo:3,delta:-10,reason:''}]);
    await wrapper.setProps({disabled:true});expect(wrapper.findAll('.race-score-buttons button').every(button=>button.attributes('disabled')!==undefined)).toBe(true);
  });
  it("只向同源当前渲染器发送一次快照，两侧背景仍分别传递",async()=>{
    const value=session();wrapper=mount(RaceWall,{props:{state:value.state,name:value.name,backgrounds:{left:'left.png',right:'right.png'}}});
    const element=wrapper.get('iframe').element as HTMLIFrameElement;
    // 单元环境不加载 iframe 文档，只替换消息传输对象；真实渲染脚本在浏览器回归中执行。
    Object.defineProperty(element,'contentWindow',{value:window});
    const post=vi.spyOn(window,'postMessage');
    window.dispatchEvent(new MessageEvent('message',{origin:'https://external.invalid',source:element.contentWindow,data:{type:'race:engine-ready'}}));
    expect(post).not.toHaveBeenCalled();
    window.dispatchEvent(new MessageEvent('message',{origin:window.location.origin,source:element.contentWindow,data:{type:'race:engine-ready'}}));
    expect(post).toHaveBeenCalledWith(expect.objectContaining({type:'race:snapshot',snapshot:{state:value.state,backgrounds:{left:'left.png',right:'right.png'}}}),window.location.origin);
  });
});
