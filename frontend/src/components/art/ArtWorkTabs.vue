<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { isNavigationFailure, useRoute, useRouter } from 'vue-router';
import ArtIcon from './ArtIcon.vue';
import ArtContextMenu from './ArtContextMenu.vue';
const contextMenu=ref<InstanceType<typeof ArtContextMenu>>();
import { artNavigation } from './navigation';
import { useArtPreferences } from '../../composables/useArtPreferences';
import { useArtLabels } from '../../composables/useArtLabels';
import { useAuthStore } from '../../stores/auth';
interface WorkTab {key:string;path:string;title:string;icon:string;fixed:boolean}
const route=useRoute(),router=useRouter(),auth=useAuthStore(),p=useArtPreferences(),t=useArtLabels();
const home=():WorkTab=>({key:'/',path:'/',title:'工作台',icon:'home',fixed:true});
const tabs=ref<WorkTab[]>([home()]), menuOpen=ref(false),selected=ref(''),list=ref<HTMLElement>();
const dragging=ref('');
// 只重排当前标签实例，不解析外部拖入的地址或数据；拖动结束后立即释放临时键。
function reorder(key:string){
 const from=tabs.value.findIndex(tab=>tab.key===dragging.value),to=tabs.value.findIndex(tab=>tab.key===key);
 if(from>=0&&to>=0&&from!==to&&!tabs.value[from]?.fixed&&!tabs.value[to]?.fixed){const [tab]=tabs.value.splice(from,1);if(tab)tabs.value.splice(to,0,tab);}
 dragging.value='';
}
// 仅在当前外壳内记住已访问地址；退出/换人立即清空，不缓存受保护页面或记录正文。
watch(()=>auth.user?.id,id=>{tabs.value=id?[home()]:[];},{flush:'sync'});
watch(()=>route.fullPath,()=>{
 const item=artNavigation.find(item=>item.to==='/'?route.path==='/':route.path.startsWith(item.to));
 // 筛选和详情页签共用同一地址标签，记住最后一次查询，避免路由 replace 生成重复标签。
 const tab={key:route.path,path:route.fullPath,title:String(route.meta.title||'工作空间'),icon:item?.icon||'file',fixed:route.path==='/'};
 const index=tabs.value.findIndex(item=>item.key===tab.key);
 if(index<0)tabs.value.push(tab);else tabs.value[index]={...tab,fixed:tabs.value[index]!.fixed};
 void nextTick(()=>list.value?.querySelector('[aria-current="page"]')?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'}));
},{immediate:true});
async function remove(mode:'current'|'others'|'left'|'right'|'all',key=route.path){
 const index=tabs.value.findIndex(item=>item.key===key);
 const kept=tabs.value.filter((item,i)=>item.fixed||(mode==='current'?item.key!==key:mode==='others'?item.key===key:mode==='left'?i>=index:mode==='right'?i<=index:false));
 if(!kept.some(item=>item.key===route.path)){
  const destination=kept.find(item=>item.key===key)?.path||kept[Math.min(index,kept.length-1)]?.path||'/';
  // 等现有编辑器离开守卫确认成功，才关闭当前标签，取消放弃修改时保留原页。
  const result=await router.push(destination);if(isNavigationFailure(result))return;
 }
 tabs.value=kept.length?kept:[home()];menuOpen.value=false;
}
function isFixed(key:string){return Boolean(tabs.value.find(tab=>tab.key===key)?.fixed);}
// 固定只调整本人当前工作区的标签排序，不固定会话、业务数据或任何授权结果。
function pin(){const tab=tabs.value.find(tab=>tab.key===(selected.value||route.path));if(tab&&tab.key!=='/'){tab.fixed=!tab.fixed;tabs.value.sort((a,b)=>Number(b.fixed)-Number(a.fixed));}menuOpen.value=false;}
// 标签右键菜单定位到鼠标处，关闭当前标签仍等待编辑器离开守卫，不跳过草稿确认。
function context(event:MouseEvent,path:string){selected.value=path;menuOpen.value=false;contextMenu.value?.show(event);}
const contextItems=computed(()=>[...(selected.value!=='/'?[{key:'pin',label:t(isFixed(selected.value)?'取消固定标签':'固定标签'),icon:'check'}]:[]),...([['current','关闭标签页'],['left','关闭左侧'],['right','关闭右侧'],['others','关闭其他'],['all','全部关闭']] as const).map(([key,label])=>({key,label:t(label),disabled:key==='current'&&isFixed(selected.value)}))]);
function contextAction(key:string){if(key==='pin')pin();else if(['current','others','left','right','all'].includes(key))void remove(key as 'current'|'others'|'left'|'right'|'all',selected.value);}
</script>
<template><div class="art-work-tabs" :data-tab-style="p.tabStyle"><nav ref="list" :aria-label="$t('工作区标签页')"><div v-for="tab in tabs" :key="tab.key" class="art-work-tab" :draggable="!tab.fixed" @dragstart="dragging=tab.key" @dragend="dragging=''" @dragover.prevent @drop.prevent="reorder(tab.key)" :class="{active:route.path===tab.key}" @contextmenu="context($event,tab.key)"><RouterLink :to="tab.path" :draggable="false" :aria-current="route.path===tab.key?'page':undefined"><ArtIcon :name="tab.icon" :size="16" /><span>{{t(tab.title)}}</span></RouterLink><button v-if="!tab.fixed" :aria-label="t('关闭标签页')+' '+t(tab.title)" @click="remove('current',tab.key)"><ArtIcon name="close" :size="12" /></button></div></nav><el-popover v-model:visible="menuOpen" trigger="click" placement="bottom-end" :width="140" :show-arrow="false"><template #reference><button class="art-tab-more art-icon-button" :aria-label="t('标签页操作')" @click="selected=route.path"><ArtIcon name="more" :size="16" /></button></template><div class="art-popup-list"><button v-if="(selected||route.path)!=='/'" @click="pin">{{t(isFixed(selected||route.path)?'取消固定标签':'固定标签')}}</button><button v-for="[mode,label] in [['current','关闭标签页'],['left','关闭左侧'],['right','关闭右侧'],['others','关闭其他'],['all','全部关闭']] as const" :key="mode" :disabled="mode==='current'&&isFixed(selected||route.path)" @click="remove(mode,selected||route.path)">{{t(label)}}</button></div></el-popover><ArtContextMenu ref="contextMenu" :items="contextItems" :label="$t('标签页快捷操作')" @select="contextAction" /></div></template>
