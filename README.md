# 霓光城 · LUMEN CITY

一个可以步行、骑行、驾驶和飞行探索的现代高科技城市，使用 Three.js 构建。晴天街景、夜间灯光、雨天环境、轨道交通、公共建筑和可交互室内空间共同组成城市。

**[在线进入城市](https://zuoge85.github.io/lumen-city/)** · [GitHub 仓库](https://github.com/zuoge85/lumen-city) · [展示视频下载](https://github.com/zuoge85/lumen-city/releases)

![城市实景](docs/showcase/first-frame.png)

## 玩法

- 自由步行、跑跳、骑行、驾驶、飞行；切换第一／第三人称、俯瞰和独立观察镜头。
- 城市道路、公共交通、滨水街区、机场、商业与住宅区域；多处室内空间和交互活动。
- 昼夜与降雨切换，交通声、脚步、雨声与城市音乐。
- 支持键鼠和触屏操作。首次进入需加载人物与场景资源，建议使用支持 WebGL2 的现代浏览器。

| 操作 | 键位 |
|---|---|
| 移动／环视 | WASD 或方向键／鼠标、IJKL |
| 加速／慢速 | Shift／Alt |
| 跳跃 | Space |
| 飞行／升降 | F／Space、C |
| 上下车、骑行、电梯 | 靠近后按 E |
| 第一／第三人称 | V |
| 俯瞰／独立观察 | B／O |
| 地图／时段／降雨／声音 | M／T／R／U |

完整操作说明显示在游戏进入界面。触屏设备使用画面中的摇杆和按钮。

## 本地运行

需要 Node.js 22.12 或更新版本。

```sh
npm ci
npm run dev
```

打开终端显示的地址，默认是 `http://127.0.0.1:5292/`。`/city.html` 也可进入同一个游戏。

测试仅在开发机或预发布环境手工执行：

```sh
npm test
```

## 发布

GitHub Actions 构建静态页面并部署到 GitHub Pages；CI 不运行测试。Vite 使用相对资源路径，同时输出 `index.html` 和 `city.html`，适用于仓库子路径 `/lumen-city/`。

游戏逻辑与资源可独立运行，不依赖原先的其他演示项目或本机目录。

## 展示视频

85.5 秒全城展示片覆盖 31 个地理标签及主要玩法类别，提供 SDR 对照与 HLG HDR 版本。视频作为 [GitHub Releases 附件](https://github.com/zuoge85/lumen-city/releases)发布；本地副本放在 `media/`，不纳入 Git，也不随 Pages 页面打包。

- [镜头与覆盖说明](docs/showcase/COVERAGE.md)
- [HDR 转换与验收说明](docs/showcase/HDR.md)
- [HDR 亮度分布图](docs/showcase/hdr-luminance-distribution.png)
- [主角资产说明](docs/assets/EXPLORER.md)

## 目录

```text
index.html / city.html   游戏入口
src/city/               城市、交通、人物与交互
src/standing-ride/      骑行几何与共享运动数据
public/city-assets/     模型与贴图
public/city-audio/      音频及来源说明
test/                   本地手工测试
docs/                   资产与展示说明
media/                  本地视频副本（不跟踪）
```

## 素材与许可

本仓库包含适用不同条款的代码和素材，不能统一视为 MIT 许可。人物素材来源为 MPFB CC0 数据；环境音频来源为 CC0 作品；复用的城市资源保留原项目的 Apache 2.0 文本加 Commons Clause 及相关署名。生成素材的来源记录不等于对全部商业使用权的确认。

具体范围及原文见 [第三方说明](THIRD_PARTY_NOTICES.md)。
