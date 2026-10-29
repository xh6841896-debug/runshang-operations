/** Art Design Pro 展示偏好的白名单契约；不接收账号权限、接口地址或任意 CSS。 */
export interface ArtPreferences {
  theme:"light"|"dark"|"system"; menuLayout:"vertical"|"horizontal"|"mixed"|"dual";
  menuStyle:"design"|"light"|"dark"; primaryColor:string; menuWidth:number; radius:number;
  boxStyle:"border"|"shadow"; contentWidth:"fluid"|"boxed"; tabStyle:"default"|"card"|"google";
  pageTransition:"none"|"fade"|"slide-left"|"slide-bottom"|"slide-top"; locale:"zh"|"en";
  sidebarCollapsed:boolean; showMenuButton:boolean; showRefreshButton:boolean; showFastEnter:boolean;
  showBreadcrumb:boolean; showTabs:boolean; showSearch:boolean; showLanguage:boolean; showFullscreen:boolean;
  showNotification:boolean; showCommunication:boolean; showThemeToggle:boolean; showProgress:boolean;
  watermark:boolean; colorWeak:boolean; accordion:boolean; dualMenuShowText:boolean; motion:boolean;
}
export const artColors=["#5D87FF","#B48DF3","#1D84FF","#60C041","#38C0FC","#F9901F","#FF80C8"] as const;
export function artDefaults():ArtPreferences {
  return {theme:"light",menuLayout:"vertical",menuStyle:"design",primaryColor:artColors[0],menuWidth:230,radius:12,
    boxStyle:"border",contentWidth:"fluid",tabStyle:"default",pageTransition:"slide-left",locale:"zh",
    sidebarCollapsed:false,showMenuButton:true,showRefreshButton:true,showFastEnter:true,showBreadcrumb:true,
    showTabs:true,showSearch:true,showLanguage:true,showFullscreen:true,showNotification:true,showCommunication:true,
    showThemeToggle:true,showProgress:false,watermark:false,colorWeak:false,accordion:true,dualMenuShowText:false,motion:true};
}
const booleanKeys=["sidebarCollapsed","showMenuButton","showRefreshButton","showFastEnter","showBreadcrumb","showTabs","showSearch","showLanguage","showFullscreen","showNotification","showCommunication","showThemeToggle","showProgress","watermark","colorWeak","accordion","dualMenuShowText","motion"] as const;
function choice<T extends string>(value:unknown,values:readonly T[],fallback:T):T { return typeof value==="string" && values.includes(value as T)?value as T:fallback; }
export function parseArtPreferences(input:unknown):ArtPreferences {
  const value=artDefaults();
  if(!input || typeof input!=="object" || Array.isArray(input))return value;
  const saved=input as Record<string,unknown>;
  for(const key of booleanKeys)if(typeof saved[key]==="boolean")value[key]=saved[key];
  value.theme=choice(saved.theme,["light","dark","system"],value.theme);
  value.menuLayout=choice(saved.menuLayout,["vertical","horizontal","mixed","dual"],value.menuLayout);
  value.menuStyle=choice(saved.menuStyle,["design","light","dark"],value.menuStyle);
  value.boxStyle=choice(saved.boxStyle,["border","shadow"],value.boxStyle);
  value.contentWidth=choice(saved.contentWidth,["fluid","boxed"],value.contentWidth);
  value.tabStyle=choice(saved.tabStyle,["default","card","google"],value.tabStyle);
  value.pageTransition=choice(saved.pageTransition,["none","fade","slide-left","slide-bottom","slide-top"],value.pageTransition);
  value.locale=choice(saved.locale,["zh","en"],value.locale);
  if(typeof saved.primaryColor==="string" && /^#[\da-f]{6}$/i.test(saved.primaryColor))value.primaryColor=saved.primaryColor.toUpperCase();
  if(typeof saved.menuWidth==="number" && Number.isFinite(saved.menuWidth))value.menuWidth=Math.max(180,Math.min(320,Math.round(saved.menuWidth)));
  if(typeof saved.radius==="number" && Number.isFinite(saved.radius))value.radius=Math.max(0,Math.min(16,Math.round(saved.radius)));
  return value;
}
