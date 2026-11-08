# 赛事大屏版本预览

从「赛事大屏 → 版本预览」比较三个版本：

- 线上原版使用现有 `public/race-engine/index.html` 与赛场同款播放器，由管理页传递演示快照。
- 台阶动画版沿用独立项目 `main` 的台阶舞台与计分节奏，保留开场、晋级转场和颁奖。
- 天都峰 3D 版沿用独立项目 `codex/mountain-round3` 的晋级、登山、奖项流程，并在本仓库细化地形。后两个版本共用片头、榜单、素材和分数控制。

三版都使用 `public/race-engine/visuals` 的两张原始裁剪图：`screen-1.png` 左屏、`screen-3.png` 右屏。台阶和天都峰的组合模式只渲染一次前景，两屏各用自己的背景；正式场次自定义背景仍优先。预览从不调用比赛计分接口，切换版本不会改正式场次。

### 重建天都峰

在 `frontend` 下使用 Blender 4.5.3 与锁定的前端依赖：

```powershell
blender --background --factory-startup --python-exit-code 1 --python race-engine/variants/model-source/author-model.py
node race-engine/variants/prepare-tiandu-routes.mjs
```

首条命令由 `model-source/terrain.json` 的公开高程与细化参数生成 `public/race-engine/variants/models/tiandu-stage.glb`。第二条从五个相差 72° 的山脚沿模型三角面取样，输出浏览器使用的 `tiandu-routes.json`。模型更换后需一并重建路线。高程与形体参考的出处见同目录 `tiandu-white-sources.txt`。

网关仅对原版及独立动画的两个 HTML 入口开放同源嵌入；预览所用素材不含正式比赛数据。
