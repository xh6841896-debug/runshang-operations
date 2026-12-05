import { ref, shallowRef } from 'vue';

// 只在显式的界面文案边界翻译；账号、项目名称、业务正文和请求值不自动改写，也不访问翻译服务。
function savedLanguage():'zh'|'en'{try{return localStorage.getItem('runshang.ui-language.v1')==='en'?'en':'zh';}catch{return 'zh';}}
export const uiLanguage=ref<'zh'|'en'>(savedLanguage());
const escape=(value:string)=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function buildEnglishCatalog(catalog:Record<string,string>) {
 const patterns=Object.entries(catalog).filter(([key])=>/\{\d+\}/.test(key)).map(([key,value])=>({
  expression:new RegExp('^'+key.split(/(\{\d+\})/).map(part=>/^\{\d+\}$/.test(part)?'([\\s\\S]*?)':escape(part)).join('')+'$'),
  value,slots:Array.from(key.matchAll(/\{(\d+)\}/g),match=>Number(match[1])),weight:key.replace(/\{\d+\}/g,'').length,
 })).sort((a,b)=>b.weight-a.weight);
 return {catalog,patterns};
}
const english=shallowRef<ReturnType<typeof buildEnglishCatalog>>();
let englishLoad:Promise<void>|undefined;

/** 中文界面跳过整本英文词库。已选择英文时只发起一次加载，完成后触发界面重新翻译。 */
export function prepareEnglishUi():Promise<void> {
 if(english.value) return Promise.resolve();
 return englishLoad??=import('./en.json').then(({default:catalog})=>{
  english.value=buildEnglishCatalog(catalog);
 }).finally(()=>{englishLoad=undefined;});
}
export function dateLocale(){return uiLanguage.value==='en'?'en-US':'zh-CN';}
export function translateUi(value:unknown,parameters:readonly unknown[]=[],language=uiLanguage.value):string{
 const source=value==null?'':String(value);
 const format=(value:string,args:readonly unknown[])=>value.replace(/\{(\d+)\}/g,(token,index)=>args[Number(index)]===undefined?token:String(args[Number(index)]));
 if(language==='zh')return format(source,parameters);
 if(!english.value){
  // 切换语言时保留现有文案，网络请求失败也能继续操作当前页面。
  void prepareEnglishUi().catch(()=>{});
  return format(source,parameters);
 }
 const {catalog,patterns}=english.value;
 let result=catalog[source];
 if(result===undefined){
  const trimmed=source.trim();
  if(catalog[trimmed]!==undefined)result=source.slice(0,source.indexOf(trimmed))+catalog[trimmed]+source.slice(source.indexOf(trimmed)+trimmed.length);
 }
 if(result!==undefined)return format(result,parameters);
 // 已拼接的错误提示匹配明确模板，捕获的姓名、编号等参数原样插入，绝不逐词替换业务内容。
 if(/[\u3400-\u9fff]/.test(source))for(const pattern of patterns){const match=source.match(pattern.expression);if(match){const args:unknown[]=[];pattern.slots.forEach((slot,index)=>{args[slot]=match[index+1];});return format(pattern.value,args);}}
 return format(source,parameters);
}
