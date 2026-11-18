import { afterEach, expect, it, vi } from 'vitest';
import { createVenueProgress } from '../src/venue/progress';
import { mount } from '@vue/test-utils';
import { venueProgressKey } from '../src/venue/progress';
import VenueOperationProgress from '../src/components/projects/VenueOperationProgress.vue';
import { createObject, layoutIssues, newDocument } from '../src/venue/layout';
import { cameraIssue } from '../src/venue/camera';
import { snapDrag } from '../src/venue/measurement';

afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});

/** 完成与失败按各自时长收起，新任务和已卸载页面不能被旧倒计时清除。 */
it('结束消息自动收起，运行中与后发任务保持显示，卸载清理倒计时',async()=>{
  vi.useFakeTimers();const progress=createVenueProgress();
  const wrapper=mount(VenueOperationProgress,{global:{provide:{[venueProgressKey as symbol]:progress}}});
  progress.start('保存',['提交']).finish('已保存');await vi.advanceTimersByTimeAsync(2999);expect(progress.current.value?.status).toBe('done');
  await vi.advanceTimersByTimeAsync(1);expect(progress.current.value).toBeUndefined();
  progress.start('上传',['扫描']).fail('网络断开');await vi.advanceTimersByTimeAsync(7999);expect(progress.current.value?.status).toBe('failed');
  await vi.advanceTimersByTimeAsync(1);expect(progress.current.value).toBeUndefined();
  progress.start('旧消息',['提交']).finish('完成');await vi.advanceTimersByTimeAsync(2000);
  const latest=progress.start('新上传',['扫描']);await vi.advanceTimersByTimeAsync(10000);expect(progress.current.value?.status).toBe('running');
  latest.finish('新上传成功');wrapper.unmount();await vi.advanceTimersByTimeAsync(3000);expect(progress.current.value?.message).toBe('新上传成功');
});
/** 慢操作只能依据实际阶段前进，失败保留已完成阶段；旧请求不能把新请求显示成成功。 */
it('阶段等待、失败与后发任务互不冒充完成',async()=>{
  vi.stubGlobal('requestAnimationFrame',(work:()=>void)=>{work();return 1;});
  const progress=createVenueProgress(),first=progress.start('保存',['整理','上传','确认']);
  await first.step(1);expect(progress.current.value?.completed).toBe(1);
  first.fail('网络断开');expect(progress.current.value?.status).toBe('failed');expect(progress.current.value?.completed).toBe(1);
  const second=progress.start('重新保存',['上传','确认']);first.finish('已保存');
  expect(progress.current.value?.status).toBe('running');progress.dismiss();expect(progress.current.value).toBeDefined();
  second.finish('已保存');progress.dismiss();expect(progress.current.value).toBeUndefined();
});
/** 装修网格的外接框可能覆盖整个房间，不能让它阻止相机进入或吸走桌椅。 */
it('地毯和吊顶细节不成为布置障碍或吸附参照',()=>{
  const doc=newDocument();doc.room.grid=.1;
  const decoration=createObject('CUSTOM',6,9,{width:12,length:18,height:3.5,locked:true,role:'structure',model:{vertices:[-.5,0,-.5,.5,0,-.5,.5,1,.5,-.5,1,.5],indices:[0,1,2,0,2,3],decorative:true}});
  const table=createObject('TABLE',4,4);doc.objects=[decoration,table];
  expect(cameraIssue({x:6,y:8,targetX:6,targetY:4,eyeHeight:1.6},doc)).toBe('');
  expect(snapDrag([table],[decoration],1.99,0,0,.1).x).toBe(1.99);
  expect(layoutIssues(doc)).toEqual([]);
});
