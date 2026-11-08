import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import "./embedded.css";

// 挂载在专用 HTML 里，卸载预览时关闭时间轴和 WebGL 上下文。
createRoot(document.getElementById("root")).render(<App />);
