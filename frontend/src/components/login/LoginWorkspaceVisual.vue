<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import illustration from '../../assets/art-login.svg';
// Art Design Pro 的 MIT 插画仅作为登录装饰，不参与认证或显示任何员工业务数据。
</script>
<template>
 <section class="login-visual art-login-visual" :aria-label="$t('工作空间介绍')">
  <img class="art-login-illustration" :src="illustration" alt="" />
  <div class="art-login-intro"><h2>{{ $t("清晰协作，从这里开始") }}</h2><p>{{ $t("项目、活动与团队协作，在同一个工作空间有序推进。") }}</p></div>
  <div class="art-login-geometry" aria-hidden="true"><i class="art-geo-circle"></i><i class="art-geo-square"></i><i class="art-geo-bubble"></i><i class="art-geo-small"></i><i class="art-geo-bottom"></i><span><i></i><i></i><i></i></span></div>
 </section>
</template>
<style scoped>
/* 比例、浅蓝几何装饰与一次性滑入沿用参考登录页；减少动态由认证页面的统一规则处理。 */
.art-login-visual{position:relative;min-height:100%;height:100%;background:var(--rs-primary-soft);overflow:hidden;isolation:isolate}
.art-login-illustration{position:absolute;inset:0 0 10.5%;z-index:2;width:50%;max-width:560px;min-width:280px;margin:auto;animation:art-auth-left .6s cubic-bezier(.25,.46,.45,.94) both}
.art-login-intro{position:absolute;bottom:80px;left:0;width:100%;text-align:center;padding:0 30px;z-index:2;animation:art-auth-left .6s cubic-bezier(.25,.46,.45,.94) both}
.art-login-intro h2{font-size:24px;font-weight:400;line-height:1.5;color:var(--rs-text);margin:0}
.art-login-intro p{font-size:14px;color:var(--rs-text-secondary);line-height:1.8;margin:10px 0 0}
.art-login-geometry>i{position:absolute;display:block;animation:art-auth-geometry .8s cubic-bezier(.25,.46,.45,.94) both;z-index:0;background:color-mix(in srgb,var(--rs-primary) 15%,transparent)}
.art-geo-circle{top:10%;left:25%;width:42px;height:42px;border:2px solid color-mix(in srgb,var(--rs-primary) 20%,transparent);border-radius:50%;background:transparent!important}
.art-geo-square{top:50%;left:16%;width:60px;height:60px;rotate:45deg}
.art-geo-bubble{top:-120px;right:-120px;width:360px;height:360px;border-radius:50%}
.art-geo-small{bottom:26%;left:30%;width:18px;height:18px;border-radius:50%}
.art-geo-bottom{right:10%;bottom:10%;width:50px;height:50px;rotate:45deg}
.art-login-geometry>span{position:absolute;bottom:18px;left:20px;width:140px;height:140px}
.art-login-geometry>span i{position:absolute;display:block;border-radius:8px;box-shadow:0 8px 24px #4057a71f;background:color-mix(in srgb,var(--rs-primary) 30%,transparent);animation:art-auth-geometry .8s ease both}
.art-login-geometry>span i:nth-child(1){top:12px;left:30px;width:50px;height:50px;rotate:-20deg}
.art-login-geometry>span i:nth-child(2){top:30px;left:48px;width:70px;height:70px;background:color-mix(in srgb,var(--rs-primary) 15%,transparent);rotate:20deg;animation-delay:.2s}
.art-login-geometry>span i:nth-child(3){top:66px;left:86px;width:32px;height:32px;background:color-mix(in srgb,var(--rs-primary) 45%,transparent);animation-delay:.4s}
@keyframes art-auth-left{from{opacity:0;transform:translateX(-30px)}to{opacity:1;transform:none}}
@keyframes art-auth-geometry{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:none}}
</style>
