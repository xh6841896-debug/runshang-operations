import DOMPurify from 'dompurify';
// 版本标记只识别新编辑器内容，历史备注按纯文本展示；读取和写入都经过同一白名单。
const prefix='rs-richtext:v1:';
const tags=['p','br','strong','b','em','i','u','s','h1','h2','h3','h4','h5','h6','blockquote','ul','ol','li','span','pre','code','a','table','thead','tbody','tr','th','td','hr'];
export function cleanRichHtml(value:string){
 const fragment=DOMPurify.sanitize(value,{ALLOWED_TAGS:tags,ALLOWED_ATTR:['href','colspan','rowspan','style'],RETURN_DOM_FRAGMENT:true});
 for(const element of fragment.querySelectorAll<HTMLElement>('[style]')){
  const style=element.style,retained:string[]=[];
  for(const key of ['color','background-color','text-align','font-weight','font-style','text-decoration','font-size','line-height']){
   const value=style.getPropertyValue(key);
   if(key==='font-size'&&(!/^\d{1,2}px$/.test(value)||parseFloat(value)<8||parseFloat(value)>48))continue;
   if(key==='line-height'&&(!/^\d(?:\.\d+)?$/.test(value)||Number(value)<.8||Number(value)>3))continue;
   if(value&&!/url|expression|var\(|@import/i.test(value))retained.push(key+':'+value);
  }
  element.removeAttribute('style');if(retained.length)element.setAttribute('style',retained.join(';'));
 }
 // 链接只支持人工点击的 HTTP(S) 或邮件地址，禁止嵌入媒体、脚本、远端图像和自动请求。
 for(const link of fragment.querySelectorAll('a')){const href=link.getAttribute('href')||'';if(!/^(https?:\/\/|mailto:)/i.test(href))link.removeAttribute('href');link.setAttribute('rel','noopener noreferrer');}
 const container=document.createElement('div');container.append(fragment);return container.innerHTML;
}
export function richValueHtml(value:string){
 if(value.startsWith(prefix))return cleanRichHtml(value.slice(prefix.length));
 const node=document.createElement('div');node.textContent=value;return '<p>'+node.innerHTML.replace(/\r?\n/g,'<br>')+'</p>';
}
export function richTextValue(html:string){const clean=cleanRichHtml(html),node=document.createElement('div');node.innerHTML=clean;return node.textContent?.trim()?prefix+clean:'';}
export function richValueText(value:string){const node=document.createElement('div');node.innerHTML=richValueHtml(value);return node.textContent||'';}
