import { mount } from '@vue/test-utils';
import { reactive, nextTick } from 'vue';
import { beforeEach, expect, it, vi } from 'vitest';
import { useArtPreferences } from '../src/composables/useArtPreferences';
const session=reactive<{user:{id:string}|null}>({user:null});
vi.mock('../src/stores/auth',()=>({useAuthStore:()=>session}));
let sequence=0;
const Harness={setup(){return{p:useArtPreferences()};},template:'<input v-model="p.watermark" type="checkbox"/>'};
beforeEach(()=>{localStorage.clear();session.user={id:'art-account-'+ ++sequence};});
// 多个消费者共享本人展示状态，换人和重新挂载不能泄漏其他员工偏好或注入额外存储字段。
it('persists allowlisted settings and isolates accounts',async()=>{
 const first=session.user!.id;localStorage.setItem('runshang.art-preferences.v1:'+first,JSON.stringify({theme:'dark',roles:['SYSTEM_ADMIN']}));
 const wrapper=mount(Harness),other=mount(Harness);await wrapper.get('input').setValue(true);
 expect(other.get('input').element).toHaveProperty('checked',true);
 const stored=JSON.parse(localStorage.getItem('runshang.art-preferences.v1:'+first)!);expect(stored.theme).toBe('dark');expect(stored).not.toHaveProperty('roles');
 session.user={id:first+'-second'};await nextTick();expect(wrapper.get('input').element).toHaveProperty('checked',false);
 session.user={id:first};await nextTick();expect(wrapper.get('input').element).toHaveProperty('checked',true);wrapper.unmount();other.unmount();
 const again=mount(Harness);expect(again.get('input').element).toHaveProperty('checked',true);again.unmount();
});
it('remains usable when browser storage is unavailable',async()=>{
 const get=vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw Error('disabled');});
 const set=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('disabled');});
 const wrapper=mount(Harness);await wrapper.get('input').setValue(true);expect(wrapper.get('input').element).toHaveProperty('checked',true);wrapper.unmount();get.mockRestore();set.mockRestore();
});
