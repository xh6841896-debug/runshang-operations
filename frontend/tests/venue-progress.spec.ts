import { afterEach, expect, it, vi } from 'vitest';
import { createVenueProgress } from '../src/venue/progress';
import { createObject, layoutIssues, newDocument } from '../src/venue/layout';
import { cameraIssue } from '../src/venue/camera';
import { snapDrag } from '../src/venue/measurement';

afterEach(()=>vi.unstubAllGlobals());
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
