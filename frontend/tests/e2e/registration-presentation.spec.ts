import { expect, test } from '../fixtures/isolated-test';
import { prepareArtPage } from '../fixtures/art-design-server';
import { activity, project, envelope } from '../fixtures/art-design-data';

// 使用真实页面与本地二维码，接口只返回合成活动，不创建报名或修改正式资料。
const token='presentation-20261029';
for(const width of [390,1440]){
  test(`报名二维码居中且活动标题不显示系统页脚 ${width}`,async({page},info)=>{
    await page.setViewportSize({width,height:1000});await prepareArtPage(page);
    await page.route('**/api/v1/projects/*/activities/*/registration',route=>route.fulfill({json:envelope({enabled:true,accepting:true,addressConfigured:true,url:`https://h5.example.invalid/hwpx/registration/${token}`,registrations:0})}));
    await page.goto(`/activities/${project.id}/${activity.id}?activityTab=agenda`);
    await page.getByRole('button',{name:'报名码',exact:true}).first().click();
    const dialog=page.getByRole('dialog',{name:'企业报名码',exact:true}),qr=dialog.getByRole('img',{name:'本活动的企业报名二维码'});
    await expect(qr.locator('svg')).toBeVisible();const box=await qr.boundingBox(),body=await dialog.locator('.el-dialog__body').boundingBox();
    expect(Math.abs(box!.x+box!.width/2-body!.x-body!.width/2)).toBeLessThan(2);
    await page.screenshot({path:info.outputPath(`registration-qr-centered-${width}.png`),fullPage:true});
    await page.route('**/api/v1/public/registrations/*',route=>route.fulfill({json:envelope({name:activity.name,startsAt:activity.starts_at,endsAt:activity.ends_at,region:activity.region,deadline:activity.roster_deadline,accepting:true,wechatEnabled:false,wechatConfigured:false,wechatIdentified:false})}));
    await page.goto(`/registration/${token}`);await expect(page).toHaveTitle(activity.name);
    await expect(page.getByRole('heading',{name:activity.name,exact:true})).toBeVisible();
    await expect(page.locator('.registration-footer')).toHaveCount(0);await expect(page.getByText(/培训及会展项目管理系统/)).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath(`registration-event-title-${width}.png`),fullPage:true});
  });
}
test('报名读取失败可恢复活动标题，换活动不残留旧标题，后台恢复系统名称',async({page})=>{
  await prepareArtPage(page);let fails=true,name='合成活动甲';
  await page.route('**/api/v1/public/registrations/*',route=>fails?route.fulfill({status:503,json:{code:'TEMPORARY',message:'活动读取失败'}}):route.fulfill({json:envelope({name,startsAt:activity.starts_at,endsAt:activity.ends_at,region:'福州',deadline:activity.roster_deadline,accepting:true,wechatEnabled:false,wechatConfigured:false,wechatIdentified:false})}));
  await page.goto(`/registration/${token}`);await expect(page.getByRole('heading',{name:'暂时无法报名',exact:true})).toBeVisible();await expect(page).toHaveTitle('活动报名');
  fails=false;await page.getByRole('button',{name:'重新加载',exact:true}).click();await expect(page).toHaveTitle(name);
  name='合成活动乙';await page.goto(`/registration/${token}-other`);await expect(page).toHaveTitle(name);await expect(page.getByText('合成活动甲',{exact:true})).toHaveCount(0);
  await page.goto('/races');await expect(page).toHaveTitle('培训及会展项目管理系统');
});
