<script setup lang="ts">
import type { EvaluationQuestion } from '../../api/projects';
/** 选项占比以全部答卷为分母；多选的各项比例独立，避免将选择次数误当人数。 */
defineProps<{questions:EvaluationQuestion[];total:number;scores:{code:string;count:number;average:number}[];choices:{code:string;option:string;count:number}[]}>();
</script>
<template><section><h3>已收集 {{ total }} 份答卷</h3><article v-for="question in questions.filter(item=>item.type!=='TEXT')" :key="question.code" class="survey-stat"><h4>{{ question.title }}</h4><template v-if="question.type==='SCORE'"><p v-for="score in scores.filter(item=>item.code===question.code)" :key="score.code">平均 {{ Number(score.average).toFixed(2) }} / 5 分 · {{ score.count }} 人作答</p></template><div v-for="choice in choices.filter(item=>item.code===question.code)" :key="choice.option"><p>{{ choice.option }}：{{ choice.count }} 人（占全部答卷 {{ total?Math.round(choice.count/total*100):0 }}%）</p><progress :value="choice.count" :max="total||1" :aria-label="question.title+'：'+choice.option" /></div></article><p class="identity-muted">多选题各选项分别统计，占比之和可以超过 100%。文字意见见下方答卷明细。</p></section></template>
<style scoped>
/* 汇总沿用业务面板层级，条形图附带人数与比例，不仅依靠颜色传达数据。 */
.survey-stat{padding:12px 0;border-bottom:1px solid var(--rs-border)}.survey-stat h4{margin:0 0 8px}.survey-stat p{font-size:14px}.survey-stat progress{width:100%;height:10px;accent-color:var(--rs-primary)}
</style>
