<template>
  <!-- 只说明本系统真实工作范围，不虚构项目记录或图表，也不占用登录键盘顺序。 -->
  <aside class="login-visual" aria-label="工作空间介绍">
    <h2>培训与会展<br />项目工作空间</h2>
    <p class="login-intro">项目执行、活动安排与共享资源，<br class="desktop-break" />汇入同一条工作流程。</p>
    <ol class="login-workflow" aria-label="项目工作流程">
      <li><strong>项目立项</strong><span>明确目标、负责人和执行模块</span></li>
      <li><strong>执行协作</strong><span>跟进任务、活动与参会工作</span></li>
      <li><strong>资料归档</strong><span>整理过程材料，完成项目结项</span></li>
    </ol>
  </aside>
</template>
<style scoped>
/* 以真实业务流程建立品牌区层级，暖白页面靠字号和留白组织信息，不添加悬浮装饰。 */
.login-visual { padding-block:20px; }
h2 { margin:0; color:#262724; font-size:clamp(34px,4.2vw,58px); font-weight:650; line-height:1.15; letter-spacing:-.055em; }
.login-intro { margin:24px 0 40px; max-width:400px; color:#777972; font-size:16px; line-height:1.8; }
.login-workflow { display:grid; gap:22px; margin:0; padding:0; list-style:none; }
.login-workflow li { display:grid; grid-template-columns:84px 1fr; gap:16px; align-items:baseline; }
.login-workflow strong { color:#262724; font-size:14px; font-weight:550; }
.login-workflow span { color:#777972; font-size:14px; line-height:1.6; }
@media(max-width:900px) { h2 { font-size:38px; }.login-workflow li { grid-template-columns:1fr; gap:4px; }.login-workflow { gap:18px; } }
@media(max-width:700px) { .login-visual { padding:0; }h2 { font-size:30px; line-height:1.25; letter-spacing:-.04em; }h2 br { display:none; }.login-intro { margin:12px 0 0; font-size:14px; line-height:1.7; }.desktop-break,.login-workflow { display:none; } }
@media(max-width:360px) { h2 { font-size:27px; } }
</style>
