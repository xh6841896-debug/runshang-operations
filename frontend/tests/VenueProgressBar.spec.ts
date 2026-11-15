import { mount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import VenueProgressBar from '../src/components/projects/VenueProgressBar.vue';

afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
/** 服务端值可以瞬时完成，但可视填充须经过中间帧；辅助技术仍读取真实完成量。 */
it('快速完成仍平滑经过中间帧，未知比例不公布伪百分比',async()=>{
  let paint:FrameRequestCallback=()=>{},now=0;
  vi.spyOn(performance,'now').mockImplementation(()=>now);
  vi.stubGlobal('matchMedia',()=>({matches:false}));vi.stubGlobal('requestAnimationFrame',(work:FrameRequestCallback)=>{paint=work;return 1;});vi.stubGlobal('cancelAnimationFrame',()=>{});
  const wrapper=mount(VenueProgressBar,{props:{label:'真实进度',value:0,max:3}});
  await wrapper.setProps({value:3});now=210;paint(now);await nextTick();
  const middle=Number(wrapper.find('span').element.style.transform.match(/[\d.]+/)?.[0]);expect(middle).toBeGreaterThan(0);expect(middle).toBeLessThan(1);
  expect(wrapper.attributes('aria-valuenow')).toBe('3');now=450;paint(now);await nextTick();expect(wrapper.find('span').element.style.transform).toBe('scaleX(1)');
  await wrapper.setProps({value:undefined});expect(wrapper.attributes('aria-valuenow')).toBeUndefined();expect(wrapper.classes()).toContain('waiting');wrapper.unmount();
});
