import { defaultRaceLayout, type RaceElementPosition, type RaceScreenLayout } from '../api/races';

/** 校准坐标属于设计画布，按排名槽位保存；队名与进度可独立移动，刷新后不依赖浏览器本地存储。 */
export interface RaceElementDefinition {id:string;label:string;x:number;y:number;width:number;height:number;kind:'title'|'subtitle'|'row'|'name'|'progress';slot?:number}
export function raceElementDefinitions(columns:boolean,count=10):RaceElementDefinition[] {
  const heading:RaceElementDefinition[]=[
    {id:'stage-title',label:'环节标题',x:6,y:6,width:88,height:7,kind:'title'},
    {id:'stage-subtitle',label:'环节说明',x:6,y:14,width:88,height:4,kind:'subtitle'},
  ];
  if(columns)return [...heading,...Array.from({length:5},(_,i)=>[
    {id:`final-name-${i+1}`,label:`第 ${i+1} 名队名框`,x:4.2+i*18.6,y:77,width:17.2,height:10,kind:'name' as const,slot:i},
    {id:`final-progress-${i+1}`,label:`第 ${i+1} 名进度条`,x:8.9+i*18.6,y:34,width:7.8,height:38,kind:'progress' as const,slot:i},
  ]).flat()];
  const height=Math.min(5.6,66/Math.max(1,count)),gap=Math.min(6.8,70/Math.max(1,count));
  return [...heading,...Array.from({length:count},(_,i)=>({id:`round2-row-${i+1}`,label:`第 ${i+1} 名排名行`,x:6,y:23+i*gap,width:88,height,kind:'row' as const,slot:i}))];
}
export function copyRaceLayout(layout?:RaceScreenLayout):RaceScreenLayout {
  const source=layout || defaultRaceLayout();
  return {...source,elements:Object.fromEntries(Object.entries(source.elements || {}).map(([key,value])=>[key,{...value}]))};
}
export function raceElementPosition(element:RaceElementDefinition,layout:RaceScreenLayout):RaceElementPosition {
  const position=layout.elements?.[element.id] || element;
  // 校准在设计画布内限制边界，避免将元素拖出画面后无法再次选中；不将坐标解释为任意 CSS。
  return {x:Math.max(0,Math.min(100-element.width,position.x)),y:Math.max(0,Math.min(100-element.height,position.y))};
}
export function moveRaceElement(layout:RaceScreenLayout,element:RaceElementDefinition,position:RaceElementPosition):RaceScreenLayout {
  if(!Number.isFinite(position.x)||!Number.isFinite(position.y))return layout;
  const next=copyRaceLayout(layout),bounded=raceElementPosition(element,{...next,elements:{[element.id]:position}});
  next.elements![element.id]={x:Math.round(bounded.x*1000)/1000,y:Math.round(bounded.y*1000)/1000};
  return next;
}
