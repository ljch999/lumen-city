# 第三方内容与素材说明

本文件记录本项目实际使用的依赖和资产来源，不将整个项目或所有素材重新授权为同一种许可。各项内容保留原权利人的许可和署名；未在本文件列出的项目代码不因使用第三方库而自动取得该库的许可。

## Three.js

- 运行时三维库：Three.js 0.180.0。
- Copyright © 2010–2025 three.js authors。
- 许可：MIT。[完整许可正文](public/licenses/three-LICENSE.txt)随仓库与页面资源发布；上游见 [Three.js LICENSE](https://github.com/mrdoob/three.js/blob/r180/LICENSE)。

## Vite

- 开发与构建工具：Vite 8.1.5。
- Copyright (c) 2019-present, VoidZero Inc. and Vite contributors。
- Vite 核心采用 MIT；它随附的第三方依赖另有对应说明，详见安装包中的 `node_modules/vite/LICENSE.md`。

## 人物模型

适用目录：`public/city-assets/characters/`。

主角与行人模型使用 MakeHuman / MPFB 随附的人体、皮肤、骨骼、权重、服装、鞋、头发、眼睛和眉毛数据生成。已保存的素材说明将这些数据列为 CC0 1.0；素材头部列有 Data Collection AB、Joel Palmius、Jonas Hauquier。MPFB 插件程序本身的 GPLv3 许可与这些导出资产的许可范围不同，GLB 不包含该插件程序代码。

- [随资产保留的 CC0 正文](docs/assets/LICENSE-MPFB-ASSETS.md)
- [主角结构与外观说明](docs/assets/EXPLORER.md)

## 复用的树木、天际线模型及材质

来源项目：**鹈鹕 429 / Pelican 429**。Copyright 2026 the respective Pelican 429 copyright holders。

本项目保留来源项目的 Apache License 2.0 文本加 Commons Clause License Condition v1.0。这是附加 Commons Clause 的条款组合，不能标为未修改的 Apache-2.0。第三方作品继续遵循各自的许可。

- `public/city-assets/broadleaf.glb`、`palm.glb`：由来源项目通过 Tripo 生成。[树木来源记录](public/city-assets/SOURCES.md)没有确认生成时账户的商业授权状态。
- `public/city-assets/skyline/`：建筑来自来源项目的 Blender 建模，材质来自其图像生成与贴图处理流程。[天际线来源记录](public/city-assets/skyline/SOURCES.md)描述了这些来源。
- [完整 LICENSE](public/city-assets/skyline/LICENSE)
- [原项目 NOTICE 与 Commons Clause](public/city-assets/skyline/NOTICE)

来源说明中的原项目路径用于记录来历，不是运行本项目的依赖。本说明不表示来源项目为本项目背书，也不宣称生成资产的全部商业授权已获确认。

## 音频

`public/city-audio/traffic.mp3`、`rain.mp3`、`footsteps.wav`的原始来源记录均注明 CC0，作者分别包括 Joseph Sardin 与 Kresiek The Furry。具体作品、作者及许可链接见 [音频来源](public/city-audio/SOURCES.md)。

`orbit-loop.wav`由项目脚本合成，未使用第三方采样。展示视频及配乐的制作说明位于 `docs/showcase/`；没有将该目录所有内容声明为第三方音频的 CC0 许可。
