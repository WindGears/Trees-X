# 三角钢琴结构展示建模档案

当前的 88 键传动、逐件图册和可回放的 Blender 工程见[三角钢琴装配复核](../grand-action.md)。本页记录 2026-12-17 从原网页迁移所得的模型和历史验收结果，保留原编号与原始统计口径。

2026-12-17 · 保持琴体、标识与材质原貌 · `piano-cfx`

## 选型、比例与来源

三角钢琴把纵向键杆、上方击弦机构和水平弦列放在同一琴壳内。适合通过剖切与分层解释从触键到发声的路径。结构参照 [Yamaha 部件图和动作说明 P1 至 P4](../references.md#三角钢琴)。这些资料用于本轮核对。模型未获得厂方认证，不能由外观或展示名称推断原厂物料清单。

用户自有 [Kimi 页面](https://k3-piano-cfx.ok.kimi.link/sound-path.html)的原工程丢失。2026-10-09 的[迁移记录](../../../.ai/piano-migration-validation.md)与提交 `ba36f94` 留有恢复链。源页面是程序化几何和照片轮廓重建。恢复使用页面快照与源代码，未找到早期的 Blender 建模工程、逐步操作录像或完整提示词。历史网页制作与本次 AI 辅助审计分开记载。照片未打包发布。

本机 `artifacts/kimi-imports/piano-cfx/assets/reference/` 内可以核对以下脚本。

- `outlines.json`、`assembly-action.js` 和 `assembly-body.js` 提供轮廓、键盘布置与琴壳定位。建模约定 X 轴从前方向琴尾，Y 轴向上，Z 轴由低音方向指向高音方向。键盘布局使用 88 个音位和 52 个白键间距，白键节距按 1.76 ÷ 52 计算。琴盖取 34° 的展示角度。均为源代码参数，不能当成实物尺寸。
- `section-geometry.js` 处理分割与轮廓封口。`sound-path.js` 第 44 行累计分割前的三角面数。源报告记载 7 个未闭合轮廓，保留该限制。
- `sound-path-flat.js` 与 `sound-path-motion.js` 提供平铺和动作数据。[导入程序](../../../scripts/import-kimi-piano.mjs)离线重放、导出两套表现与原生轨道，并单独保留透明度曲线。原页面的渲染器、控制器和照片均不作为运行依赖。

## 本轮建模核查

通过 [Blender 复核脚本](../../../scripts/graduation/inspect_piano.py)直接读取运行 GLB 和绑定文件，复核 SHA-256，导入 Blender 5.2.2 LTS。在本机新建的 `assembly.blend` 内写入来源编号、所属层和表现模式，按第一章透明度掩码设置可见性，并回读工程。该文件用于结构检查。完整的 93 条透明度曲线由网页适配器采样，Blender 时间轴单独播放不能还原整套展厅效果。源模型文件保持原样。

| 对象或过程 |         数量 | 统计口径                                                                           |
| ---------- | -----------: | ---------------------------------------------------------------------------------- |
| 语义单元   |          823 | 每个单元同时关联剖切与平铺表现。334 个带明确结构层标签，489 个保留源标签 `unknown` |
| 源几何     |   423,182 面 | 分割前输入，由历史源脚本累计                                                       |
| 剖切表现   |   433,822 面 | 两侧实际几何合计，含 246 个封口表面的 2,938 面。比输入多 10,640 面                 |
| 平铺表现   |   765,140 面 | 独立表示，不与剖切表现同时作为实物零件计数                                         |
| 运行文件   | 1,198,962 面 | 5,527 个网格和 21 个线对象。5,548 个材质，5,145 个表面有 UV 层                     |
| 运动       | 2,461 条通道 | 34 个形变网格，另有 93 条透明度曲线，每条 701 点                                   |

以原 GLB 局部坐标检查 3,357,136 个法线向量，长度误差超过 0.002 的为 0。159 个表面有面积小于 10⁻¹² 的三角形，共 2,444 面，其中 1,348 面计算面积为零。Blender 导入后，21 个表面共有 1,415 个面角的法线长度超出该阈值。这 21 个表面都有极小三角形，不能仅凭重合判定因果。未删面、重算法线或替换品牌。后续若要处理需同时验证原轨道、形变和两套表现。

## 章节和实际绑定

[钢琴适配器](../../../src/lib/workbench/pianoAdapter.ts)将统一进度映射到 7 秒的源片段。桌面播放配置为 21 秒。下表用进度而非播放时长定位。每一行均从生产构建的 WebGPU 场景读取，遍历可见节点并对照独立采样的透明度掩码。数量包含线对象，未扣除遮挡或视锥裁剪。

| 进度 | 内容         | 视角 ID          | 可见表面 | 至少一个表面可见的单元 |
| ---- | ------------ | ---------------- | -------: | ---------------------: |
| 0    | 整机         | perspective      |    2,130 |                    823 |
| 1/7  | 剖切         | piano-section    |    2,376 |                    823 |
| 2/7  | 键盘         | piano-keys       |    1,642 |                    334 |
| 3/7  | 击弦机构     | piano-action     |    1,642 |                    334 |
| 4/7  | 弦列与铁板   | piano-strings    |    1,642 |                    334 |
| 5/7  | 音板与弦桥   | piano-soundboard |    1,642 |                    334 |
| 6/7  | 制音器与踏板 | piano-dampers    |    1,642 |                    334 |
| 1    | 全部平铺     | knoll            |    2,173 |                    823 |

中间五章的构件经过移位、透明度调整和不同机位观察。动作展示结构关系，不模拟逐键敲击、软踏板横移、真实制音、弦振动或声学辐射。没有音频。八段原生布局与九步导览分别计算，第九步回整机。

## 复现

从仓库根目录执行以下命令可回读原始几何。首次存档的八张截图保留在旧目录中。现行的 `capture-piano.mjs` 校验新装配模型并写入独立目录。

```bat
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/graduation/inspect_piano.py
blender --background --factory-startup --disable-autoexec artifacts/graduation/models/piano/assembly.blend --python-exit-code 1 --python scripts/graduation/inspect_piano.py -- --readback
```

本机 `artifacts/graduation/models/piano/` 内有工程、`blender.json` 与 `chapters/` 下的八张实机图和 `frames.json`。运行输入以 [manifest.json](../../../public/models/bundles/kimi-piano/v1/manifest.json) 的摘要为准。[source-record.json](../../../public/models/bundles/kimi-piano/v1/source-record.json)记载导出及空材质扩展修复。旧生产记录中的中间摘要不能代替当前入口摘要。
