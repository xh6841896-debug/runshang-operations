<script setup lang="ts">
import { ref } from 'vue';
import { appPath } from '../../app-path';
import { useAuthStore } from '../../stores/auth';

/** 台阶预览在独立画布内使用样例队伍，计分和阶段切换不写入比赛记录。 */
defineProps<{ demo?: boolean }>();
const auth=useAuthStore(),open=ref(false);
const source=appPath('race-engine/variants/index.html?variant=steps');
</script>

<template>
  <section class="race-preview" :aria-label="$t(demo?'演示控制台':'赛事大屏版本预览')">
    <div class="race-preview-head">
      <div v-if="demo"><h1>{{ $t('台阶动画版') }} · {{ $t('演示控制台') }}</h1><p>{{ $t('演示计分仅在当前页面生效。') }}</p></div>
      <div v-else><h2>{{ $t('台阶动画版') }}</h2><p>{{ $t('用演示队伍试播比赛和颁奖环节。') }}</p></div>
      <RouterLink v-if="demo" class="secondary-action" :to="{name:'races'}">{{ $t('返回赛事大屏') }}</RouterLink>
      <div v-else class="race-preview-actions">
        <button type="button" class="secondary-action" :aria-expanded="open" @click="open=!open">{{ $t(open?'收起预览':'打开版本预览') }}</button>
        <RouterLink v-if="auth.can('race:manage')" class="primary-action" :to="{name:'race-demo'}">{{ $t('进入演示控制台') }}</RouterLink>
      </div>
    </div>
    <iframe v-if="open || demo" class="race-preview-frame" :src="source" :title="$t('台阶动画版')" allow="fullscreen" />
  </section>
</template>

<style scoped>
/* 折叠预览减少列表高度，独立控制台和列表共用同一台阶画布。 */
.race-preview{padding:16px;border:1px solid var(--rs-border,#d9e1ec);border-radius:10px;margin-bottom:16px}
.race-preview-head,.race-preview-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.race-preview-head h1{font-size:20px;margin:0 0 5px}
.race-preview-head h2{font-size:16px;margin:0 0 5px}
.race-preview-head p{font-size:13px;margin:0;color:var(--rs-text-muted,#617184)}
.race-preview-frame{display:block;width:100%;height:clamp(540px,78vh,950px);margin-top:12px;border:0;border-radius:6px;background:#0b1018}
</style>
