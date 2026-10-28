<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import ArtIcon from './ArtIcon.vue';
import { type ArtNavigationItem, artGroups } from './navigation';
import { useArtPreferences } from '../../composables/useArtPreferences';
import { useArtLabels } from '../../composables/useArtLabels';
import { useAuthStore } from '../../stores/auth';
import BrandLogo from '../BrandLogo.vue';
// 与 Art 相同的可展开二级菜单；四种布局共用授权后的叶子入口，分组本身不拥有业务权限。
const props=defineProps<{items:ArtNavigationItem[];group:string;mobile?:boolean}>();
const emit=defineEmits<{group:[string];navigate:[]}>();
const route=useRoute(),auth=useAuthStore(),p=useArtPreferences(),t=useArtLabels(),expanded=ref<string[]>([]);
interface Menu {id:string;label:string;icon:string;to?:string;children?:{to:string;label:string}[]}
const groups=computed(()=>artGroups.filter(g=>props.items.some(item=>item.group===g.id)));
const menu=computed(()=>{
 const items=!props.mobile&&['mixed','dual'].includes(p.value.menuLayout)?props.items.filter(item=>item.group===props.group):props.items;
 const result:Menu[]=[];
 for(const item of items){
  if(['/activities','/tasks','/materials'].includes(item.to)){
   if(!result.some(row=>row.id==='execution'))result.push({id:'execution',label:'执行协作',icon:'task',children:items.filter(row=>['/activities','/tasks','/materials'].includes(row.to)).map(row=>({to:row.to,label:row.label}))});
  }else if(item.group==='system'){
   if(!result.some(row=>row.id==='management'))result.push({id:'management',label:'系统管理',icon:'shield',children:items.filter(row=>row.group==='system').map(row=>({to:row.to,label:row.label}))});
  }else if(item.to==='/projects')result.push({id:item.to,label:item.label,icon:item.icon,children:[{to:'/projects',label:'项目列表'},...(auth.user?.roles.includes('SYSTEM_ADMIN')&&auth.can('template:manage')?[{to:'/templates',label:'项目类型'}]:[])]});
  else if(item.to==='/resources')result.push({id:item.to,label:item.label,icon:item.icon,children:([['ENTERPRISE','企业资源'],['LECTURER','讲师资源'],['PARTNER','合作单位'],['VENUE','共享场地']] as const).map(([kind,label])=>({to:'/resources?kind='+kind,label}))});
  else result.push({id:item.to,label:item.label,icon:item.icon,to:item.to});
 }
 return result;
});
function active(to:string){const [path,query]=to.split('?');if(query)return route.path===path&&String(route.query.kind||'ENTERPRISE')===new URLSearchParams(query).get('kind');return path==='/'?route.path==='/':route.path===path||route.path.startsWith(path+'/');}
function selected(item:Menu){return item.to?active(item.to):!!item.children?.some(child=>active(child.to));}
function toggle(id:string){expanded.value=expanded.value.includes(id)?expanded.value.filter(item=>item!==id):p.value.accordion?[id]:[...expanded.value,id];}
// 刷新深链接自动展开所属分组；手动收起仍可保持到下一次导航。
watch([()=>route.fullPath,menu],()=>{const current=menu.value.find(selected);if(current?.children&&!expanded.value.includes(current.id))expanded.value=p.value.accordion?[current.id]:[...expanded.value,current.id];},{immediate:true});
function openMenu(item:Menu){if(!props.mobile&&p.value.sidebarCollapsed)p.value.sidebarCollapsed=false;toggle(item.id);}
</script>
<template>
 <div class="art-sidebar-body" :data-menu-style="p.menuStyle">
  <div v-if="!mobile&&p.menuLayout==='dual'" class="art-dual-rail"><span class="art-brand-symbol">R</span><button v-for="g in groups" :key="g.id" :class="{active:group===g.id}" :title="t(g.label)" :aria-label="t(g.label)" @click="emit('group',g.id)"><ArtIcon :name="g.icon" /><span v-if="p.dualMenuShowText">{{t(g.label)}}</span></button></div>
  <div class="art-sidebar-inner"><RouterLink to="/" class="art-sidebar-brand" :aria-label="$t('润商网络工作台')" @click="emit('navigate')"><BrandLogo /><span class="art-brand-symbol">R</span></RouterLink>
   <nav class="art-menu" :aria-label="mobile?$t('移动端导航'):$t('工作空间导航')">
    <div v-for="item in menu" :key="item.id" class="art-menu-item"><div class="art-menu-link-row">
     <RouterLink v-if="item.to" :to="item.to" :class="{active:selected(item)}" :aria-current="selected(item)?'page':undefined" :title="t(item.label)" @click="emit('navigate')"><ArtIcon :name="item.icon" /><span>{{t(item.label)}}</span></RouterLink>
     <button v-else type="button" class="art-menu-parent" :class="{active:selected(item)}" :title="t(item.label)" :aria-label="t(item.label)+$t('子菜单')" :aria-expanded="expanded.includes(item.id)" @click="openMenu(item)"><ArtIcon :name="item.icon" /><span>{{t(item.label)}}</span><ArtIcon class="art-menu-chevron" name="down" :size="14" /></button>
    </div><Transition name="art-submenu"><div v-if="item.children&&expanded.includes(item.id)" class="art-submenu-collapse"><div class="art-submenu"><RouterLink v-for="child in item.children" :key="child.to" :to="child.to" :class="{active:active(child.to)}" :aria-current="active(child.to)?'page':undefined" @click="emit('navigate')">{{t(child.label)}}</RouterLink></div></div></Transition></div>
   </nav><!-- 产品名称统一放在内容区页脚，侧栏不再重复展示。 -->
  </div>
 </div>
</template>
