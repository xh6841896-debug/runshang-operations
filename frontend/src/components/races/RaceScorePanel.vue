<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed } from "vue";
import { raceTeams, type RaceCommand, type RaceSession, type RaceTeam } from "../../api/races";

/** 计分行固定按队号排列，按钮始终携带本行队号，排名变化不会把另一队移到工作人员鼠标下。 */
const props=defineProps<{session:RaceSession;disabled:boolean}>();
const emit=defineEmits<{command:[value:RaceCommand];setup:[]}>();
const final=computed(()=>['ROUND3','AWARDS'].includes(props.session.state.phase));
const standings=computed(()=>raceTeams(props.session.state));
const teams=computed(()=>[...standings.value].sort((a,b)=>a.no-b.no));
const ranks=computed(()=>new Map(standings.value.map((team,index)=>[team.no,index+1])));
const points=(team:RaceTeam)=>final.value ? team.round3Score : team.round2Score;
const locked=(team:RaceTeam)=>props.disabled || !['ROUND2','ROUND3'].includes(props.session.state.phase) || props.session.state.finishers.includes(team.no);
function score(team:RaceTeam,delta:number) {
  if(locked(team) || delta<0 && points(team)===0) return;
  emit('command',{action:'SCORE',teamNo:team.no,delta});
}
</script>
<template><section class="race-score-panel">
  <div class="race-section-heading"><div><h2>{{ $t("现场计分") }}</h2><p class="race-help">{{ $t("按队号固定排列 · 当前排名随成绩更新 · 扣分最低为 0") }}</p></div></div>
  <div v-if="!teams.length" class="race-team-empty"><h3>{{ $t("比赛场次已创建，请设置参赛队伍") }}</h3><p class="race-help">{{ $t("保存队伍后，就可以逐队直接加减分。") }}</p><button v-if="session.canManage" class="primary-action" :disabled="disabled" @click="emit('setup')">{{ $t("设置参赛队伍") }}</button></div>
  <ol v-else class="race-score-list" :aria-label="$t('按队号排列的现场计分')">
    <li v-for="team in teams" :key="team.no" class="race-score-row" :data-team="team.no" :class="{locked:session.state.finishers.includes(team.no)}">
      <span class="race-score-number">{{ String(team.no).padStart(2,'0') }}</span><div class="race-score-team"><strong>{{ team.name }}</strong><span>{{ session.state.finishers.includes(team.no) ? $t("已达线 · 锁定计分") : $t("当前第 ")+ranks.get(team.no)+$t(" 名") }}</span></div>
      <strong class="race-score-value">{{ points(team) }}<small>{{ $t("分") }}</small></strong>
      <div class="race-score-buttons"><button v-for="delta in [10,30,-10,-30]" :key="delta" type="button" :class="delta>0 ? 'race-add-score' : 'race-deduct-score'" :aria-label="$t('{0}号队 {1} {2}{3}分',[team.no,team.name,delta>0?'加':'减',Math.abs(delta)])" :disabled="locked(team) || delta<0 && points(team)===0" @click="score(team,delta)">{{ delta>0?'+':'−' }}{{ Math.abs(delta) }}</button></div>
    </li>
  </ol>
  <p v-if="final" class="race-help">{{ $t("150 分达线。首队达线时其余四队无同分即结束；有同分则继续至第二队达线。") }}</p>
</section></template>
