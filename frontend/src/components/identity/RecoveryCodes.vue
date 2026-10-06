<script setup lang="ts">
import { ref } from "vue";
import "../../styles/identity.css";

/** 恢复码只展示一次，由父组件在确认或离开页面时清除，不写入浏览器存储。 */
defineProps<{ codes: string[] }>();
const emit = defineEmits<{ done: [] }>();
const saved = ref(false);
</script>

<template>
  <section class="identity-form" aria-labelledby="recoveryTitle">
    <h2 id="recoveryTitle">保存一次性恢复码</h2>
    <p>每个恢复码只能使用一次。验证器无法使用时，可在登录的二次验证处输入恢复码。</p>
    <p class="identity-notice">请保存到可信密码管理器或离线安全位置。关闭后无法再次查看这些恢复码。</p>
    <ol class="identity-recovery-codes"><li v-for="code in codes" :key="code">{{ code }}</li></ol>
    <label class="identity-inline"><input v-model="saved" type="checkbox" />我已安全保存恢复码</label>
    <button class="primary-action" :disabled="!saved" @click="emit('done')">保存完成，继续</button>
  </section>
</template>
