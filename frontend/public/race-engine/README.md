# 原版赛事渲染器

2026-10-29：新旧赛制统一使用本渲染器，撤回按赛制切换到新舞台的设计。`calibration.js` 只在原版元素上应用服务端已授权的位移，原 CSS、字体和影片继续保留。100 分刻度及加赛排序由同步适配层传入，不重新绘制舞台视觉。

来源：`xh6841896-debug/fujian-customs-race-display`，提交 `448a8dab3006e2bdd64ddea5e03f7444a35ab9b2`。从本机同提交副本的 `public/race-refined` 引入。

`refined.css`、`summit.css`、`background.js`、`summit-transitions.js`、影片、海报、角色和字体均保持原文件内容。`refined.js` 和 `summit.js` 增加服务端快照入口、动态队伍支持、默认完整动效及双侧输出适配；`rendered-stage.js` 和 `cinematic-awards.js` 仅把影片地址接到内存复用入口，继续使用原来的流光、滚动数字、五阶缓动、反超、晋级飞入和颁奖演出。

`bridge.js`、`bridge.css` 是本系统的只读同步适配层。父页面按同源和 iframe 身份校验传递授权快照；渲染器没有计分接口和持久化状态。安全网关仅允许本目录 `index.html` 被本站嵌入，其他页面仍禁止嵌入。

公网颁奖转场前通过 `summit.js` 的接入方法等待预备影片可播放，避免首次加载超过原版 4.5 秒保护时退回海报；没有修改原影片、颁奖时间轴或转场样式。

`media-cache.js` 让两侧及预备播放器共享一次下载的三段原影片。影片只驻留当前 iframe 内存，不缓存业务快照、员工会话或签名背景；第二环节晋级时开始准备，直接打开第三环节或颁奖页时先准备再播放，避免公网多个播放器争用带宽。
