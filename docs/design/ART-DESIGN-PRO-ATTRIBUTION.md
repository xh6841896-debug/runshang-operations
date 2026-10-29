# Art Design Pro 移植与第三方许可

界面参考与移植自 [Daymychen/art-design-pro](https://github.com/Daymychen/art-design-pro)，固定提交 `f3aaf58eec1a0e988f162352c33862327a484f95`，MIT，Copyright (c) 2025 SuperManTT。完整许可见 [ART-DESIGN-PRO-LICENSE](ART-DESIGN-PRO-LICENSE)。

- `frontend/src/assets/art-settings/` 原样保留上游 `src/assets/images/settings/` 内的主题、菜单布局和菜单风格 PNG。
- `frontend/src/assets/art-login.svg` 原样保留上游 `src/assets/images/svg/login_icon.svg`。
- 外壳尺度、颜色、菜单和标签外观、设置抽屉顺序、页面/主题过渡和按钮波纹依据上游实现适配，正式代码带有中文职责说明。
- 新增 `@iconify/vue` 5.0.4（MIT）和 `@iconify-icons/ri` 2.0.0（Apache-2.0）。Remix 图标逐个静态导入，本地构建包含所需数据，内网运行不请求 Iconify 的远端服务。许可证同时保存在 `frontend/public/licenses/`，构建时复制到生产包。

公司 Logo 属于润商网络原项目资产。业务 API、模块门禁、CSRF、审计、会话和私有存储策略继续使用原实现。上游演示数据未进入正式业务。

## 细节补全

`frontend/src/styles/art-refinement.css` 的顶栏图标动效使用上游 `art-header-bar/index.vue` 相同的角度、时长和关键帧；`ArtFireworksEffect.vue` 改编自 `art-fireworks-effect/index.vue` 的粒子形状、数量、速度、重力、旋转与淡出，省去图片预载和全局总线，加入减少动态及页面隐藏清理。工作台卡片分区参考 `dashboard/console`，显示本系统真实授权接口的数量。

## 业务组件替换（2026-10-27）

表格、表单和搜索区依据上游 `art-table`、`art-form`、`art-search-bar` 的 Element Plus 结构接入原业务。裁剪、视频、富文本、二维码和拖拽采用上游同类库 `vue-img-cutter`、`xgplayer`、wangEditor、`qrcode.vue`、`vue-draggable-plus`；定位式右键菜单依据 `art-menu-right` 适配现有项目与标签动作。导出改用 ExcelJS，导入仍由原服务端处理，未带入上游演示数据或新增示例菜单。

业务对应关系及未验证范围见 [Art 组件业务替换](../Art组件业务替换-20261027.md)。本轮新增库的作者声明与许可文件保存在 `frontend/public/licenses/art-components/`，具体版本以锁文件为准。

## 2026-10-27 系统管理与异常页适配

- 异常插画 `frontend/src/assets/art/{403,404,500}.svg` 原样来自上述固定提交的 `src/assets/images/svg/`，保留原仓库 MIT 授权。
- `ArtException.vue`、`ArtResultPage.vue` 按上游 `components/core/views/exception/ArtException.vue` 和 `components/core/views/result/ArtResultPage.vue` 的布局适配本项目语义主题、权限恢复及真实导入结果。
- 日期统一使用与上游高级表单相同的 Element Plus DatePicker / TimePicker，本项目适配层保留现有字段校验、业务字符串格式和明暗主题。
- Java 演示站在本次环境中无法打开；用户列出的菜单按现有业务和上述本地固定版本源码实现，未宣称完成该在线站点的像素验收。
