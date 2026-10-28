import { mount, flushPromises } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { apiRequest } from '../src/api/http';
import SpreadsheetLayoutButton from '../src/components/projects/SpreadsheetLayoutButton.vue';

// 通过组件提交验证禁用列不会丢失键名、列标题和排版偏好能一起持久化。
vi.mock('../src/api/http',()=>({apiRequest:vi.fn()}));
afterEach(()=>vi.clearAllMocks());
it('修改标题与顺序，隐藏非必需列仍保留配置',async()=>{
  vi.mocked(apiRequest).mockResolvedValueOnce({revision:3,fields:['姓名','手机号'],required:['姓名'],configuration:{rowHeight:30,headerHeight:34,columns:[]}}).mockResolvedValueOnce({});
  const wrapper=mount(SpreadsheetLayoutButton,{props:{kind:'ROSTER'},global:{stubs:{ElDialog:{template:'<div><slot /></div>'}}}});
  await wrapper.get('button').trigger('click');await flushPromises();
  expect(wrapper.get('input[aria-label="显示姓名"]').attributes('disabled')).toBeDefined();
  await wrapper.get('input[aria-label="姓名列标题"]').setValue('参会姓名');
  await wrapper.get('input[aria-label="显示手机号"]').setValue(false);
  await wrapper.get('form').trigger('submit');await flushPromises();
  const call=vi.mocked(apiRequest).mock.calls[1]!;
  expect(call[0]).toBe('/spreadsheet-layouts/ROSTER');
  expect(JSON.parse(String(call[1]?.body))).toMatchObject({revision:3,configuration:{columns:[{key:'姓名',label:'参会姓名',enabled:true},{key:'手机号',enabled:false}]}});
  wrapper.unmount();
});
