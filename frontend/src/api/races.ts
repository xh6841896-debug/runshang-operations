import { apiRequest } from "./http";

/** 场次独立创建，项目关联选填；两侧屏只读取这一份服务端快照，背景标识分别保存。 */
export type RacePhase = "ROUND2" | "ROUND2_TIEBREAK" | "QUALIFIED" | "ROUND3" | "ROUND3_TIEBREAK" | "FINAL_REVIEW" | "AWARDS";
export type RaceScreen = "left" | "right";
// 仅决定两侧屏输出内容，历史场次未配置时沿用正式画面。
export type RaceScreenPresentation = "LIVE" | "CLASSIC" | "STEPS" | "MOUNTAIN";
export const racePresentationNames: Record<RaceScreenPresentation,string> = {
  LIVE:"正式画面", CLASSIC:"线上原版", STEPS:"台阶动画版", MOUNTAIN:"山体 3D 版",
};
// 彩排快照只含示例队伍，切换版本时继续沿用同一份演示进度。
export type RaceDemoPhase = "ROUND2" | "QUALIFIED" | "ROUND3" | "AWARDS";
export interface RaceDemoState {
  phase:RaceDemoPhase; teams:RaceTeam[]; finalists:number[]; awards:RaceAwards|null;
}
export type RaceDemoAction = {demoAction:RaceDemoPhase|"RESET"} | {demoAction:"SCORE";teamNo:number;delta:number};
export const raceDemoPhases: ReadonlyArray<{phase:RaceDemoPhase;label:string}> = [
  {phase:"ROUND2",label:"第二环节"}, {phase:"QUALIFIED",label:"五强晋级"},
  {phase:"ROUND3",label:"第三环节"}, {phase:"AWARDS",label:"颁奖"},
];
// 已保存旧投屏模式的场次在第一次写入彩排前也能显示默认第二环节榜单。
export const defaultRaceDemo = ():RaceDemoState => ({phase:"ROUND2",finalists:[],awards:null,
  teams:Array.from({length:10},(_,i)=>({no:i+1,name:`演示队伍 ${String(i+1).padStart(2,"0")}`,round2Score:180-i*10,round3Score:0}))});
export interface RaceTeam { no: number; name: string; round2Score: number; round3Score: number }
export interface RaceElementPosition {x:number;y:number}
export interface RaceScreenLayout {width:number;height:number;fit:"CONTAIN"|"COVER"|"STRETCH";zoom:number;offsetX:number;offsetY:number;elements?:Record<string,RaceElementPosition>}
// 旧快照默认沿用原生画布；两屏的布局保存在同一份比赛快照中。
export const defaultRaceLayout=():RaceScreenLayout=>({width:1280,height:1152,fit:"CONTAIN",zoom:100,offsetX:0,offsetY:0,elements:{}});
export type RaceScenarioType = "SINGLE" | "MULTIPLE";
export interface RaceAwards { firstPrize: number[]; secondPrize: number[]; thirdPrize: number[] }
export interface RaceState { rulesVersion?:number;finalSection?:"REQUIRED"|"BUZZER";finalQuestions?:number;requiredAnswered?:number[];tiebreakTeams?:number[];tiebreakScores?:Record<number,number>;leftLayout?:RaceScreenLayout; rightLayout?:RaceScreenLayout; phase: RacePhase; teams: RaceTeam[]; finalists: number[]; finishers: number[]; leftBackground: string | null; rightBackground: string | null; reducedMotion: boolean;
  scenarioQuestionTypes?: RaceScenarioType[] | null;
  round2Questions?: number;
  tiebreakQuestions?: number;
  lastJudgment?: object | null;
  awards?: RaceAwards | null;
  screenPresentation?: RaceScreenPresentation;
  screenDemo?: RaceDemoState|null;
}
// 待发布名单是管理端预览，投屏以 state.awards 和已发布阶段为准。
export interface RaceSession { id: string; name: string; projectId: string | null; projectName: string | null; revision: number; state: RaceState; awardPreview?: RaceAwards; canManage: boolean; canManageViewers?: boolean; updatedAt: string }
/** 点名授权只允许查看和播放；员工目录与授权名单仅向场次管理员返回。 */
export interface RaceViewers { revision: number; employeeIds: string[]; employees: { id: string; displayName: string; departmentName: string; available: boolean }[] }
export interface RaceInput { name: string; projectId: string | null; teams: string[]; revision: number;rulesVersion?:number;scenarioQuestionTypes?:RaceScenarioType[] }
export interface RaceCommand { action: "SCORE" | "QUALIFY" | "START_FINAL" | "RESET" | "RESET_FINAL" | "MOTION" | "START_TIEBREAK" | "START_BUZZER" | "NEXT_QUESTION" | "CONFIRM_AWARDS" | "JUDGE_QUESTION" | "UNDO_JUDGMENT"; teamNo?: number; delta?: number; confirmed?: boolean; reducedMotion?: boolean; reason?: string; questionNo?: number }
export const racePhaseNames: Record<RacePhase, string> = { ROUND2: "第二环节",ROUND2_TIEBREAK:"晋级加赛", QUALIFIED: "晋级展示", ROUND3: "第三环节",ROUND3_TIEBREAK:"决赛加赛",FINAL_REVIEW:"结果复核", AWARDS: "颁奖展示" };
// 分界同分以加赛成绩裁定，稳定队号只用于显示；后端仍是唯一计分与阶段裁定来源。
export const isRaceFinal=(state:RaceState)=>['ROUND3','ROUND3_TIEBREAK','FINAL_REVIEW','AWARDS'].includes(state.phase);
export const isRaceTiebreak=(state:RaceState)=>state.phase.endsWith('_TIEBREAK');
export const racePoints=(state:RaceState,team:RaceTeam)=>isRaceFinal(state)?team.round3Score:team.round2Score;
// 赛前只配置情景小题，前二十题固定为单选；同一个题单决定结束条件和满格刻度。
export const round2SingleQuestions=20;
export const round2Complete=(state:RaceState)=>!state.scenarioQuestionTypes
  || (state.round2Questions??0)===round2SingleQuestions+state.scenarioQuestionTypes.length;
export interface RaceHistory { action: string; phase: RacePhase; teamName: string | null; delta: number | null; reason: string; actorName: string; occurredAt: string }
/** 已应用版本由播放渲染器确认；网页心跳不能替代现场视频信号与实体屏检查。 */
export type RacePlaybackState = "STARTING" | "READY" | "ERROR" | "STATIC" | "CALIBRATION" | "EMPTY";
export interface RaceOutputMetrics {viewportWidth:number;viewportHeight:number;screenWidth:number;screenHeight:number;pixelRatio:number}
export interface RacePlaybackReport { receivedRevision:number; appliedRevision:number; state:RacePlaybackState; visible:boolean; fullscreen:boolean; screen:"both"|"left"|"right";metrics?:RaceOutputMetrics }
export interface RacePlaybackStatus { serverRevision:number; players:{employeeName:string;reportedAt:number;online:boolean;playback:RacePlaybackReport}[] }
const json = (value: unknown): RequestInit => ({ body: JSON.stringify(value) });
// 局域网 HTTP 下 randomUUID 可能不可用，使用浏览器随机源生成同样格式的指令编号。
function commandId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes=crypto.getRandomValues(new Uint8Array(16)); bytes[6]=(bytes[6]!&15)|64; bytes[8]=(bytes[8]!&63)|128;
  const text=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(''); return `${text.slice(0,8)}-${text.slice(8,12)}-${text.slice(12,16)}-${text.slice(16,20)}-${text.slice(20)}`;
}
export const raceApi = {
  presentation:(id:string,revision:number,presentation:RaceScreenPresentation,action?:RaceDemoAction)=>apiRequest<RaceSession>(`/races/${id}/presentation`,{method:"PUT",...json({revision,presentation,...action})}),
  layouts:(id:string,revision:number,left:RaceScreenLayout,right:RaceScreenLayout)=>apiRequest<RaceSession>(`/races/${id}/layouts`,{method:"PUT",...json({revision,left,right})}),
  playbackStatus: (id:string) => apiRequest<RacePlaybackStatus>(`/races/${id}/playback`),
  reportPlayback: (id:string,report:RacePlaybackReport) => apiRequest<{serverRevision:number}>(`/races/${id}/playback`,{method:"POST",...json(report)}),
  // 仅请求当前分页；服务端继续限制条数并核对场次查看范围。
  list: (search: string, page: number, pageSize=25) => apiRequest<{ items: RaceSession[]; total: number; page: number;pageSize:number }>(`/races?${new URLSearchParams({ search, page: String(page),pageSize:String(pageSize) })}`),
  detail: (id: string, signal?: AbortSignal) => apiRequest<RaceSession>(`/races/${id}`, { signal, cache: "no-store" }),
  history: (id: string) => apiRequest<RaceHistory[]>(`/races/${id}/history`),
  create: (input: RaceInput) => apiRequest<string>("/races", { method: "POST", ...json(input) }),
  update: (id: string, input: RaceInput) => apiRequest<RaceSession>(`/races/${id}`, { method: "PUT", ...json(input) }),
  viewers: (id: string) => apiRequest<RaceViewers>(`/races/${id}/viewers`, { cache: "no-store" }),
  saveViewers: (id: string, revision: number, employeeIds: string[]) => apiRequest<RaceSession>(`/races/${id}/viewers`, { method: "PUT", ...json({ revision, employeeIds }) }),
  // 删除也提交确认时的修订号；若期间发生计分，必须复核后重新确认。
  remove: (id: string, revision: number) => apiRequest<void>(`/races/${id}`, { method: "DELETE", ...json({ revision }) }),
  // 同一次操作的编号随请求体传入，服务端在行锁内去重，重试不会再次加分。
  command: (id: string, revision: number, command: RaceCommand, idempotencyKey = commandId()) => apiRequest<RaceSession>(`/races/${id}/commands`, { method: "POST", ...json({ ...command, revision, commandId:idempotencyKey }) }),
  policy: () => apiRequest<{ available: boolean; maxBytes: number; maxImagePixels: number; extensions: string[] }>("/races/file-policy"),
  upload: (id: string, screen: RaceScreen, revision: number, file: File) => {
    const body = new FormData(); body.append("file", file); body.append("revision", String(revision));
    return apiRequest<RaceSession>(`/races/${id}/backgrounds/${screen}`, { method: "POST", body });
  },
  clearBackground: (id: string, screen: RaceScreen, revision: number) => apiRequest<RaceSession>(`/races/${id}/backgrounds/${screen}?revision=${revision}`, { method: "DELETE" }),
  preview: (id: string, file: string) => apiRequest<{ url: string; expiresIn: number }>(`/races/${id}/backgrounds/${file}/preview`, { method: "POST" }),
};
/** 达线队伍按先后展示，其余同奖队伍按分数、队号稳定排列；晋级展示保留第二环节分数。 */
export function raceTeams(state: RaceState): RaceTeam[] {
  // 确认后按后台保存的名单展示，不用清空后的加赛分重排名次。
  const confirmed=state.phase==="QUALIFIED"?state.finalists:state.phase==="AWARDS" && state.awards
    ? [...state.awards.firstPrize,...state.awards.secondPrize] : undefined;
  if (confirmed) return confirmed.flatMap(no=>state.teams.find(team=>team.no===no)??[]);
  const final = isRaceFinal(state);
  const teams = ["ROUND2","ROUND2_TIEBREAK"].includes(state.phase) ? state.teams : state.teams.filter(t => state.finalists.includes(t.no));
  return [...teams].sort((a, b) => {
    if (final) {
      const ai = state.finishers.indexOf(a.no), bi = state.finishers.indexOf(b.no);
      if (ai >= 0 || bi >= 0) return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
    }
    return (final ? b.round3Score - a.round3Score : b.round2Score - a.round2Score)
      || (state.rulesVersion===2?(state.tiebreakScores?.[b.no]||0)-(state.tiebreakScores?.[a.no]||0):0) || a.no - b.no;
  });
}
