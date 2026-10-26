import { inject, nextTick, watch, type Ref } from "vue";
import { routeLocationKey } from "vue-router";
/** 仅从当前页面匹配显式标识，不执行业务动作；用于结项风险和待办精确定位。 */
export function useRecordFocus(busy: Ref<boolean>) {
  const route=inject(routeLocationKey, undefined);
  const id=()=>typeof route?.query.focus === "string" ? route.query.focus : undefined;
  watch(busy, async value=>{if(!value && id()){await nextTick();document.getElementById(`record-${id()}`)?.scrollIntoView({block:"center",behavior:"smooth"});}});
  return id;
}
