# LUMEN CITY · SDR 转制 HLG HDR

## 交付

- `lumen-city-hlg-hdr.mp4`：85.5秒、1080p30、HEVC Main 10、HLG、BT.2020 NCL、hvc1。保留原有44镜头、31区域与配乐。
- `lumen-city-sdr-reference.mp4`：原SDR成片的未重新编码副本。
- `hdr-luminance-distribution.png`：全片逐帧占比与六个时刻的亮度分布。黄色：Y′>75%；橙色：Y′>90%。
- `hdr-validation.json` / `hdr-frame-statistics.csv`：最终解码成片的完整统计。
- `hdr-output-probe.json`：ffprobe实际编码信息。

## 转换

源文件实际标签是BT.709色域、sRGB transfer、limited range；按此解码，并在线性域转换至BT.2020。以1000nit参考显示、HLG gamma 1.2计算inverse OOTF及HLG OETF，将未增强的中性SDR白映射到HLG75%。这是真实像素转换的SDR转制HDR，不能恢复原始8位素材中已经丢失的细节。

使用65³三维LUT和四面体插值；颜色饱和轻增4%，暗部最多压低2.5%。原本明亮的区域通过固定亮度软选区提升，RGB信号上限91%，为压缩振铃留余量。固定阈值避免逐帧追逐百分位产生亮度闪烁。每秒抽两帧，在原尺寸像素中取样而不缩图，避免抹掉细小高光；验收读取最终成片全部2565帧。

最终使用x265 medium/CRF4，并关闭psy-rd/psy-rdoq，以减少强反差边缘的重建误差，文件体积相应较大。显式使用Level5.0 High tier、100Mbps VBV约束及transform skip，匹配高质量成片码率与建筑锐边。增加0.6像素的轻微高斯平滑，减轻高反差边缘的压缩振铃。滤镜末尾显式setparams与编码器VUI同时设置HLG/2020，防止继承源片标签。

中间版本均经过全片审计。初版CRF18有少量超限；94%余量/CRF4版本仍有4个超限Y采样，进一步改为91%。Level5.1的关键帧MinCR限制使切镜帧出现尖峰，改为5.0及transform skip后仅24秒和51秒各有2个极值。追加0.6像素平滑后，这两个片段的原始Y最大值分别为869和877，均无超限，再统一导出并检查全片。

人物步行、骑行、篮球以及结尾镜头关闭额外高光增强；固定空间选区保护顶部标志、开场大标题和底部字幕。该选区基于位置与亮度，不是语义分割，也会保护选区内其他内容。

## 测量方法

最终成片全部2,565帧（5,318,784,000个Y采样）实测：

| 项目 | 结果 |
|---|---:|
| Y′ >75% | 7.162746654% |
| Y′ >90% | 0.364864431% |
| Y′ >100% | 0个 |
| 原始Y最大值 | 881（93.26%） |
| 首帧Y′ >75% | 4.041763117% |
| 低于标准黑64 | 12个（最小60） |

全片高光占比与上限通过验收。图中>75%的总占比包含橙色>90%的部分。低于标准黑的极少数重建值如实保留在统计中。

FFmpeg解码为原生`yuv420p10le`，每帧直接读取前1920×1080个16位存储的Y采样，跳过U/V；没有经过gray转换。10位limited标准范围64–940，归一化为`(Y−64)/876`：

| 检查 | 原始Y码值 |
|---|---:|
| >75% | ≥722 |
| >90% | ≥853 |
| >100% | ≥941 |

这些值表示非线性Y′信号，不等同于屏幕实际尼特。统计覆盖字幕与所有区域，未裁切统计范围；图中灰阶底图仅供诊断，不是HDR观感预览。

HLG文件需在支持HDR的播放器与显示器上观看。没有进行iPhone/X上传后的实机测量；平台转码后的HDR保留和实际峰值亮度未验证。

## 制作记录

制作使用Python3、NumPy、Pillow、Matplotlib以及带libx265的FFmpeg/ffprobe。本目录保留成片验收说明、原始Y统计摘要与编码信息；路径字段已整理为独立项目的相对路径。完整HDR及SDR成片位于GitHub Releases，本地副本位于被Git忽略的`media/`。视频制作过程不属于游戏运行依赖。

## 依据

- [ITU-R BT.2100：HLG函数和数字码值](https://www.itu.int/dms_pubrec/itu-r/rec/bt/R-REC-BT.2100-2-201807-S%21%21PDF-E.pdf)
- [ITU-R BT.2408：HDR参考白与SDR转换](https://www.itu.int/dms_pub/itu-r/opb/rep/R-REP-BT.2408-5-2022-PDF-E.pdf)
- [FFmpeg滤镜文档](https://www.ffmpeg.org/ffmpeg-filters.html)
