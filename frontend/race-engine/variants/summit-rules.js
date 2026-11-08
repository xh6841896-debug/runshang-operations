/** 第三关独立计分：从零开始，十分一阶，百分到顶；只在演示输入边界限制分数。 */
export const SUMMIT_MAX=100;
export const SUMMIT_STEP=10;
export const summitLevel=score=>Math.floor(score/SUMMIT_STEP);
export const boundedScore=value=>Math.max(0,Math.min(SUMMIT_MAX,Math.round(value)));

/** 只在新增登顶队伍时判断结束：首队登顶检查其余四队，存在同分则等第二队登顶，届时不再受余下同分影响。 */
export function resolveSummitAwards(teams,finishers){
  if(!finishers.length)return null;
  if(finishers.length===1){
    const remaining=teams.filter((_,index)=>index!==finishers[0]).map(team=>team.score);
    if(new Set(remaining).size<remaining.length)return null;
  }
  const standings=teams.map((team,index)=>({...team,index})).sort((a,b)=>b.score-a.score||a.index-b.index);
  return{firstPrize:standings.slice(0,2),secondPrize:standings.slice(2),reason:finishers.length===1?'distinct':'two-finishers'};
}
