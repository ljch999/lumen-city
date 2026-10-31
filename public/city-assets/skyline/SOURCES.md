# 天际线模型与材质来源

本目录供当前城市本地开发和视觉评估，资源复制自来源项目 `pelican-429/`，没有修改来源项目。

- `T01.glb`、`T02.glb`、`T05.glb`、`N4.glb`、`LR-A.glb`：来源于该项目的 `public/scenes/skyline-dusk/buildings/`；对应 Blender 建模脚本、各方向检查图和通用建模工具位于 `assets/models/skyline-dusk/buildings/`。脚本按该项目 `public/catalog/future-skyline-game/game-03.png` 及相关白天参考制作。
- `tower-glass-*`、`spire-glass-*`、`plaza-*`、`roof-*` 与 `concrete.jpg`：来源于 `public/scenes/skyline-dusk/`，立面、地面和顶面图像由该项目使用 `gpt-image-2.5` 生成；原始图像、提示词及运行时贴图制作记录见 `assets/concepts/skyline-game-03-3d/textures/`，特别是 `build_textures.py`。本地模块根据材质名称重新连接日间色图、夜间发光图和混凝土图，并参照原项目翻转 GLB 立面 UV。
- 参考实现：`src/render/city/skyline-dusk-kit.ts` 与 `src/render/city/skyline-dusk-buildings.ts`。当前城市按步行尺度重新居中地面原点，对非地标高楼进行均匀缩放并设置适合黄昏场景的发光强度。

上述相对路径均指 `pelican-429/`。来源项目的 [LICENSE](LICENSE) 和 [NOTICE](NOTICE) 已随资源保留；其使用 Apache 2.0 文本加 Commons Clause，并规定第三方作品仍遵循各自许可。使用或分发时须遵守这些条件并保留适用署名。本文仅记录来源，不断言商业使用授权已经确认。
