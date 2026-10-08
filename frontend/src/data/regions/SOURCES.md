# 地区数据来源

`china-divisions.json` 是 [mumuy/data_location](https://github.com/mumuy/data_location) 的 `list.json` 原样副本，采用同目录保留的 MIT License；版权归 Haole Zheng 所有。

- 固定上游提交：[`53845823b534f38b6dbdf477d3e4ee5a9c8c31f8`](https://github.com/mumuy/data_location/tree/53845823b534f38b6dbdf477d3e4ee5a9c8c31f8)，提交时间 2026-10-08 01:58:21 UTC。
- 获取日期：2026-10-08。
- 原文件 SHA-256：`848d00f6e09ea3d292c666648f763920ab8c94b8c83874971c680bf168cf307a`。
- 内容：3,433 个省、地级、区县等区划节点，覆盖 34 个省级选项。区县数包含上游为港澳台整理的选项，不能直接用作官方行政区划统计。
- 维护者说明：省、市、区数据整理自民政部门、国务院公告及国家统计局；[上游固定版 README](https://github.com/mumuy/data_location/blob/53845823b534f38b6dbdf477d3e4ee5a9c8c31f8/README.md) 提到乡镇数据更新至 2026 年 9 月，但 `version.js` 显示 2026 年 4 月。因此本系统只声明使用上述固定快照，不声明它是民政部 2026 年官方完整发布版。
- 港澳台代码为维护者整理的非官方自定义编码。系统仅将编码用于选择器内部定位；业务接口和数据库继续保存中文路径，不把这些编码当作官方行政区划代码。

`utils/regions.ts` 从这份本地平面数据建立最多三级的省、市、区县树；直辖市及省直管区县直接接在省级节点下，避免生成不存在的行政层级。没有区县的地级市仍可选择。未知旧地区文字保留原文，只有用户明确重新选择或清空才修改业务字段。

地区数据随源码打包，不在用户浏览器运行时请求第三方服务。更新时替换固定提交的 `list.json`、核对许可证和变更，更新本说明，并运行 `tests/regions.spec.ts` 与 `tests/RegionPicker.spec.ts`。
