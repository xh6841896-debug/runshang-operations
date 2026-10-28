import { describe, expect, it } from "vitest";
import { artDefaults, parseArtPreferences } from "../src/composables/artPreferences";

/** 外观配置来自可修改的浏览器存储；只接受已定义的展示字段，不携带权限或业务数据。 */
describe("Art Design Pro 外观配置边界", () => {
  it("默认采用原版浅色、230px 导航、12px 圆角与左滑动效", () => {
    expect(artDefaults()).toMatchObject({theme:"light",menuWidth:230,radius:12,pageTransition:"slide-left",showTabs:true,motion:true});
  });
  it("逐字段校验、限制尺寸并排除权限和未知字段", () => {
    const value=parseArtPreferences({theme:"dark",menuWidth:999,radius:999,primaryColor:"url(https://example.invalid)",showTabs:false,roles:["SYSTEM_ADMIN"],locale:"en",menuLayout:"dual"});
    expect(value).toMatchObject({theme:"dark",menuWidth:320,radius:16,primaryColor:"#5D87FF",showTabs:false,locale:"en",menuLayout:"dual"});
    expect(value).not.toHaveProperty("roles");
  });
  it("损坏、空、非法枚举与错误类型恢复默认", () => {
    expect(parseArtPreferences(null)).toEqual(artDefaults());
    expect(parseArtPreferences({theme:"evil",showTabs:"false",motion:0,menuWidth:NaN})).toEqual(artDefaults());
  });
  it("每次返回独立的默认对象，重置不会复用其他账号的可变值", () => {
    const first=artDefaults();first.theme="dark";expect(artDefaults().theme).toBe("light");
  });
});
