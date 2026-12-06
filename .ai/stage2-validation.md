# Stage 2 验收记录：差异化展品舞台与核心特色交互（2026-12-06）

## 阶段目标与改动范围

本次在保留 Stage 1 单渲染器、单时钟、现有数据库表结构与 `ProductPresentation` v1/v2/v3 契约的基础上，完成三件正式展品的差异化舞台质感、打字机真实键盘/音效联动、Reventón 浮层色盘与一级导览升级：

1. **打字机展厅高对比石材台、三模式氛围切换与实时键盘试打/音效**
   - `src/lib/workbench/studio/mood.ts` 新增 `ShowcaseStudioMood`（`'bay' | 'light' | 'dark'`）与 `ShowcaseMoodUpdate`；`src/lib/workbench/rendering/studio.ts` 在 `showcase` 模式解锁 `loungeLook`（保持关闭 `spatial` 空间桌台实验）。
   - `src/lib/workbench/rendering/showcaseBay.ts` 为打字机默认 `bay` 展台将顶面材质设为温润米灰磨砂石材（`#e5e0d6`、`normalScale: 0.09`），强化黑金打字机与 572 个深色部件的明暗反差；`setShowcaseMood` 支持在 `bay`（展厅）、`light`（明亮）与 `dark`（暖夜琥珀，异步加载并在 `GalleryStudioMood.vue` 展示加载/错误重试状态）之间原位切换，并在 `dispose` 完整恢复。
   - `src/lib/workbench/typewriterAudio.ts`（`createTypewriterAudio`）零外部资源合成机械敲击声（带通滤波瞬态噪音 + 短脉冲低频及回车铃声，支持静音与幂等 `dispose`）；`src/lib/workbench/typewriterKeyboard.ts`（`createTypewriterKeyboardBridge`）映射 44 个索引字符键（`__strike_idx_0..43`）、7 个控制键（`__strike_node_part-*`）与 `Enter` 铃声，75ms 连击节流并避让可编辑输入框、交互按钮及 `.wb-stage` 缩放快捷键；`typewriterRig.ts`、`typewriterAdapter.ts`、`controller.ts`（`strikeKey` 重叠 GSAP 补间，减弱动态下跳过）与 `useWorkbenchScene.ts` 打通动作与状态。
   - `src/components/gallery/GalleryStudioMood.vue` 提供悬浮 `.museum-mood-bar`（展厅/明亮/暖夜分段切换、静音开关 `关闭/开启打字音效` 与 `键盘可试打` 提示）；`ExhibitionViewer.vue` 绑定 `:data-showcase-mood`，`src/assets/styles/museum-live.css` 在 `light` 模式下将 `.museum-identity` 文字切换为深灰墨色以保证可读性。
2. **三角钢琴音乐厅聚光灯、WebGPU 镜面环境与柔和地面倒影**
   - `src/lib/workbench/rendering/studioEnvironment.ts` 新增 `createGpuPianoEnvironment`，`environment.ts` 与 `loadAdapter.ts` 为 `piano-v1` 启用专用镜面 HDR 环境。
   - `src/lib/workbench/studioPreset.ts` 与 `showcaseBay.ts` 为钢琴配置深色音乐厅墙面（`#303238`）、半光泽深灰石板地面（`#36383f`）与可释放 `SpotLight`（`intensity: 3.4`）。
   - `src/lib/workbench/rendering/pianoFloorReflection.ts` 新增半分辨率仅含展品的 3×3 柔化地面倒影（`traceExclude: true`）；`showcaseBay.ts` 在 `progress > 0.85` 隐藏地面倒影，并在 `progress > 0.45`（俯视平铺区段）隐藏 `room.fadeMeshes` 以消除顶部灯箱/顶棚对 823 个平铺部件的遮挡。
3. **Reventón 刺眼灯板收敛与 5 色悬浮漆面色盘**
   - `src/lib/workbench/rendering/reventon.ts` 通过 `softenShowcasePanels` 在 `showcase` 模式下仅调暗可见 `rim`（峰值压至 `<= 0.06`）与 `fill`（上限 `0.18`）Cutaway 面板材质，消除车顶后方刺眼白块炫光，同时保持真实 `RectAreaLight` 与 Cycles R18 环境探针不变。
   - `src/lib/workbench/carPaintStudies.ts` 在 `carPaintChoices` 暴露全部 5 种车漆（亮银金属、亮橙、缎光金属灰、哑光灰、石墨灰）；`GalleryCarPaints.vue` 渲染底部悬浮 `.museum-paint-bar`（默认亮银金属），并在 `GalleryInspector.vue` 的「外观」面板隐藏冗余的旧版 `presentation.finishes` 列表。
4. **导览提升至一级工具栏**
   - `GalleryTools.vue` 新增顶层「导览」按钮；`ExhibitionViewer.vue` 打开导览面板时自动启动第 1 步；`GalleryInspector.vue` 提供专属导览视图（步数进度、上/下一步、退出导览、可点击步骤列表），当手动拖动视角中断导览时保留面板并显式显示 `.museum-guide-notice`（`已由手动观察接管，可重新开始或点击下方步骤继续。`）。

## 工程检查与构建

- `npm.cmd run check`：退出码 `0`
  - `vue-tsc -b`、`eslint .`、`prettier --check .`：全部通过，无错误
  - `node scripts/check-architecture.mjs`：138 个 Vue 组件均 `<= 300` 行（`WorkbenchStage.vue` 保持未改动 `300/300` 行）
  - `npm.cmd run model:check`：通过
  - `vitest run`：177 个测试文件、1157 项单元测试全部通过（含新增/更新的 `galleryStage2.test.ts`、`typewriterAudio.test.ts`、`typewriterKeyboard.test.ts`、`pianoFloorReflection.test.ts`、`showcaseBay.test.ts`、`controller.test.ts`、`studioPreset.test.ts`、`typewriter.test.ts`）
  - Node 工具单测：`test:demo-tools`（49/49）、`test:realtime-probe`（23/23）、`test:typewriter-v2-tools`（36/36）、`test:typewriter-paint-tools`（14/14）全部通过
- `npm.cmd run build`：退出码 `0`（`3.72s` 完成构建）

## 隔离生产预览与真实 WebGPU 实机验证

在隔离预览环境 `http://127.0.0.1:5184` → `8091`（`trees_x_restore_test`）下通过无头 Edge WebGPU（`1440×1000`、`isWebGPUBackend: true`、唯一 `<canvas>`、唯一渲染器、`0` 页面/控制台错误、`0` 失败或错误 HTTP 请求）完成复验：

- **Stage 2 专项浏览器核验（`artifacts/stage2/verify.mjs`）**：
  - 打字机（`typewriter-studyReadyMs: 18188`）：展品库 1 击直入三维，依次截图验证 `bay` 整机与 60% 分层、`明亮`（深灰墨色标题清晰可读）、`暖夜`（`studioEnvStatus.phase === 'ready'`）；真实键盘 `KeyQ`/`KeyW`/`KeyE`/`KeyA`/`Space`/`Enter` 触发 `keyStrike.revision` 递增（`0 -> 5`）；静音按钮状态切换；「部件」搜索框输入 `'qa'` 不触发击打并正确过滤（`8 -> 0`）；顶层「导览」直接开启第 1 步并切至第 2 步，手动拖动后显式保留导览面板并出现 `.museum-guide-notice`。
  - 钢琴（`piano-cfxReadyMs: 4450`）：聚光灯（`intensity: 3.4`）与地面微倒影（整机可见、`100%` 平铺隐藏）生效；100% 俯视平铺（`07-piano-knoll.png`）全部 823 个部件无顶部灯箱/顶棚遮挡。
  - Reventón（`reventonReadyMs: 25530`）：后墙 `rim` 面板收敛为柔和深灰柔光块（无刺眼白块炫光）；悬浮 `.museum-paint-bar` 5 个色块切换亮银金属/亮橙/石墨灰正常；「外观」面板仅显示 5 项车漆（`0` 旧版涂层项）。
  - 10 张核验截图：`artifacts/stage2/01-typewriter-bay-whole.png`、`02-typewriter-bay-layered.png`、`03-typewriter-light.png`、`04-typewriter-dark.png`、`05-typewriter-guide.png`、`06-piano-concert.png`、`07-piano-knoll.png`、`08-reventon-silver.png`、`09-reventon-orange.png`、`10-reventon-graphite.png`。
- **展厅恢复与生命周期回归（`scripts/museum-resilience-check.mjs`）**：`7/7` 用例通过，`0` 错误。
- **系统联调闭环（`scripts/system-foundation-check.mjs`）**：通过，`0` 错误（`7` 条匿名统计 `204`；概览 `views: 106, parts: 36, structures: 85`）。

## 未验证边界与后续阶段

- 无头浏览器环境未对物理扬声器真实音频输出进行声学测量（Web Audio 合成与静音状态切换通过单测与 DOM/状态机核验）。
- `< 1024px` / `< 768px` 移动端响应式、中文机械解说文案重写与管理端性能重构留待 Stage 3；论文第 3.5 节统一实测脚本与 6–8 人评估留待 Stage 4。
