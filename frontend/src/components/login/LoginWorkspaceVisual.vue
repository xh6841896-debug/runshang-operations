<!-- 本地矢量动画只提供登录页装饰；无外链媒体、业务数据或交互控件，任意像素密度下保持清晰。 -->
<template>
  <div class="login-visual" aria-hidden="true">
    <svg class="login-visual-art" viewBox="0 0 600 620" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="lv-orbit" x1="100" y1="180" x2="510" y2="480" gradientUnits="userSpaceOnUse"><stop stop-color="#9ADBD4"/><stop offset="1" stop-color="#BCD9EF"/></linearGradient>
        <linearGradient id="lv-front" x1="189" y1="198" x2="410" y2="480" gradientUnits="userSpaceOnUse"><stop stop-color="#FFF"/><stop offset="1" stop-color="#E1F1F0"/></linearGradient>
        <linearGradient id="lv-side" x1="408" y1="230" x2="458" y2="430" gradientUnits="userSpaceOnUse"><stop stop-color="#C4E5E1"/><stop offset="1" stop-color="#9BC9D2"/></linearGradient>
        <linearGradient id="lv-top" x1="154" y1="130" x2="413" y2="260" gradientUnits="userSpaceOnUse"><stop stop-color="#FFF"/><stop offset="1" stop-color="#E1F5F0"/></linearGradient>
        <linearGradient id="lv-green" x1="190" y1="300" x2="370" y2="400" gradientUnits="userSpaceOnUse"><stop stop-color="#4FAFA6"/><stop offset="1" stop-color="#73C8BB"/></linearGradient>
        <linearGradient id="lv-blue" x1="129" y1="190" x2="230" y2="310" gradientUnits="userSpaceOnUse"><stop stop-color="#8CB8DC"/><stop offset="1" stop-color="#C8E2F2"/></linearGradient>
        <radialGradient id="lv-floor"><stop stop-color="#A2CDC7" stop-opacity=".38"/><stop offset="1" stop-color="#A2CDC7" stop-opacity="0"/></radialGradient>
        <filter id="lv-shadow" x="-30%" y="-30%" width="170%" height="170%"><feDropShadow dx="0" dy="16" stdDeviation="12" flood-color="#4C8A85" flood-opacity=".12"/></filter>
        <filter id="lv-small-shadow" x="-40%" y="-40%" width="180%" height="200%"><feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#4C8A85" flood-opacity=".12"/></filter>
      </defs>
      <ellipse cx="305" cy="486" rx="228" ry="62" fill="url(#lv-floor)"/>
      <g class="visual-orbit">
        <ellipse cx="303" cy="322" rx="248" ry="157" transform="rotate(-23 303 322)" stroke="url(#lv-orbit)" stroke-width="1.5" stroke-dasharray="4 8"/>
        <ellipse cx="303" cy="322" rx="255" ry="174" transform="rotate(29 303 322)" stroke="url(#lv-orbit)" stroke-opacity=".6"/>
      </g>
      <!-- 主体由等距透视平面组合，缓慢浮动与进度流光传达协作感，不展示模拟业务记录。 -->
      <g class="visual-workspace" filter="url(#lv-shadow)">
        <path d="M159 207 334 139 448 205 274 275Z" fill="url(#lv-top)" stroke="#FFF" stroke-width="2"/>
        <path d="m274 275 174-70v212l-174 72Z" fill="url(#lv-side)" stroke="#C2DDD9" stroke-width="1.5"/>
        <path d="m159 207 115 68v214l-115-67Z" fill="url(#lv-front)" stroke="#FFF" stroke-width="2"/>
        <path d="m177 251 78 45v14l-78-46Z" fill="#B8DDD5"/>
        <path d="m177 280 58 34v7l-58-34Z" fill="#D1E7E2"/>
        <path d="m177 302 68 40v7l-68-39Z" fill="#D1E7E2"/>
        <path d="m177 364 78 45v36l-78-45Z" fill="#E2F0E9"/>
        <path d="m187 386 12 7v-12l-12-7Z" fill="#71BBA9"/>
        <path d="m206 397 12 7v-21l-12-7Z" fill="#8CC9B9"/>
        <path d="m225 408 12 7v-31l-12-7Z" fill="#A6D7C7"/>
        <path d="m293 293 133-53v130l-133 53Z" fill="#F7FCFB" stroke="#DEEEEA"/>
        <path d="m309 308 64-26" stroke="#ADCFC9" stroke-width="6" stroke-linecap="round"/>
        <path d="m309 328 97-39" stroke="#E0EDE9" stroke-width="4" stroke-linecap="round"/>
        <path d="m309 350 97-39" stroke="#E0EDE9" stroke-width="10" stroke-linecap="round"/>
        <path class="visual-progress" d="m309 350 65-26" stroke="url(#lv-green)" stroke-width="10" stroke-linecap="round"/>
        <path d="m309 377 97-39" stroke="#E0EDE9" stroke-width="10" stroke-linecap="round"/>
        <path d="m309 377 38-15" stroke="#A8C9E2" stroke-width="10" stroke-linecap="round"/>
        <path d="m293 445 99-40" stroke="#D8EAE5" stroke-width="6" stroke-linecap="round"/>
        <path d="m293 461 55-22" stroke="#C5DFD8" stroke-width="4" stroke-linecap="round"/>
        <path d="m196 207 81 47 124-49-81-47Z" fill="#F0F8F4"/>
        <path d="m229 203 48 28 61-24-48-28Z" fill="#CEE8DF"/>
        <path d="m250 203 27 16 36-14-27-16Z" fill="#71BBA9"/>
      </g>
      <g class="visual-note" filter="url(#lv-small-shadow)">
        <rect x="104" y="177" width="109" height="126" rx="17" transform="rotate(-12 104 177)" fill="#FFF" stroke="#E0EEEA"/>
        <rect x="125" y="195" width="33" height="33" rx="9" transform="rotate(-12 125 195)" fill="url(#lv-blue)"/>
        <path d="m134 209 5 5 9-13" stroke="#FFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="m135 248 56-12m-52 30 42-9" stroke="#CDDFE2" stroke-width="5" stroke-linecap="round"/>
        <circle cx="184" cy="278" r="9" fill="#EDF7F2"/><path d="m180 278 3 3 5-6" stroke="#6BAF95" stroke-width="1.5" stroke-linecap="round"/>
      </g>
      <g class="visual-people" filter="url(#lv-small-shadow)">
        <rect x="379" y="343" width="126" height="76" rx="17" transform="rotate(9 379 343)" fill="#FFF" stroke="#E0EEEA"/>
        <circle cx="402" cy="378" r="16" fill="#DCEFEB"/><circle cx="402" cy="373" r="4.5" fill="#79B5A8"/><path d="M393 385c0-9 18-9 18 0" fill="#79B5A8"/>
        <circle cx="432" cy="383" r="16" fill="#E3EDF7"/><circle cx="432" cy="378" r="4.5" fill="#8AAAC9"/><path d="M423 390c0-9 18-9 18 0" fill="#8AAAC9"/>
        <circle cx="462" cy="388" r="16" fill="#F5ECD9"/><circle cx="462" cy="383" r="4.5" fill="#C6AD76"/><path d="M453 395c0-9 18-9 18 0" fill="#C6AD76"/>
      </g>
      <g class="visual-spark"><circle cx="442" cy="159" r="16" fill="#F4DBA8"/><circle cx="442" cy="159" r="7" fill="#FFF4D9"/><path d="M442 128v-8m0 78v-8m31-31h8m-78 0h8" stroke="#E8CEA0" stroke-width="2" stroke-linecap="round"/></g>
      <circle class="visual-dot visual-dot-one" cx="108" cy="411" r="7" fill="#87C9BC"/>
      <circle class="visual-dot visual-dot-two" cx="493" cy="273" r="5" fill="#9BBEDC"/>
      <circle class="visual-dot visual-dot-three" cx="260" cy="117" r="4" fill="#AFCFC6"/>
    </svg>
  </div>
</template>

<style scoped>
/* 动效按产品要求默认持续启用；只改变装饰图形，不占用焦点、不覆盖输入或延迟认证。 */
.login-visual { position:absolute; inset:0; display:grid; place-items:center; overflow:hidden; pointer-events:none; }
.login-visual-art { display:block; width:100%; height:100%; max-height:620px; overflow:visible; }
.visual-workspace { animation:visual-workspace-float 7s ease-in-out infinite !important; }
.visual-note { animation:visual-note-float 6s ease-in-out -1s infinite !important; }
.visual-people { animation:visual-note-float 6.8s ease-in-out -3.2s infinite !important; }
.visual-spark { animation:visual-workspace-float 5.2s ease-in-out -2s infinite !important; }
.visual-dot { animation:visual-dot-float 5s ease-in-out infinite !important; }
.visual-dot-two { animation-delay:-2s !important; }.visual-dot-three { animation-delay:-3.5s !important; }
.visual-progress { animation:visual-progress-flow 3.4s ease-in-out infinite !important; }
.visual-orbit { animation:visual-orbit-breathe 8s ease-in-out infinite !important; transform-origin:303px 322px; }
@keyframes visual-workspace-float { 50% { transform:translateY(-12px); } }
@keyframes visual-note-float { 50% { transform:translate(3px,-16px); } }
@keyframes visual-dot-float { 50% { transform:translate(-5px,-10px); opacity:.55; } }
@keyframes visual-progress-flow { 50% { opacity:.55; } }
@keyframes visual-orbit-breathe { 50% { transform:scale(1.035); opacity:.6; } }
</style>
