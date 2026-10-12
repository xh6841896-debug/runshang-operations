# 赛事播放素材

该目录保留首版引入的备用素材。当前播放已改为直接复用 `../race-engine` 中的原版渲染器与素材，本目录不再被播放组件引用。

本目录复用用户提供的 `xh6841896-debug/fujian-customs-race-display` 项目素材，基准提交 `448a8dab3006e2bdd64ddea5e03f7444a35ab9b2`。原始项目在本机的同提交副本中提取，不重新生成或修改影片内容。

| 文件 | 用途 |
| --- | --- |
| `race.mp4`、`race.png` | 第三环节奖杯影片与静态降级画面 |
| `finale-loop.mp4`、`finale-loop.png` | 颁奖奖杯，进入后循环播放 |
| `awards-backdrop.mp4`、`awards-backdrop.png` | 颁奖氛围影片与静态降级画面 |
| `mascot-hd.png` | 福小窗角色 |

这些装饰素材通过前端静态资源发布，不包含比赛数据。工作人员上传的主视觉保存在授权的私有对象存储，不写入本目录。
