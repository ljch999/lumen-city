# PLAN — 城市游戏独立发布

## Status: validating
## Task: 001
## Related: N/A
## Baseline Commit: N/A（新建独立仓库）

## Goal
将城市游戏提取到独立lumen-city目录，创建Git及GitHub仓库，并由GitHub Actions构建发布Pages。

## Acceptance Criteria
- 原项目保留；独立项目依赖和资产完整，页面子路径可运行。
- 发布到zuoge85/lumen-city；Pages可加载城市和主角。
- 本地手工相关回归；CI只构建发布，禁止运行测试；禁止逐文件哈希。
- 保留资产许可和出处，成片不进Git历史，作为展示附件处理。

## Decisions
- 用户本轮明确授权创建仓库、推送和网页发布，直接完成。
- 子代理已探索并给出完整文件级方案：Vite静态站，base相对路径；修正HTML和脚步音频绝对路径。
- 独立架构阶段省略：方案已具体到文件且无待裁决分歧。
- 使用公开仓库和GitHub Pages；GitHub连接器缺少仓库创建/Pages接口，使用现有gh登录。
- 保留已有city测试及其传递依赖；不复制无关鹈鹕应用与录制缓存。

## Validation
- 已提取235个JS源模块、274个现有city测试文件及其依赖，模型和音频完整。
- 本地7个相关测试文件共81项通过；HTML、音频、相机、骑行和人物相关改动验证完成。
- 独立审查通过依赖闭包、Pages子路径、CI禁止测试约束和定向凭据检查；已补充随Pages发布的Three完整许可。
- 本地Vite实际进入城市成功：HUD、主角、建筑和车辆可见，错误面板未触发。补充网站图标，修复浏览器唯一404请求。
- 导入文件保留原有格式；diff whitespace检查提示少数原有文末空行与第三方许可空格，不改写第三方许可正文。
- GitHub仓库创建并推送，首轮Pages流水线成功：https://github.com/zuoge85/lumen-city/actions/runs/41218628667 。CI仅安装/构建/发布，未运行测试。
- 公网验证发现人物资源67.2MB导致首次加载过慢，网页贴图优化至9.75MB（主角2.54MB）。直接内容比对确认163个非图片bufferView一致；相关人物14项回归通过。
- 优化版Pages发布成功：https://github.com/zuoge85/lumen-city/actions/runs/41219684779 ，线上地址 https://zuoge85.github.io/lumen-city/ 。
- 优化后本地主角外观正常。公网HTML、JS、CSS、主角和多个行人返回200；直接HEAD确认主角/NPC为优化版体积。
- 当前网络下公网下载极慢，贴图下载20秒只收到部分数据，浏览器导航和完整加载多次超时；没有据此声称已完成公网完整试玩。此项仍待网络条件允许后验证。
- 版本发布页已公开：https://github.com/zuoge85/lumen-city/releases/tag/v1.0.0 。SDR展示片与亮度图已上传；HDR附件由同一后台上传进程继续传输。
