<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { translateUi } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { computed } from 'vue';
import { ElMessage } from 'element-plus';
import ArtIcon from './ArtIcon.vue';
import { useWorkspacePreferences } from '../../composables/useWorkspacePreferences';
import { useUserPreferences } from '../../composables/useUserPreferences';
import { artDefaults, artColors, parseArtPreferences, type ArtPreferences } from '../../composables/artPreferences';
import { useArtPreferences } from '../../composables/useArtPreferences';
import { useArtLabels } from '../../composables/useArtLabels';
defineProps<{open:boolean}>();
// 工作台组件与信息密度属于页面呈现，统一从右上角管理；仍使用原账号隔离存储。
const widgets=useWorkspacePreferences(), userPreferences=useUserPreferences();
const widgetOptions=[['weather','天气'],['calendar','日程日历'],['updates','项目动态']] as const;
const emit=defineEmits<{close:[]}>(), preferences=useArtPreferences(), t=useArtLabels();
// 图片和选项顺序来自 Art Design Pro 的 MIT 版本；配置只改变本人浏览器的呈现。
const imageFiles=import.meta.glob('../../assets/art-settings/**/*.png',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
function picture(group:string,name:string){return imageFiles[`../../assets/art-settings/${group}/${name}.png`];}
const themes=[['light','浅色'],['dark','深色'],['system','跟随系统']] as const;
const layouts=[['vertical','垂直','vertical'],['horizontal','水平','horizontal'],['mixed','混合','mixed'],['dual','双列','dual_column']] as const;
const menus=[['design','设计'],['light','亮色'],['dark','暗色']] as const;
const switches: {key:keyof Pick<ArtPreferences,'showTabs'|'showMenuButton'|'showFastEnter'|'showRefreshButton'|'showBreadcrumb'|'showLanguage'|'showSearch'|'showFullscreen'|'showNotification'|'showCommunication'|'showThemeToggle'|'showProgress'|'colorWeak'|'watermark'|'motion'|'accordion'|'dualMenuShowText'>;label:string}[]=[
 {key:'showTabs',label:'显示标签页'},{key:'accordion',label:'菜单手风琴'},{key:'showMenuButton',label:'显示菜单按钮'},{key:'showFastEnter',label:'显示快捷入口'},{key:'showRefreshButton',label:'显示刷新按钮'},{key:'showBreadcrumb',label:'显示面包屑'},{key:'showLanguage',label:'显示语言切换'},{key:'showSearch',label:'显示搜索'},{key:'showFullscreen',label:'显示全屏按钮'},{key:'showNotification',label:'显示消息通知'},{key:'showCommunication',label:'显示沟通入口'},{key:'showThemeToggle',label:'显示主题切换'},{key:'showProgress',label:'导航进度条'},{key:'colorWeak',label:'色弱模式'},{key:'watermark',label:'页面水印'},{key:'motion',label:'界面动效'},{key:'dualMenuShowText',label:'双列菜单文字'}];
const displayedSwitches=computed(()=>switches.filter(item=>item.key!=='dualMenuShowText'||preferences.value.menuLayout==='dual'));
async function copy(){try{await navigator.clipboard.writeText(JSON.stringify(parseArtPreferences(preferences.value),null,2));ElMessage.success(translateUi(t('复制配置')+' ✓'));}catch{ElMessage.error(translateUi("复制未完成，请检查浏览器剪贴板权限。"));}}
function reset(){Object.assign(preferences.value,artDefaults());ElMessage.success(translateUi("已恢复默认界面设置"));}
// 等员工完成输入后再改变布局，清空或输入第一位数字时不让侧栏短暂塌缩。
function changeMenuWidth(event:Event){const input=event.target as HTMLInputElement;preferences.value.menuWidth=parseArtPreferences({menuWidth:input.valueAsNumber}).menuWidth;input.value=String(preferences.value.menuWidth);}
</script>
<template>
 <el-drawer :model-value="open" @update:model-value="!$event&&emit('close')" size="300px" :with-header="false" class="art-settings-drawer" :modal-class="'art-settings-mask'" :destroy-on-close="false" append-to-body>
  <header class="art-settings-heading"><h2>{{t('系统设置')}}</h2><button class="art-icon-button" :aria-label="t('关闭系统设置')" @click="emit('close')"><ArtIcon name="close" /></button></header>
  <section class="art-setting-section"><h3>{{t('主题模式')}}</h3><div class="art-setting-tiles"><button v-for="[value,label] in themes" :key="value" :aria-pressed="preferences.theme===value" @click="preferences.theme=value"><span :class="{selected:preferences.theme===value}"><img :src="picture('theme_styles',value)" alt="" /></span>{{t(label)}}</button></div></section>
  <section class="art-setting-section"><h3>{{t('菜单布局')}}</h3><div class="art-setting-tiles"><button v-for="[value,label,img] in layouts" :key="value" :aria-pressed="preferences.menuLayout===value" @click="preferences.menuLayout=value"><span :class="{selected:preferences.menuLayout===value}"><img :src="picture('menu_layouts',img)" alt="" /></span>{{t(label)}}</button></div></section>
  <section class="art-setting-section"><h3>{{t('菜单风格')}}</h3><div class="art-setting-tiles"><button v-for="[value,label] in menus" :key="value" :aria-pressed="preferences.menuStyle===value" @click="preferences.menuStyle=value"><span :class="{selected:preferences.menuStyle===value}"><img :src="picture('menu_styles',value)" alt="" /></span>{{t(label)}}</button></div></section>
  <section class="art-setting-section"><h3>{{t('主题色')}}</h3><div class="art-color-options"><button v-for="color in artColors" :key="color" :style="{background:color}" :aria-label="$t('主题色 ')+color" :aria-pressed="preferences.primaryColor===color" @click="preferences.primaryColor=color"><ArtIcon v-if="preferences.primaryColor===color" name="check" :size="15" /></button></div></section>
  <section class="art-setting-section"><h3>{{t('容器样式')}}</h3><div class="art-segment"><button v-for="[value,label] in [['border','边框'],['shadow','阴影']] as const" :key="value" :aria-pressed="preferences.boxStyle===value" @click="preferences.boxStyle=value">{{t(label)}}</button></div></section>
  <section class="art-setting-section"><h3>{{t('内容宽度')}}</h3><div class="art-segment"><button v-for="[value,label] in [['fluid','铺满'],['boxed','定宽']] as const" :key="value" :aria-pressed="preferences.contentWidth===value" @click="preferences.contentWidth=value">{{t(label)}}</button></div></section>
  <section class="art-setting-section"><h3>{{t('基础配置')}}</h3><label v-for="item in displayedSwitches" :key="item.key" class="art-setting-row"><span>{{t(item.label)}}</span><input v-model="preferences[item.key]" type="checkbox" role="switch" class="art-switch" :aria-label="t(item.label)" /></label>
   <label class="art-setting-row"><span>{{t('菜单宽度')}}</span><input :value="preferences.menuWidth" :aria-label="t('菜单宽度')" type="number" min="180" max="320" step="10" @change="changeMenuWidth" /></label>
   <label class="art-setting-row"><span>{{t('标签页风格')}}</span><ArtSelect v-model="preferences.tabStyle" :aria-label="t('标签页风格')"><option value="default">{{t('默认')}}</option><option value="card">{{t('卡片')}}</option><option value="google">{{t('谷歌')}}</option></ArtSelect></label>
   <label class="art-setting-row"><span>{{t('页面切换动画')}}</span><ArtSelect v-model="preferences.pageTransition" :aria-label="t('页面切换动画')"><option value="none">{{t('无')}}</option><option value="fade">{{t('淡入淡出')}}</option><option value="slide-left">{{t('向左滑动')}}</option><option value="slide-top">{{t('向下滑动')}}</option><option value="slide-bottom">{{t('向上滑动')}}</option></ArtSelect></label>
   <label class="art-setting-row"><span>{{t('圆角大小')}}</span><ArtSelect v-model.number="preferences.radius" :aria-label="t('圆角大小')"><option v-for="radius in [0,4,8,12,16]" :key="radius" :value="radius">{{radius}} px</option></ArtSelect></label>
  </section>
  <section class="art-setting-section"><h3>{{t('工作台与列表')}}</h3><label v-for="[key,label] in widgetOptions" :key="key" class="art-setting-row"><span>{{t(label)}}</span><input v-model="widgets[key]" type="checkbox" role="switch" class="art-switch" :aria-label="t(label)" /></label><label class="art-setting-row"><span>{{t('表格信息密度')}}</span><ArtSelect v-model="userPreferences.density" :aria-label="t('表格信息密度')"><option value="comfortable">{{t('舒适')}}</option><option value="compact">{{t('紧凑')}}</option></ArtSelect></label></section>
  <footer class="art-settings-footer"><button class="primary-action" @click="copy"><ArtIcon name="file" :size="16" />{{t('复制配置')}}</button><button class="secondary-action" @click="reset"><ArtIcon name="refresh" :size="16" />{{t('重置设置')}}</button><small>{{t('设置自动保存到当前浏览器')}}</small></footer>
 </el-drawer>
</template>
