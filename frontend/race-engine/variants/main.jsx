import "./prototype.css";
import "./opening.css";
import "./embedded.css";

// 挂载在专用 HTML 里，卸载预览时关闭时间轴和 WebGL 上下文。
// 山体版保留 11 月 10 日已发布的模块；台阶版从源文件构建，避免整合时退回旧山体。
// 相对 HTML 入口定位静态模块，主站及 /hwpx/ 子目录均沿用各自的资源根目录。
const query = new URLSearchParams(window.location.search);
const variant = query.get("variant");
const projection = query.get("projection") === "1";
// 独立播放和彩排控制隔离，原有独立演示页仍可本地试看素材。
if (projection && (variant === "steps" || variant === "tiandu")) {
  document.documentElement.dataset.raceProjection = "1";
  void import("./demo-projector.js").then(({mountDemoProjector})=>mountDemoProjector(variant,query.get("screen")))
    .catch(()=>window.parent.postMessage({type:"race:projection-error"},window.location.origin));
} else if (variant === "tiandu") {
  const mountain = new URL("../../assets/race-mountain-20261110/index-animation-local.js", window.location.href);
  void import(/* @vite-ignore */ mountain.href);
} else if (variant === "awards") {
  // 本机颁奖草稿独立加载，保留远端新版山体和台阶入口的行为。
  void Promise.all([import("react"), import("react-dom/client"), import("./AwardsEffectsPreview.jsx")])
    .then(([React, { createRoot }, { AwardsEffectsPreview }]) => {
      createRoot(document.getElementById("root")).render(React.createElement(AwardsEffectsPreview));
    });
} else {
  void import("./steps-entry.jsx");
}
