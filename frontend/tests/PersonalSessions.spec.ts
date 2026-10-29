import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PersonalSessions from "../src/components/settings/PersonalSessions.vue";
const mocks=vi.hoisted(()=>({request:vi.fn()}));
vi.mock("../src/api/http",()=>({apiRequest:mocks.request}));
const sessions=[{id:'current-hash',device:'Chrome · Windows',createdAt:'2026-10-19T01:00:00Z',lastAccessedAt:'2026-10-19T02:00:00Z',current:true},{id:'other-hash',device:'Edge · Windows',createdAt:'2026-10-19T00:00:00Z',lastAccessedAt:'2026-10-19T01:00:00Z',current:false}];
beforeEach(()=>{vi.resetAllMocks();mocks.request.mockResolvedValue(sessions);});
afterEach(()=>vi.unstubAllGlobals());
/** 退出播放电脑可能中断现场画面，必须明确确认；当前会话仅使用原退出入口。 */
it('当前设备不可撤销，取消确认不会发送写请求',async()=>{
  const confirm=vi.fn(()=>false);vi.stubGlobal('confirm',confirm);const wrapper=mount(PersonalSessions);await flushPromises();
  expect(wrapper.findAll('li button')).toHaveLength(1);expect(wrapper.text()).toContain('当前设备');
  await wrapper.get('li button').trigger('click');expect(confirm).toHaveBeenCalledWith(expect.stringContaining('赛事播放页'));expect(mocks.request).toHaveBeenCalledTimes(1);wrapper.unmount();
});
it('只传本人列表的摘要标识，撤销成功后重新读取设备',async()=>{
  vi.stubGlobal('confirm',vi.fn(()=>true));const wrapper=mount(PersonalSessions);await flushPromises();
  mocks.request.mockResolvedValueOnce(undefined).mockResolvedValueOnce([sessions[0]]);
  await wrapper.get('li button').trigger('click');await flushPromises();
  expect(mocks.request).toHaveBeenCalledWith('/auth/sessions/other-hash',{method:'DELETE'});expect(wrapper.findAll('li')).toHaveLength(1);expect(wrapper.text()).toContain('已退出该设备');wrapper.unmount();
});
