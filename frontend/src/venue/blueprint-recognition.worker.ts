import { recognizeBlueprint } from "./blueprint-recognition";

// 像素只在本机工作线程中分析，避免复杂图纸阻塞编辑画布。
self.addEventListener("message", (event: MessageEvent<ImageData>) => {
  self.postMessage(recognizeBlueprint(event.data));
});
