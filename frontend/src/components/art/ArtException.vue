<script setup lang="ts">
import image403 from '../../assets/art/403.svg';
import image404 from '../../assets/art/404.svg';
import image500 from '../../assets/art/500.svg';
/** 复用 Art 官方异常插画与左右分栏结构；不回显失败地址、堆栈或受限业务数据。 */
defineProps<{code:'403'|'404'|'500'}>();
const images={'403':image403,'404':image404,'500':image500};
const messages={'403':'当前账号无法访问此页面，请联系管理员确认权限。','404':'抱歉，您访问的页面不存在。','500':'页面暂时无法加载，请重试或返回工作台。'};
</script>
<template>
 <section class="art-exception"><img :src="images[code]" :alt="code" width="400" height="300" /><div class="art-exception-copy"><h1>{{code}}</h1><p>{{$t(messages[code])}}</p><div class="art-exception-actions"><slot><RouterLink to="/" class="primary-action">{{$t('返回工作台')}}</RouterLink></slot></div></div></section>
</template>
<style scoped>
/* 插画保留上游原始资产；主题只调整背景、正文和动作，不把插画变成白色卡片。 */
.art-exception{display:flex;justify-content:center;align-items:center;min-height:calc(100dvh - 160px);padding:40px 24px;gap:60px;background:var(--rs-canvas);color:var(--rs-text)}.art-exception>img{width:min(400px,45%);height:auto}.art-exception-copy{width:300px;max-width:100%}.art-exception h1{margin:0 0 12px;font-size:48px;font-weight:500}.art-exception p{font-size:20px;line-height:1.6;color:var(--rs-text-secondary);margin:0 0 20px}.art-exception-actions{display:flex;gap:12px;flex-wrap:wrap}.art-exception a{text-decoration:none}@media(max-width:720px){.art-exception{flex-direction:column;text-align:center;gap:20px;min-height:70dvh}.art-exception>img{width:min(320px,90%)}.art-exception p{font-size:18px}.art-exception-actions{justify-content:center}}
</style>
