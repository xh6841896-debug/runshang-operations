<script setup lang="ts">
import { computed, ref } from "vue";
import { raceTeams, type RaceCommand, type RaceSession, type RaceTeam } from "../../api/races";

/** 计分行固定按队号排列，按钮始终携带本行队号，排名变化不会把另一队移到工作人员鼠标下。 */
const props=defineProps<{session:RaceSession;disabled:boolean}>();
const emit=defineEmits<{command:[value:RaceCommand];setup:[]}>();
const reason=ref("");
const final=computed(()=>['ROUND3','AWARDS'].includes(props.session.state.phase));
const standings=computed(()=>raceTeams(props.session.state));
const teams=computed(()=>[...standings.value].sort((a,b)=>a.no-b.no));
const ranks=computed(()=>new Map(standings.value.map((team,index)=>[team.no,index+1])));
const points=(team:RaceTeam)=>final.value ? team.round3Score : team.round2Score;
const locked=(team:RaceTeam)=>props.disabled || !['ROUND2','ROUND3'].includes(props.session.state.phase) || props.session.state.finishers.includes(team.no);
function score(team:RaceTeam,delta:number) {
  if(locked(team) || delta<0 && points(team)===0) return;
  emit('command',{action:'SCORE',teamNo:team.no,delta,reason:reason.value.trim()});
}
</script>
<template><section class="race-score-panel">
  <div class="race-section-heading"><div><h2>现场计分</h2><p class="race-help">按队号固定排列 · 当前排名随成绩更新 · 扣分最低为 0</p></div><button v-if="session.canManage && teams.length" class="secondary-action" :disabled="disabled" @click="emit('setup')">队伍设置</button></div>
  <div v-if="!teams.length" class="race-team-empty"><h3>比赛场次已创建，请设置参赛队伍</h3><p class="race-help">保存队伍后，就可以逐队直接加减分。</p><button v-if="session.canManage" class="primary-action" :disabled="disabled" @click="emit('setup')">设置参赛队伍</button></div>
  <ol v-else class="race-score-list" aria-label="按队号排列的现场计分">
    <li v-for="team in teams" :key="team.no" class="race-score-row" :data-team="team.no" :class="{locked:session.state.finishers.includes(team.no)}">
      <span class="race-score-number">{{ String(team.no).padStart(2,'0') }}</span><div class="race-score-team"><strong>{{ team.name }}</strong><span>{{ session.state.finishers.includes(team.no) ? '已达线 · 锁定计分' : '当前第 '+ranks.get(team.no)+' 名' }}</span></div>
      <strong class="race-score-value">{{ points(team) }}<small>分</small></strong>
      <div class="race-score-buttons"><button v-for="delta in [10,30,-10,-30]" :key="delta" type="button" :class="delta>0 ? 'race-add-score' : 'race-deduct-score'" :aria-label="`${team.no}号队 ${team.name} ${delta>0?'加':'减'}${Math.abs(delta)}分`" :disabled="locked(team) || delta<0 && points(team)===0" @click="score(team,delta)">{{ delta>0?'+':'−' }}{{ Math.abs(delta) }}</button></div>
    </li>
  </ol>
  <details v-if="teams.length" class="race-score-note"><summary>计分备注（选填）</summary><label>本次计分备注<input v-model="reason" maxlength="1000" :disabled="disabled" placeholder="备注随每次计分保存，供后续复核" /></label></details>
  <p v-if="final" class="race-help">150 分达线。首队达线时其余四队无同分即结束；有同分则继续至第二队达线。</p>
</section></template>
