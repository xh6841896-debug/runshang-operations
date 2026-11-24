# 赛事大屏版本预览

从「赛事大屏 → 场次控制台 → 屏幕管理」将三个版本投到已经打开的播放窗口：

- 线上原版使用现有 `public/race-engine/index.html` 与赛场同款播放器，由管理页传递演示快照。
- 台阶动画版沿用独立项目 `main` 的台阶舞台与计分节奏，保留开场、晋级转场和颁奖。
- 山体 3D 版保留 11 月 10 日更新后的独立模块与模型，位于 `public/assets/race-mountain-20261110` 及 `public/race-engine/variants/models/purple-grade-mountain-20261110*`。入口由 `main.jsx` 分流，重新构建不会退回此前的天都峰效果。

三版都使用 `public/race-engine/visuals` 的两张原始裁剪图，`screen-1.png` 为左屏，`screen-3.png` 为右屏。投屏窗口传入屏号和 `projection=1`，再从同源父页面接收彩排快照。第二环节和第三环节的分数各自保存，晋级、转场和颁奖只由控制台切换。山体第三环节的管理卡片使用 `projection-tiandu.webp` 作舞台参考，两个独立窗口继续播放实际动效。山体投屏模块在构建时生成，沿用已发布的模型和赛道。

### 重建历史天都峰模型

以下源码保留旧天都峰的可编辑模型与路线，不会替换当前山体版正在使用的 11 月 10 日模型。

在 `frontend` 下使用 Blender 4.5.3 与锁定的前端依赖：

```powershell
blender --background --factory-startup --python-exit-code 1 --python race-engine/variants/model-source/author-model.py
node race-engine/variants/prepare-tiandu-routes.mjs
```

首条命令由 `model-source/terrain.json` 的公开高程与细化参数生成 `public/race-engine/variants/models/tiandu-stage.glb`。第二条从五个相差 72° 的山脚沿模型三角面取样，输出浏览器使用的 `tiandu-routes.json`。模型更换后需一并重建路线。高程与形体参考的出处见同目录 `tiandu-white-sources.txt`。

网关仅对原版及独立动画的两个 HTML 入口开放同源嵌入；预览所用素材不含正式比赛数据。
