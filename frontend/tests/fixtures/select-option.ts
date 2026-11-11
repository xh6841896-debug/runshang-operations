import { expect,type Locator } from '@playwright/test';

/** 既有业务用例按稳定值选择，但实际操作真实下拉浮层；不对隐藏代理赋值来冒充用户交互。 */
export async function chooseOption(control:Locator,value:string):Promise<string[]>{
 // Element 同时给组合框与列表设置标签，限定实际输入节点，避免把隐藏列表误当成控件。
 control=control.locator('xpath=self::input | self::select');
 const proxy=control.locator('xpath=ancestor::span[contains(concat(" ",normalize-space(@class)," ")," art-select ")][1]');
 if(await control.evaluate(node=>node.tagName==='SELECT'&&!node.classList.contains('art-select-constraint')))return control.selectOption(value);
 const label=await proxy.locator('select.art-select-constraint').evaluate((node,expected)=>{
  const option=Array.from((node as HTMLSelectElement).options).find(item=>item.value===expected);
  return option?.label.trim().replace(/\s+/g,' ');
 },value);
 if(label===undefined)throw new Error('实际下拉缺少目标业务值 '+value);
 const combobox=proxy.getByRole('combobox');await combobox.focus();await combobox.press('Enter');
 // 多人表单会保留多个同名选项，按当前控件的无障碍关联定位浮层，避免误选上一人的列表。
 const listId=await combobox.getAttribute('aria-controls');expect(listId).toBeTruthy();
 const option=control.page().locator(`[id="${listId}"]`).getByRole('option',{name:label,exact:true});await expect(option).toBeVisible();await option.click();
 return [value];
}

/** Element 输入框只接收键盘焦点；同时验证业务值与可见选中文案，不把空搜索框误判为未选择。 */
export async function expectSelection(control:Locator,value:string):Promise<void>{
 const proxy=control.locator('xpath=ancestor::span[contains(concat(" ",normalize-space(@class)," ")," art-select ")][1]');
 const native=proxy.locator('select.art-select-constraint');await expect(native).toHaveValue(value);
 const label=await native.evaluate((node,expected)=>Array.from((node as HTMLSelectElement).options).find(option=>option.value===expected)?.label.trim(),value);
 await expect(proxy.locator('.el-select__placeholder')).toHaveText(label!);
}
