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

## 网页贴图优化

独立项目针对首次网页加载压缩了 GLB 内嵌贴图，保留所有网格、骨骼、蒙皮权重、动画相关数据与材质参数。六个人物文件由 67,196,868 字节降至 9,753,688 字节，减少约 85.49%。

| 文件 | 优化前字节 | 网页版字节 |
|---|---:|---:|
| city-explorer.glb | 21,882,764 | 2,539,864 |
| city-human.glb | 15,206,332 | 2,059,732 |
| pedestrian-female-sport.glb | 7,011,812 | 1,501,804 |
| pedestrian-female.glb | 12,020,500 | 1,421,740 |
| pedestrian-male-striped.glb | 6,810,392 | 1,136,584 |
| pedestrian-worker.glb | 4,265,068 | 1,093,964 |

- 主角颜色贴图最大1024×1024，服装法线由4096×4096降为1024×1024并保留PNG；主角头发最大512×512，眉毛与眼睛最大256×256。
- 行人颜色贴图最大512×512，透明头发、眉毛与眼睛最大256×256。
- 不透明颜色贴图使用JPEG质量90、4:4:4采样；含有效透明通道的贴图保留PNG，原有透明轮廓继续参与材质渲染。
- 163个非图片bufferView与优化前数据逐字节相同。JSON除图片MIME、bufferView偏移／长度及总buffer长度外保持语义相同；没有网格简化、骨骼删减或权重重算。

优化脚本为 [`scripts/optimize-character-textures.py`](../../scripts/optimize-character-textures.py)，依赖Python3和Pillow，可在项目根目录手工执行：

```sh
uv run --with pillow python3 scripts/optimize-character-textures.py
```

脚本先验证全部文件的GLB区块、bufferView/accessor边界、顶点索引和骨骼索引，确认非图片字节及场景语义未改变后才原子替换各文件。已达到目标尺寸和格式的贴图不会重复编码，重复运行不会继续损失JPEG画质。运行时直接使用优化后的GLB，无需执行此脚本；它不属于CI测试或部署步骤。
