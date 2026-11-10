<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, ref } from "vue";
import { isRaceFinal, isRaceTiebreak, raceTeams, round2Complete, round2SingleQuestions, type RaceCommand, type RaceSession, type RaceTeam } from "../../api/races";

/** 计分行固定按队号排列，按钮始终携带本行队号，排名变化不会把另一队移到工作人员鼠标下。 */
const props=defineProps<{session:RaceSession;disabled:boolean}>();
const emit=defineEmits<{command:[value:RaceCommand];setup:[]}>();
const final=computed(()=>isRaceFinal(props.session.state));
const latest=computed(()=>props.session.state.rulesVersion===2),tiebreak=computed(()=>isRaceTiebreak(props.session.state));
const requiredPoints=ref(10);
const nextRequired=computed(()=>[...props.session.state.finalists].sort((a,b)=>a-b).find(no=>!props.session.state.requiredAnswered?.includes(no)));
// 已配题单的场次使用当前题的固定分值，提交判分与推进题号是同一条指令。
const plan=computed(()=>props.session.state.scenarioQuestionTypes);
const finalTiebreak=computed(()=>props.session.state.phase==='ROUND3_TIEBREAK' && !props.session.awardPreview);
const required=computed(()=>props.session.state.phase==='ROUND3' && props.session.state.finalSection!=='BUZZER');
const currentQuestion=computed(()=>{
  const state=props.session.state;
  if (props.session.awardPreview || (!plan.value && !finalTiebreak.value)) return undefined;
  if (tiebreak.value) return (state.tiebreakQuestions??0)+1;
  if (state.phase==='ROUND2' && !round2Complete(state)) return (state.round2Questions??0)+1;
  if (required.value && nextRequired.value!==undefined) return (state.requiredAnswered?.length??0)+1;
  if (state.phase==='ROUND3' && !required.value) return (state.finalQuestions??0)+1;
});
const scenarioType=computed(()=>props.session.state.phase==='ROUND2' && currentQuestion.value
  ? plan.value?.[currentQuestion.value-round2SingleQuestions-1] : undefined);
const deltas=computed(()=>!latest.value?[10,30,-10,-30]:tiebreak.value?[10,-10]
  :!final.value?(plan.value?scenarioType.value==='MULTIPLE'?[10,0]:[10,-10]:[10,-10,0])
  :props.session.state.finalSection==='BUZZER'?[20,-20]:[requiredPoints.value,-requiredPoints.value]);
const standings=computed(()=>raceTeams(props.session.state));
const teams=computed(()=>[...standings.value].sort((a,b)=>a.no-b.no));
const ranks=computed(()=>new Map(standings.value.map((team,index)=>[team.no,index+1])));
const points=(team:RaceTeam)=>final.value ? team.round3Score : team.round2Score;
const locked=(team:RaceTeam)=>{
  const state=props.session.state;
  if(props.disabled || props.session.awardPreview || !['ROUND2','ROUND3','ROUND2_TIEBREAK','ROUND3_TIEBREAK'].includes(state.phase) || state.finishers.includes(team.no))return true;
  if (plan.value && currentQuestion.value===undefined) return true;
  if(!latest.value)return false;
  if(tiebreak.value)return !state.tiebreakTeams?.includes(team.no);
  return state.phase==='ROUND3' && state.finalSection!=='BUZZER' && team.no!==nextRequired.value;
};
function score(team:RaceTeam,delta:number) {
  if(locked(team) || !latest.value && delta<0 && points(team)===0) return;
  // 零分答错与情景题记零的实际增量都可能为 0，记录判分原因以保留不同业务事实。
  const questionNo=currentQuestion.value;
  const result=delta===0?'情景多选未全部答对，记 0 分':delta>0?'答对，按本题分值加分':'答错，按本题分值扣分，最低为 0';
  emit('command',questionNo===undefined
    ? {action:'SCORE',teamNo:team.no,delta,...(latest.value?{reason:result}:{})}
    : {action:'JUDGE_QUESTION',questionNo,teamNo:team.no,delta});
}
function skipQuestion() {
  const questionNo=currentQuestion.value;
  if (props.disabled || required.value || questionNo===undefined || props.session.state.teams.length!==10) return;
  emit('command',{action:'JUDGE_QUESTION',questionNo,delta:0});
}
function undoJudgment() {
  if (props.disabled || !props.session.state.lastJudgment) return;
  const reason=window.prompt('撤销最近一题会还原分数、题号和比赛状态。请填写原因：')?.trim();
  if (reason) emit('command',{action:'UNDO_JUDGMENT',confirmed:true,reason});
}
</script>
<template><section class="race-score-panel">
  <div class="race-section-heading"><div><h2>{{ $t("现场计分") }}</h2><p class="race-help">{{ $t("按队号固定排列 · 当前排名随成绩更新 · 扣分最低为 0") }}</p></div></div>
  <div v-if="latest" class="race-scoring-context">
    <label v-if="required && nextRequired!==undefined">{{ $t('本队选择的必答分值') }}<ArtSelect v-model="requiredPoints"><option :value="10">10</option><option :value="30">30</option></ArtSelect></label>
    <p v-if="finalTiebreak" class="race-help">{{ $t('决赛加时每题 10 分，为多选抢答。仅同分队伍可判分，加时分单独保存。') }}</p>
    <p v-else-if="tiebreak && !session.awardPreview" class="race-help">{{ $t('仅同分队伍参加 10 分加赛，加赛成绩单独保存。') }}</p>
    <p v-else-if="!final" class="race-help">{{ $t('单选正确 +10，错误 −10；情景多选未全部答对时记 0 分。') }}</p>
    <p v-else-if="session.state.phase==='ROUND3' && !required" class="race-help">{{ plan?$t('多选抢答每题 20 分，提交判分或跳过后自动推进。'):$t('多选抢答每题 20 分；判分后点击完成本题。') }}</p>
    <p v-else-if="required" class="race-help">{{ $t('必答按队号依次进行，每队一题，五队完成后进入抢答。') }}</p>
    <div v-if="plan || finalTiebreak || session.state.lastJudgment" class="identity-actions">
      <strong v-if="currentQuestion!==undefined">{{ $t("第 {0} 题",[currentQuestion]) }}<template v-if="scenarioType"> · {{ scenarioType==='MULTIPLE'?$t("情景多选"):$t("情景单选") }}</template></strong>
      <strong v-else-if="session.state.phase==='ROUND2'">{{ $t("第二轮题单已完成") }}</strong>
      <button v-if="currentQuestion!==undefined && !required" type="button" class="secondary-action" :disabled="disabled || session.state.teams.length!==10" @click="skipQuestion">{{ $t("无人抢答 · 跳过本题") }}</button>
      <button v-if="session.state.lastJudgment" type="button" class="secondary-action" :disabled="disabled" @click="undoJudgment">{{ $t("撤销最近一题") }}</button>
    </div>
  </div>
  <div v-if="!teams.length" class="race-team-empty"><h3>{{ $t("比赛场次已创建，请设置参赛队伍") }}</h3><p class="race-help">{{ $t("保存队伍后，就可以逐队直接加减分。") }}</p><button v-if="session.canManage" class="primary-action" :disabled="disabled" @click="emit('setup')">{{ $t("设置参赛队伍") }}</button></div>
  <ol v-else class="race-score-list" :aria-label="$t('按队号排列的现场计分')">
    <li v-for="team in teams" :key="team.no" class="race-score-row" :data-team="team.no" :class="{locked:session.state.finishers.includes(team.no)}">
      <span class="race-score-number">{{ String(team.no).padStart(2,'0') }}</span><div class="race-score-team"><strong>{{ team.name }}</strong><span>{{ session.state.finishers.includes(team.no) ? $t("已达线 · 锁定计分") : $t("当前第 ")+ranks.get(team.no)+$t(" 名") }}</span></div>
      <strong class="race-score-value">{{ points(team) }}<small>{{ $t("分") }}<template v-if="Object.hasOwn(session.state.tiebreakScores || {},team.no)"> · {{ $t('加赛') }} {{ session.state.tiebreakScores?.[team.no] || 0 }}</template></small></strong>
      <div class="race-score-buttons"><button v-for="delta in deltas" :key="delta" type="button" :class="delta>=0 ? 'race-add-score' : 'race-deduct-score'" :aria-label="$t('{0}号队 {1} {2}{3}分',[team.no,team.name,$t(delta===0?'记':delta>0?'加':'减'),Math.abs(delta)])" :disabled="locked(team) || !latest && delta<0 && points(team)===0" @click="score(team,delta)">{{ delta===0?$t('记 0 分'):(delta>0?'+':'−')+Math.abs(delta) }}</button></div>
    </li>
  </ol>
  <p v-if="final" class="race-help">{{ latest?$t('100 分登顶或 25 道抢答完成即结束常规赛；同分加赛后确认奖项。'):$t("150 分达线。首队达线时其余四队无同分即结束；有同分则继续至第二队达线。") }}</p>
</section></template>
<style scoped>
/* 题型选择留在现场计分区，不改变固定队号；加赛分与常规分明确分开。 */
.race-scoring-context{padding:0 0 12px}.race-scoring-context label{display:flex;align-items:center;gap:12px;font-size:var(--rs-font-size-body)}.race-scoring-context :deep(.art-select){width:120px}
</style>
