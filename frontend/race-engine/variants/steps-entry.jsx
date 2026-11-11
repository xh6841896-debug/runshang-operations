import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";

// 台阶动画仅挂载到预览页根节点，不读取或修改正式比赛数据。
createRoot(document.getElementById("root")).render(<App />);
