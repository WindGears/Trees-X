# Stage 1 验收记录：P0 展厅修复与 3D 交互手感重构（2026-12-06）

## 阶段目标与改动范围

本次围绕默认入口 `/`（`GalleryRoot` + `ExhibitionViewer`）完成 Stage 1 全部修复与重构，不改变数据库表结构、HTTP API 契约或 `ProductPresentation` v1/v2/v3 格式，不新增第二渲染器或第二时钟：

1. **P0 界面、样式隔离与 Option A 无缝进场**
   - `ExhibitionViewer.vue` 在 `immersive` 模式下不再挂载 `wb-exhibition` 类；`museum-live.css` 补全 `--wb-bg`、`--wb-panel`、`--wb-field`、`--wb-line`、`--wb-focus`、`--wb-label`、`--wb-placeholder` 与暗金控件覆盖。
   - `.museum .wb-stage-status-copy` 宽度收束为 `min(560px, calc(100vw - 32px))`，`.museum .wb-load-steps` 在 `.museum` 内设为 `width: 100%`，消除加载步骤条水平溢出；`.museum .wb-transition-cover` 保持全幅 `object-fit: cover`。
   - `GalleryRoot.vue` 在点击「开始互动」或进入异步加载期间继续以全幅封面 `.museum-poster` 垫底，直至 `ExhibitionViewer` 挂载并触发 `@mounted`；「开始互动」悬停/聚焦及打开展品库时预热组件分包。
   - **Option A 展品库直入三维**：`GalleryLibrary` 点击卡片触发 `openFromLibrary(slug)` 直接导航进入三维展示（同展位仅关闭库浮层），顶部切换器保持封面态切预览、互动态切三维。
   - `GalleryFacts.vue` 改为 `pointer-events: none` 不阻挡左上角拖动画布；当 `independentParts === hotspotCount` 时合并去重为单个「`N` 个独立语义部件」，`independentParts === null` 时显示「`M` 个重点部件」，同时取消 `.slice(0, 6)` 截断以完整展示「外观切换」等能力标签。
   - `ExhibitionViewer.vue` 监听选中部件、打开检查面板或结构离开初始位并触发 `@compact`，驱动 `.museum-identity.is-compact` 平滑收起简介与事实并把标题缩至 `22px`（遵循 `prefers-reduced-motion`）。
2. **`GalleryControls.vue` 状态机与 `calloutOverlay.ts` 避让修复**
   - 以 `interruptedPlay` 精确区分「主动暂停 / 拖动视角暂停」与「手动拖动滑轨（hold/seek）」，消除手动拖动后误显「已暂停 · 可自由观察或继续」与幽灵「继续」按钮，同时修复 `play()` 在恢复前过早清空标志导致无法继续的问题。
   - 章节匹配采用 `0.002` 容差并在空闲态读取真实 `progress`，钢琴 8 章（`index / 7`）在 `14.3%` / `42.9%` 等 `0.1%` 步进刻度准确高亮，打字机 `37.4%` 不误高亮「整机」；空闲 `.museum-playback.is-idle` 折叠隐藏；`.museum-strike` 保持 `10px` 圆角并用间距和 `::before` 分隔线替代生硬直角。
   - Reventón 空闲状态改为基于 `open-doors` 与 `explore-parts` 的真实组合文案（「整车」「双门已打开」「部件已分离」「双门已开 · 部件已分离」或双百分比）；移除「观察座舱」禁用门控，点击时若车门未开则自动播放 `open-doors -> 1` 并切换至 `car-cabin` 视角。
   - `calloutOverlay.ts` 扩展至 `.museum` 容器并避让 `.museum-header`、`.museum-identity`、`.museum-control-panel`、`.museum-dock`、`.museum-action-status`、`.museum-tools`、`.museum-inspector`、`.museum-hint`，`commit()` 同步重测动态收缩/滑动面板，并去除纯标签瞬时交叉引起的闪烁淡出；同步修正 `ExhibitionViewer.vue` 中 `knoll`、`piano-strings`、`piano-dampers`、`car-structure` 的 `markerNames`。
3. **3D 交互手感、加速拾取、焦点隔离与展台自转**
   - 新增 `cameraMotion.ts`，为 `controller.ts` 接入 `OrbitControls` 阻尼（`dampingFactor = 0.08`）与最短方位角球面插值过渡（`0.7s`, `power3.out`），阻尼静止或降动态下不再无效唤醒 `dirty('camera')`，保留汽车空闲收敛；`useWorkbenchScene.ts` 使用 `requestFrame` 唤醒按需帧循环。
   - `stores/workbench.ts` 暴露 `autoRotate` 与 `setAutoRotate(value)`（`true` 时清除 `guideStep`，在 `manual` / `prepare` / `dispose` 重置为 `false`）；`GalleryTools.vue` 新增带 `prefers-reduced-motion` 监听的「展台自转」按钮，拖动或切换视角即停。
   - 新增 `hoverPick.ts`（`~70ms` 节流悬停拾取、`.wb-hover-tip` DOM 浮标及 `pointer` 光标），在 `typewriterAdapter`、`pianoAdapter`、`reventonAdapter` 中按 `Box3` / 局部 `Sphere` 过滤候选网格，避免移动指针时对全量高模三角面做 CPU 射线求交。
   - 新增 `highlightOverlay.ts`（独立拥有暖黄铜半透明叠加材质、借用源几何且绝不释放源几何、`userData.traceExclude = true`），深化打字机未选中环境压暗至 `(0.38, 0.39, 0.42)`，升级钢琴选中自发光并挂载叠加高亮，提升 Reventón 部件选中高亮并增加 `Reventon__Studio_Validation` 根节点保护防止整车泛黄。

## 工程检查与构建

- `npm.cmd run check`：退出码 `0`
  - `vue-tsc -b`、`eslint .`、`prettier --check .`：全部通过，无错误
  - `node scripts/check-architecture.mjs`：136 个 Vue 组件均 `<= 300` 行（`WorkbenchStage.vue` 300/300 行）
  - `npm.cmd run model:check`：通过
  - `vitest run`：172 个测试文件、1138 项单元测试全部通过（含新增/更新的 `cameraMotion.test.ts`、`hoverPick.test.ts`、`highlightOverlay.test.ts`、`calloutOverlay.test.ts`、`galleryControls.test.ts`、`GalleryFacts.test.ts` 等）
  - Node 工具单测：`test:demo-tools`（49/49）、`test:realtime-probe`（23/23）、`test:typewriter-v2-tools`（36/36）、`test:typewriter-paint-tools`（14/14）全部通过
- `npm.cmd run build`：退出码 `0`（`3.69s` 完成构建）

## 隔离生产预览与真实 WebGPU 实机验证

在隔离预览环境 `http://127.0.0.1:5184` → `8091`（`trees_x_restore_test`）下通过无头 Edge WebGPU（`1440×1000`、`isWebGPUBackend: true`、唯一 `<canvas>`、唯一渲染器、`0` 页面/控制台错误）完成三类实机检查：

- **Stage 1 专项浏览器核验（`artifacts/stage1/verify.mjs`）**：
  - Option A：首页封面全幅 `object-fit: cover` 且去重显示 `572 个独立语义部件`；展品库 1 击卡片直接进入三维，`.wb-load-steps` 宽 `516px` 完全位于 `560px` 加载卡片内（`scrollWidth === clientWidth === 516`）。
  - 打字机：`37.4%` 滑轨显示 `自由观察`、`.museum-identity.is-compact` 收起、5 个可见引线标签与所有 `.museum-*` HUD 零重叠；鼠标悬停正常显示 `pointer` 光标与浮标；聚焦 `字杆 · 01` 激活 `8` 个可见高亮叠加网格；开启「展台自转」后拖动画布立即退出自转并进入 `拖动视角已暂停`。
  - 钢琴：`42.9%` 准确高亮第 4 章「击弦机构」且无误暂停；聚焦「击弦机构」激活 `6` 个叠加高亮网格。
  - Reventón：初始空闲状态为 `整车`；门关状态点击「观察座舱」自动播放开门至 `>= 0.999` 并切入 `car-cabin`；双滑轨 `65%`/`43%` 显示 `双门 65% · 分离 43%`；聚焦 `door_1` 高亮 `15` 个材质而聚焦 `body`（`Reventon__Studio_Validation`）为 `0` 个整车泛黄材质；阻尼与渲染在空闲窗口后稳定停帧（`frames 643 -> 643`，`delta: 0`）。
- **展厅恢复与生命周期回归（`scripts/museum-resilience-check.mjs`）**：`7/7` 用例通过，`0` 错误（涵盖顶栏切展延迟加载、展品库直入三维、快速切展废弃旧配置、配置失败重试、弹层暂停与继续恢复、减弱动态直接到终点、回封面彻底释放及浏览历史往返）。
- **系统联调闭环（`scripts/system-foundation-check.mjs`）**：通过，`0` 错误（真实匿名统计写入与后台概览 `views: 86, parts: 36, structures: 61` 及 6 项体检核验）。

## 未完成阶段与边界

- Stage 1 验收不代表 Stage 2（差异化展品舞台与打字机键盘/音效、钢琴聚光灯与微倒影、Reventón 灯板收敛与车漆浮层色盘）、Stage 3（中文机械解说文案重写与管理端编辑器/响应式重构）与 Stage 4（论文第 3.5 节统一实测与用户评估）已完成；三件商品最终画质仍由后续舞台阶段与用户实机判断。
