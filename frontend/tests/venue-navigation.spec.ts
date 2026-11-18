import { expect, it } from 'vitest';
import { advanceOrbit, MAX_VIEW_SCALE, MIN_VIEW_SCALE, nextZoomScale, wheelZoomFactor } from '../src/venue/navigation';
import { PerspectiveCamera,Vector3 } from 'three';

/** 用真实透视投影测量中心物体的屏幕宽度，数字增长必须对应画面真实放大。 */
it('近距离继续放大投影，缩小后恢复原视野，倍率不会无限累加',()=>{
  const camera=new PerspectiveCamera(45,1,.02,100),target={x:0,y:1.6,z:0};
  let pose={position:{x:0,y:1.6,z:2},target,zoom:1};
  const span=()=>{camera.position.copy(pose.position);camera.zoom=pose.zoom;camera.lookAt(target.x,target.y,target.z);camera.updateProjectionMatrix();camera.updateMatrixWorld();return new Vector3(.01,1.6,0).project(camera).x-new Vector3(-.01,1.6,0).project(camera).x;};
  const initial=span();pose=advanceOrbit(pose.position,pose.target,pose.zoom,20,2);
  expect(span()/initial).toBeCloseTo(2);expect(pose.target).toEqual(target);
  pose=advanceOrbit(pose.position,pose.target,pose.zoom,20,.5);expect(span()).toBeCloseTo(initial);
  for(let i=0;i<100;i++)pose=advanceOrbit(pose.position,pose.target,pose.zoom,20,2);
  expect(span()/initial).toBeCloseTo(2);expect(pose.position.z).toBe(1);
  expect(20/pose.position.z*pose.zoom).toBe(MAX_VIEW_SCALE);
  for(let i=0;i<100;i++)pose=advanceOrbit(pose.position,pose.target,pose.zoom,20,.5);
  expect(20/pose.position.z*pose.zoom).toBe(MIN_VIEW_SCALE);
});
it('常规缩放沿原视线移动，缩小仍能离开细节',()=>{
  const pose=advanceOrbit({x:0,y:4,z:10},{x:0,y:4,z:0},1,10,2);
  expect(pose.position.z).toBe(5);expect(pose.target.z).toBe(0);
  expect(advanceOrbit(pose.position,pose.target,pose.zoom,10,.5).position.z).toBe(10);
});

/** 连续手势反向时不追逐旧动画；不同设备滚轮单位一致，极大delta也只能走一步。 */
it('滚轮方向立即生效，输入单位与倍率边界一致',()=>{
  expect(nextZoomScale(2,4,.8)).toBeCloseTo(1.6);
  expect(nextZoomScale(2,1,1.25)).toBeCloseTo(2.5);
  expect(nextZoomScale(19,20,1.25)).toBe(MAX_VIEW_SCALE);
  expect(wheelZoomFactor({deltaY:3,deltaMode:1})).toBe(wheelZoomFactor({deltaY:48,deltaMode:0}));
  expect(wheelZoomFactor({deltaY:-100,deltaMode:0})*wheelZoomFactor({deltaY:100,deltaMode:0})).toBeCloseTo(1);
  expect(wheelZoomFactor({deltaY:-10000,deltaMode:0})).toBeLessThan(1.28);
});
