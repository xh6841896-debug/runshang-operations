import "./prototype.css";
import "./opening.css";
import "./embedded.css";

// 独立投屏统一走台阶版。旧版地址可继续打开台阶画面，无须重发播放地址。
const query = new URLSearchParams(window.location.search);
const projection = query.get("projection") === "1";
// 独立播放和彩排控制隔离，原有独立演示页仍可本地试看素材。
if (projection) {
  document.documentElement.dataset.raceProjection = "1";
  void import("./demo-projector.js").then(({mountDemoProjector})=>mountDemoProjector(query.get("screen")))
    .catch(()=>window.parent.postMessage({type:"race:projection-error"},window.location.origin));
} else {
  void import("./steps-entry.jsx");
}
