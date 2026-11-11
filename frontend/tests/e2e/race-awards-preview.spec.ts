import { test, expect } from '../fixtures/isolated-test';

/** 验证正式构建能加载颁奖素材、展示并列奖项及切换单屏，不接触真实赛事或云渲染。 */
test('颁奖预演加载真实素材并按导播切段和切屏',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/race-engine/variants/index.html?variant=awards');
  await expect(page.getByRole('button',{name:'顺播整场'})).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button',{name:'团体一等奖'}).click();
  const winners=page.getByRole('list',{name:'当前画面的演示获奖队伍'});
  await expect(winners.getByRole('listitem')).toHaveCount(2);
  await expect(winners).toContainText('海峡先锋代表队');
  await expect(winners).toContainText('闽江智慧通关代表队');
  await page.getByRole('button',{name:'3 号屏',exact:true}).click();
  await expect(page.getByRole('button',{name:'3 号屏',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('region',{name:'颁奖大屏'})).toHaveAttribute('data-screen','right');
  const painted=await page.locator('canvas').last().evaluate((canvas:HTMLCanvasElement)=>
    canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data.some((value,index)=>index%4===3 && value>0));
  expect(painted).toBe(true);
});
