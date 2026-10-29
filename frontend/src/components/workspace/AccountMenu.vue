<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useAuthStore } from '../../stores/auth';
import { useArtLabels } from '../../composables/useArtLabels';
import ArtIcon from '../art/ArtIcon.vue';
const emit=defineEmits<{logout:[];lock:[];help:[]}>();
const auth=useAuthStore(),route=useRoute(),t=useArtLabels(),open=ref(false),trigger=ref<HTMLButtonElement>(),menu=ref<HTMLElement>();
const initial=computed(()=>auth.user?.displayName?.slice(0,1)||'内');
watch(()=>route.fullPath,()=>{open.value=false;});
// 头像菜单保持原有键盘循环与焦点归还，真实员工身份替代参考模板的演示头像和邮箱。
async function openFromKeyboard(){open.value=true;await nextTick();menu.value?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();}
function closeFromKeyboard(){open.value=false;trigger.value?.focus();}
function moveFocus(direction:1|-1){const items=Array.from(menu.value?.querySelectorAll<HTMLElement>('[role="menuitem"]')||[]);if(items.length)items[(items.indexOf(document.activeElement as HTMLElement)+direction+items.length)%items.length]?.focus();}
</script>
<template><el-popover v-model:visible="open" placement="bottom-end" :width="240" trigger="click" :offset="10" :show-arrow="false" popper-class="art-account-popper"><template #reference><button ref="trigger" class="art-account-control" type="button" :aria-label="t('账号菜单')" aria-haspopup="menu" :aria-expanded="open" @keydown.down.prevent="openFromKeyboard" @keydown.esc.stop.prevent="closeFromKeyboard"><span class="art-account-avatar">{{initial}}</span></button></template><div ref="menu" class="art-account-menu" role="menu" :aria-label="$t('账号操作')" @keydown.down.prevent="moveFocus(1)" @keydown.up.prevent="moveFocus(-1)" @keydown.esc.stop.prevent="closeFromKeyboard"><div class="art-account-heading"><span class="art-account-avatar">{{initial}}</span><div><strong>{{auth.user?.displayName}}</strong><small>{{auth.user?.username}}</small></div></div><RouterLink role="menuitem" to="/account/profile"><ArtIcon name="user" :size="18" />{{t('个人中心')}}</RouterLink><button role="menuitem" @click="open=false;emit('help')"><ArtIcon name="book" :size="18" />{{t('使用帮助')}}</button><button role="menuitem" @click="open=false;emit('lock')"><ArtIcon name="lock" :size="18" />{{t('锁定屏幕')}}</button><button role="menuitem" class="art-account-logout" @click="open=false;emit('logout')">{{t('退出登录')}}</button></div></el-popover></template>
