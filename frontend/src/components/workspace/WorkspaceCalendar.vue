<script setup lang="ts">
import { computed, ref } from "vue";
import AppIcon from "../AppIcon.vue";

/** 日历只展示父组件已按权限读取的事件；本地日期计算避免 UTC 午夜导致日期错位；分页范围和读取失败不能伪装成完整空日程。 */
import type { CalendarEntry } from "../../api/workspace";
const props = defineProps<{ events: CalendarEntry[]; busy?: boolean; error?: string; partial?: boolean }>();
const emit = defineEmits<{ retry: [] }>();
const today = new Date(), month = ref(new Date(today.getFullYear(), today.getMonth(), 1)), selected = ref(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
function key(date: Date) { return date.getFullYear() + "-" + String(date.getMonth()+1).padStart(2,"0") + "-" + String(date.getDate()).padStart(2,"0"); }
const cells = computed(() => {
  const first = new Date(month.value.getFullYear(), month.value.getMonth(), 1), offset = (first.getDay()+6)%7, days = new Date(month.value.getFullYear(),month.value.getMonth()+1,0).getDate();
  return Array.from({length:offset+days},(_,index)=>index<offset ? null : new Date(first.getFullYear(),first.getMonth(),index-offset+1));
});
const selectedEvents = computed(() => props.events.filter(item=>item.date.slice(0,10)===key(selected.value)));
function hasEvent(date: Date) { return props.events.some(item=>item.date.slice(0,10)===key(date)); }
function turn(delta: number) { month.value = new Date(month.value.getFullYear(),month.value.getMonth()+delta,1); selected.value = month.value; }
function reset() { month.value = new Date(today.getFullYear(),today.getMonth(),1); selected.value = new Date(today.getFullYear(),today.getMonth(),today.getDate()); }
</script>
<template>
  <section class="calendar-card content-panel"><header class="widget-title"><h2><AppIcon name="calendar" :size="17" />日程日历</h2><button class="identity-link" @click="reset">今天</button></header><div class="calendar-body">
    <div class="calendar-month"><strong>{{ month.getFullYear() }} 年 {{ month.getMonth()+1 }} 月</strong><div><button class="icon-control" aria-label="上个月" @click="turn(-1)"><AppIcon name="chevron" class="previous" :size="16" /></button><button class="icon-control" aria-label="下个月" @click="turn(1)"><AppIcon name="chevron" :size="16" /></button></div></div>
    <div class="calendar-grid"><span v-for="day in ['一','二','三','四','五','六','日']" :key="day" class="calendar-week">{{ day }}</span><template v-for="(date,index) in cells" :key="index"><button v-if="date" class="calendar-day" :class="{selected:key(date)===key(selected),today:key(date)===key(today),'has-event':hasEvent(date)}" :aria-label="date.toLocaleDateString('zh-CN') + (hasEvent(date) ? '，有日程' : '')" :aria-pressed="key(date)===key(selected)" @click="selected = date">{{ date.getDate() }}<i v-if="hasEvent(date)" aria-hidden="true"></i></button><span v-else></span></template></div>
    <div class="calendar-agenda"><p>{{ selected.getMonth()+1 }} 月 {{ selected.getDate() }} 日<span v-if="!busy && !error"> · {{ selectedEvents.length }} 项安排</span></p><p v-if="busy" role="status">正在读取日程…</p><p v-else-if="error" class="calendar-error" role="alert">{{ error }} <button class="identity-link" @click="emit('retry')">重试</button></p><template v-else><p class="calendar-scope">最近 25 个可访问项目的活动及首页面待办</p><p v-if="partial" class="calendar-error" role="status">部分日程未能读取 <button class="identity-link" @click="emit('retry')">重试</button></p><p v-if="!selectedEvents.length" class="calendar-empty">当前范围内暂无安排</p></template><RouterLink v-for="event in selectedEvents" :key="event.id" :to="{path:'/projects/'+event.projectId,query:{tab:event.tab}}"><span class="calendar-event-mark"></span><span><strong>{{ event.name }}</strong><small>{{ event.kind }} · {{ event.projectName }}</small></span><AppIcon name="chevron" :size="14" /></RouterLink></div>
  </div></section>
</template>
<style scoped>
/* 日期按钮固定最小点击面积；侧栏收窄时仍保持七列，不挤出页面。 */
.calendar-card{min-width:0}.widget-title{display:flex;align-items:center;justify-content:space-between;padding:18px 22px;border-bottom:1px solid var(--rs-border)}.widget-title h2{display:flex;align-items:center;gap:9px;font-size:15px;margin:0}.widget-title h2 svg{color:var(--rs-primary)}.calendar-body{padding:20px}.calendar-month{display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;font-size:14px}.calendar-month>div{display:flex;gap:2px}.previous{transform:rotate(180deg)}.calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.calendar-week{text-align:center;color:var(--rs-text-secondary);font-size:12px;padding:8px 0}.calendar-day{position:relative;min-width:0;min-height:34px;border:0;border-radius:7px;background:transparent;color:var(--rs-text);cursor:pointer;font-size:12px;transition:background .18s,transform .18s}.calendar-day:hover{background:var(--rs-primary-soft,#e8f2fa);transform:translateY(-2px)}.calendar-day.today{font-weight:700;color:var(--rs-primary)}.calendar-day.selected{background:var(--rs-primary);color:white}.calendar-day i{position:absolute;width:3px;height:3px;background:var(--rs-orange,#a65f14);border-radius:50%;bottom:4px;left:calc(50% - 1.5px)}.calendar-day.selected i{background:white}.calendar-agenda{margin-top:20px;border-top:1px solid var(--rs-border);padding-top:16px}.calendar-agenda>p{font-size:12px;color:var(--rs-text-secondary);margin:0 0 12px}.calendar-agenda a{display:flex;align-items:center;gap:10px;padding:12px 0;color:var(--rs-text);text-decoration:none}.calendar-agenda a>span:nth-child(2){flex:1;min-width:0}.calendar-agenda strong{display:block;font-size:13px;font-weight:500;overflow-wrap:anywhere}.calendar-agenda small{display:block;font-size:11px;color:var(--rs-text-secondary);margin-top:5px}.calendar-event-mark{width:6px;height:6px;border-radius:50%;background:var(--rs-primary);flex-shrink:0}.calendar-empty{padding:14px 0}.calendar-agenda .calendar-scope{font-size:10px;line-height:1.7}.calendar-agenda .calendar-error{color:var(--rs-danger);line-height:1.7}.calendar-card .icon-control{width:30px;height:30px}
</style>
