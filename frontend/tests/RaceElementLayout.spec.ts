import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defaultRaceLayout, type RaceState } from '../src/api/races';
import { copyRaceLayout, moveRaceElement, raceElementDefinitions, raceElementPosition } from '../src/utils/raceLayout';
import RaceStage from '../src/components/races/RaceStage.vue';
import RaceWall from '../src/components/races/RaceWall.vue';

// 定向验证坐标草稿隔离与真实舞台交互；不运行或模拟整站业务流程。
describe('赛事元素校准',()=>{
  it('队名和进度独立保存，修改不污染另一侧和原草稿',()=>{
    const left=defaultRaceLayout(),right=copyRaceLayout(left),elements=raceElementDefinitions(true);
    const name=elements.find(item=>item.id==='final-name-1')!,bar=elements.find(item=>item.id==='final-progress-1')!;
    const moved=moveRaceElement(left,name,{x:30,y:60});
    expect(moved.elements?.[name.id]).toEqual({x:30,y:60});
    expect(raceElementPosition(bar,moved)).toEqual({x:bar.x,y:bar.y});
    expect(left.elements).toEqual({});expect(right.elements).toEqual({});
  });
  it('缩放后仍使用相对坐标，拖出画布会保留可选范围',()=>{
    const name=raceElementDefinitions(true).find(item=>item.id==='final-name-1')!;
    const layout=moveRaceElement({...defaultRaceLayout(),width:1920,height:1080},name,{x:-5,y:200});
    expect(layout.elements?.[name.id]).toEqual({x:0,y:90});
    expect(moveRaceElement(layout,name,{x:NaN,y:20})).toBe(layout);
  });
  it('真实画面仅在校准模式允许方向键微调',async()=>{
    const state:RaceState={rulesVersion:2,phase:'ROUND3',finalSection:'REQUIRED',teams:Array.from({length:10},(_,i)=>({no:i+1,name:`队伍${i+1}`,round2Score:0,round3Score:0})),finalists:[1,2,3,4,5],finishers:[],leftBackground:null,rightBackground:null,reducedMotion:false};
    const wrapper=mount(RaceStage,{props:{state,name:'校准彩排',screen:'left',layout:defaultRaceLayout()}});
    // 新赛制仍使用原版 iframe，只有引擎报告真实几何后才生成校准手柄。
    expect(wrapper.get('iframe').attributes('src')).toContain('race-engine/variants/index.html?variant=steps');
    expect(wrapper.find('[data-element="final-name-1"]').exists()).toBe(false);
    expect(wrapper.emitted('move')).toBeUndefined();
    await wrapper.setProps({editable:true});
    wrapper.findComponent(RaceWall).vm.$emit('bounds',{'final-name-1':{x:5,y:70,width:17,height:20}},'left');
    await wrapper.vm.$nextTick();
    await wrapper.get('[data-element="final-name-1"]').trigger('keydown',{key:'ArrowRight',shiftKey:true});
    const saved=wrapper.emitted('move')?.[0]?.[0] as ReturnType<typeof defaultRaceLayout>;
    expect(saved.elements?.['final-name-1']?.x).toBeCloseTo(5.781,3);
    expect(saved.elements?.['final-progress-1']).toBeUndefined();wrapper.unmount();
  });
});
