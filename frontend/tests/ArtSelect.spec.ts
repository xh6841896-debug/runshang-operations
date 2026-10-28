import { afterEach, describe, expect, it } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { defineComponent, ref } from 'vue';
import ArtSelect from '../src/components/art/ArtSelect.vue';

// 验证真实 Element 面板与原生约束桥接，不用另一份选择器实现替代被测控件。
afterEach(()=>document.body.innerHTML='');
describe('ArtSelect 业务兼容',()=>{
 it('选项文字、数值模型和 change 目标保持一致',async()=>{
  const host=mount(defineComponent({components:{ArtSelect},setup(){return {value:ref(10),eventValue:ref('')};},template:'<label>每页条数<ArtSelect v-model="value" @change="eventValue=$event.target.value"><option :value="10">10 条</option><option :value="50">50 条</option></ArtSelect></label><p>{{typeof value}}:{{value}}:{{eventValue}}</p>'}),{attachTo:document.body});
  await host.get('.el-select__wrapper').trigger('click');await flushPromises();
  const option=Array.from(document.querySelectorAll('[role=option]')).find(node=>node.textContent==='50 条') as HTMLElement;expect(option).toBeTruthy();option.click();await flushPromises();
  expect(host.get('p').text()).toBe('number:50:50');expect(host.get('.el-select__placeholder').text()).toBe('50 条');host.unmount();
 });
 it('required 约束仍阻止空值提交',async()=>{
  const host=mount(defineComponent({components:{ArtSelect},setup(){return {value:ref('')};},template:'<form><label>归属<ArtSelect name="projectId" v-model="value" required><option value="">请选择</option><option value="project">项目</option></ArtSelect></label></form>'}),{attachTo:document.body});
  expect(host.get('form').element.checkValidity()).toBe(false);await host.get('.el-select__wrapper').trigger('click');await flushPromises();(Array.from(document.querySelectorAll('[role=option]')).find(node=>node.textContent==='项目') as HTMLElement).click();await flushPromises();
  expect(host.get('form').element.checkValidity()).toBe(true);expect(new FormData(host.get('form').element).get('projectId')).toBe('project');host.unmount();
 });
 it('受控 value 调用方在 change 时得到新值',async()=>{
  const wrapper=mount(ArtSelect,{props:{value:'a'},slots:{default:'<option value="a">甲</option><option value="b">乙</option>'},attachTo:document.body});
  await wrapper.get('.el-select__wrapper').trigger('click');await flushPromises();(Array.from(document.querySelectorAll('[role=option]')).find(node=>node.textContent==='乙') as HTMLElement).click();await flushPromises();
  const event=wrapper.emitted('change')![0]![0] as Event;expect((event.target as HTMLSelectElement).value).toBe('b');await wrapper.setProps({value:'a'});expect(wrapper.get('.el-select__placeholder').text()).toBe('甲');wrapper.unmount();
 });
});
