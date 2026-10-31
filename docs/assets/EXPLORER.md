# 城市主角

正式玩家由 [`src/city/camera.js`](../../src/city/camera.js) 创建独立 `city-explorer.glb`。`city-human.glb` 供近景行人使用；站立、步行、骑行和驾驶动作由 [`realistic-player-avatar.js`](../../src/city/realistic-player-avatar.js) 中的骨骼驱动实现。

主角资产为 53 根骨骼、9 个蒙皮网格、16,233 个顶点、28,044 个三角面。主体来自 MPFB 随附 CC0 数据：`base.obj`、`rig.game_engine.json`、`weights.game_engine.json`、`male_casualsuit05`、`short02`、`shoes05`、`young_caucasian_male`、`low-poly` 眼睛、`brown_eye` 和 `eyebrow001`。许可正文见 [LICENSE-MPFB-ASSETS.md](LICENSE-MPFB-ASSETS.md)。

外观调整：夹克、内搭、翻领和裤子拆成独立蒙皮部件；外套与内搭下摆收短，暖灰白外套配炭黑内搭及深色牛仔裤；使用有刘海体积的短发、适度脸型目标形变及统一自然暖肤；鞋子采用清爽浅色鞋面和深色外底。四肢长度、骨骼关节位置、原鞋几何和接触计算保持一致。

独立项目随附可直接加载的 GLB，运行游戏不需要 Blender 或 MPFB。原资产制作工具和原始 MPFB 数据库未包含在这个仓库内，因此这里不提供无法在当前仓库执行的重建命令。

在项目根目录安装依赖后，可手工运行主角相关回归：

```sh
node --test test/city-explorer-avatar.test.js test/city-layered-avatar.test.js
```

资产制作阶段已通过有限坐标、三角形退化、权重归一化和关节索引检查。主角在步行→骑行→驾驶→步行切换后鞋底接地，蒙皮顶点保持有限；上层斜坡接触测试通过。这些是资产制作记录；当前代码改动仍应运行对应回归。服装使用蒙皮形变，不包含布料模拟。
