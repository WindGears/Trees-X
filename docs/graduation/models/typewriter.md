# 机械打字机外壳改形档案

2026-12-17 · `rolled-shoulders-v1` · 桌面展厅

## 设计依据与历史

选择开放式键盘、扇形字杆和横置滚筒的手动打字机构型，便于从键帽连续追踪到字杆。模型采用项目自定比例，无法据此推算厂方尺寸、真实行程或生产公差。以下记录区分可追溯历史和本次新增工作。

- 用户确认[原 Kimi 作品](https://k3-typewriter.ok.kimi.link/)由本人创建并允许项目复用与 GitHub 同步。导入快照在本机 `artifacts/kimi-imports/typewriter/index.source.html`，源码中的 U 形罩和键框由截面放样及边缘扫掠形成。没有证据证明全部细节经手工测绘。原始提示词及每一步人工调整无法完整还原。第三方参考照片不随项目分发。
- 源 HTML 第 4 至 11 行自述参考了美军 TM 37-305、AMES 1960 年第 10 号目录的 Underwood 部分、Smith-Corona 便携机资料和 Todd McLellan 的《Things Come Apart》。这是原文件中的线索，缺少每张轮廓的逐一对应证据。本轮另以[实物与机构图 T1 至 T5](../references.md#手动打字机)核对原理。
- [迁移记录](../../../.ai/typewriter-migration-validation.md)和提交 `ba36f94` 记录从页面提取语义、几何和姿态。[源包审计](../../../.ai/typewriter-asset-audit.md)提供摘要。后续 `2a53a6e` 补齐 UV、切线与 WindGear 铭牌，`4c1ac3b` 增加漆面研究包。参见 [v2 工作记录](../../../.ai/typewriter-v2-validation.md)。
- 本次沿用用户选定的有限改形范围，AI 辅助编写、迭代截面参数和几何检查脚本，实际运行 GLB、Blender 与浏览器补充证据。几何修改由共享 TypeScript 算法执行。Blender 承担装配检查、导入法线修复和工程归档。未把原始几何或脚本运行写成手工逐面建模。

## 约束和方法

运行包含 572 个语义部件。主壳罩 `part-097`（KM-098）有 13 个表面，键盘边框 `part-098`（KM-099）有 3 个表面。取壳罩的前 4 个表面与边框的 3 个表面共同变形，保护中央铭牌、紧固件和键帽开口。数值均为缩放 0.16 之前的局部模型单位。

| 区域   | 操作                                                                             | 复核                                                                   |
| ------ | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 主壳罩 | 横向平滑抬肩 0.056，外缘展宽系数 0.094，前角收进系数 0.12。相邻饰条使用相同函数  | 两个螺钉垫区、侧面高光和中线铭牌                                       |
| 键框   | 用现有圆角的径向距离控制外展，前缘弓形增量系数从 0.056 至 0.152                  | 空格键下方的开口、侧面及圆角过渡                                       |
| 内翻边 | 原下缘与字杆和传动组相交。依照罩面高度向上折回内缘，键框隐蔽后沿前移并抬升 0.285 | 静态相交对和按键行程均检查。此前较小的抬升方案在行程中仍有相交，未采用 |

[外壳函数](../../../src/lib/workbench/typewriterShell.ts)在适配器绑定时一次性克隆这 7 个几何。用局部差分矩阵的逆转置传递法线，切线重新正交化并保留手性。3 包的采样最小雅可比行列式均约 0.05067。该值是顶点局部检查，不能证明区域处处无自交。只有摘要匹配的已知包才处理。卸载时先撤销实例化再还原源几何、释放克隆。未增加渲染循环、材质或在线模型副本。

## 实际证据

| 输入包      | 位移顶点数（含接缝） | 本机派生 GLB 的 SHA-256                                            |
| ----------- | -------------------: | ------------------------------------------------------------------ |
| v1          |               41,097 | `e5d4964846e286d25db98985f3d7eeba06049e8d9fd8121f2c494cf57d52ae24` |
| v2          |               54,041 | `6267e6d86fac829bcdfb42706b69e044fdf62eee17b95a70d397e90869210ee8` |
| paint-study |               54,041 | `f7540bf047fa4cdb81d022b069a8d8d89f3d66a16d08e6dce8f6c1cebe918d8d` |

三份绑定文件的 SHA-256 均为 `047cddb65994640a25f4fad191131423b1ceafce6b4ab474aa906ac1d4576154`。位置、法线、切线以外的二进制数据逐段对比，纹理、索引、UV 和内部机构不变。独立 GLB 是供建模检查的结果，不能再次套用运行时改形。

Blender 5.2.2 LTS 导入 v2 前后各保留 572 个语义部件、2,257 个网格表面、1,257,132 个实例展开三角形和 66 个材质。为绕开导入器对空扩展的异常，仅在临时视图剔除 15 个空的 `KHR_materials_dispersion`。对导入异常的面角读取对应 GLB 法线，核对坐标后恢复。检查的 16 个表面中，修复后异常长度法线和退化面均为 0。检验覆盖长度、材质对应与 UV 层数，无法保证微小面在所有视角的高光。

- 用世界空间三角形 BVH 比较两件外壳与其他部件以及外壳之间的相交。静态相交部件对由 335 对降至 18 对，新增 0 对。余下为色带小罩、两件壳体间、耳板、滑架支承及长条导轨等，保留搭接和局部穿插，不能声称完全无碰撞。
- 以较小部件各顶点到另一表面采样。主壳罩至 A 字杆约 0.4020，键框至该字杆约 0.2100，键框至两个带盘各约 0.1371。只表示模型中的采样距离。
- [联动测试](../../../src/lib/workbench/typewriterStrike.test.ts)用真实三角形和绑定姿态在 0 至 1 取 101 点，分别检查外壳与 51 个键组、101 个杠杆组单元及 44 根字杆，未发现相交。组内有静态件，计数不代表 196 件均在运动。另有分层至平铺 401 点及全件离散姿态检查。
- [资源与释放测试](../../../src/lib/workbench/typewriterShell.test.ts)覆盖三个包，验证原始几何、切线手性、UV、材质复用和失败回滚。Edge 的 WebGPU 展厅与 WebGL2 对照入口均检查整机、侧肩、键框、正面、俯视、分层。目录使用整机近景，展厅对照使用同一展开全景机位。

## 复现与归档

从仓库根目录执行，Blender 可使用本机安装的完整路径。

```bat
node scripts/graduation/export-typewriter.mjs
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/graduation/inspect_typewriter.py -- before
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/graduation/inspect_typewriter.py -- after
node node_modules/vitest/vitest.mjs run src/lib/workbench/typewriter
```

本机 `artifacts/graduation/models/typewriter/` 内有三份派生包、各自的 `formation.json`、前后两个 Blender 工程及对应的 `*-blender.json`。同机位原始对照位于 `artifacts/post-midterm/03-typewriter/` 的 `before-showcase`、`edition-showcase` 与 `edition-webgl`。运行资产仍来自原包及确定性改形函数。
