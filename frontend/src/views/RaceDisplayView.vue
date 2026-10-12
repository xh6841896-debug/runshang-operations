<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import { useRaceSession } from "../composables/useRaceSession";
import { useRaceBackgrounds } from "../composables/useRaceBackgrounds";
import RaceWall from "../components/races/RaceWall.vue";
import PageState from "../components/PageState.vue";
import "../styles/races.css";

/** 显示电脑只打开此页，双屏同帧渲染；网络中断保留最后画面，权限失效则清除比赛内容。 */
const route=useRoute(), id=computed(()=>String(route.params.id)), host=ref<HTMLElement>(), fullError=ref("");
const {session,connected,loading,error,refresh}=useRaceSession(id);
const {backgrounds,backgroundError}=useRaceBackgrounds(session);
async function fullscreen() { try { await host.value?.requestFullscreen(); } catch { fullError.value='浏览器未允许全屏，可使用 F11。'; } }
</script>
<template><main ref="host" class="race-display-page"><header class="race-display-toolbar"><strong>{{ session?.name || '赛事大屏' }}</strong><div><RouterLink :to="`/races/${id}`">返回控制台</RouterLink><button type="button" @click="fullscreen">全屏播放</button></div></header><div class="race-display-stage"><RaceWall v-if="session" :state="session.state" :name="session.name" :backgrounds="backgrounds" /><PageState v-else :kind="loading ? 'loading' : 'error'" :title="loading ? '正在连接比赛' : '比赛暂不可访问'" :description="error"><button v-if="!loading" @click="refresh">重试连接</button></PageState></div><p v-if="!connected && session" class="race-display-status" role="status">连接中断，当前为最后确认画面，正在重连…</p><p v-if="backgroundError || fullError" class="race-display-status" role="status">{{ backgroundError || fullError }}</p></main></template>
