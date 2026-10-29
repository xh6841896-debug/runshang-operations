<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import original from '../assets/company-logo.png';
import mark from '../assets/brand-logo-transparent.png';
// 恢复原图的品牌字样及比例，绝不用系统字体重排。暗色只处理原图文字层，彩色标记保留原色。
</script>
<template><span class="company-brand" role="img" :aria-label="$t('润商网络')"><img class="company-brand-original" :src="original" alt="" /><img class="company-brand-color-mark" :src="mark" alt="" /></span></template>
<style scoped>
.company-brand{position:relative;display:inline-block;width:170px;max-width:100%;aspect-ratio:5398/1506;line-height:0}.company-brand .company-brand-original{display:block;width:100%!important;max-width:100%!important;height:auto!important;max-height:none!important;filter:var(--company-logo-filter,none);mix-blend-mode:var(--company-logo-blend,normal);clip-path:var(--company-logo-clip,none)}.company-brand .company-brand-color-mark{display:var(--company-mark-display,none);position:absolute;inset:0 auto 0 0;width:28.6%!important;height:100%!important;max-height:none!important;max-width:none!important;object-fit:contain}
</style>
