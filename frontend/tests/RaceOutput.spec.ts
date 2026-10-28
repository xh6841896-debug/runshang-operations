import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import RaceOutput from '../src/components/races/RaceOutput.vue';
import { defaultRaceLayout } from '../src/api/races';

// 验证两屏适配计算；完整显示不裁切，拉伸模式与独立偏移不会改变另一块屏的配置。
it('不同输出尺寸分别计算完整显示与拉伸',()=>{
  const left=mount(RaceOutput,{props:{screen:'left',layout:{...defaultRaceLayout(),width:1920,height:1080}}});
  const right=mount(RaceOutput,{props:{screen:'right',layout:{...defaultRaceLayout(),fit:'STRETCH',zoom:90,offsetX:2}}});
  expect(parseFloat(left.get<HTMLElement>('.race-output-canvas').element.style.width)).toBeCloseTo(62.5);
  expect(right.get('.race-output-canvas').attributes('style')).toContain('width: 90%');
  expect(right.get('.race-output-canvas').attributes('style')).toContain('left: 52%');
  left.unmount();right.unmount();
});
