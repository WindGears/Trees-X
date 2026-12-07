# Stage 4 验收记录：论文 3.5 节实测、评估方案、展品封面刷新与演示交付（2026-12-07）

## 阶段目标与改动范围

在保持既有渲染管线、单 Canvas/renderer 宿主、`ProductPresentation` 协议版本及 Stage 0–3 成果不变的前提下，完成五阶段收尾交付：

1. **引线标签避障补齐**
   - `src/lib/workbench/calloutOverlay.ts`：在 HUD 避障选择器中补充 `.museum-mood-bar,.museum-paint-bar`，消除打字机 `100%` 平铺展开时右侧引线标签与氛围条的重叠（`hudCollisionCount` 从 `2` 降至 `0`）。
2. **论文第 3.5 节统一实测验收脚本**
   - `scripts/thesis-acceptance-check.mjs`：面向默认 `/` WebGPU `GalleryRoot`（无头 Edge `1440×1000`），串联三件正式展品（`typewriter-study`、`piano-cfx`、`reventon`）执行 5 项实测并输出 `artifacts/stage4/thesis-acceptance-report.json` 与 `artifacts/stage4/thesis-acceptance-summary.md`。
3. **形成性用户评估协议与原始记录模板**
   - `docs/user-evaluation-protocol.md`：对应六项核心体验与后台任务流的 6–8 人形成性用户评估方案，包含 SUS 10 题量表与 V1–V5 视觉/交互 5 点量表。
   - `docs/user-evaluation-template.csv`：`P01`–`P08` 空白原始记录模板（零预设或虚构数据）。
4. **WebGPU 展示封面重生成**
   - 经隔离 `5184 -> 8091`（`trees_x_restore_test`）运行 `scripts/create-showcase-covers.mjs` 更新 `public/covers/showcase/`：
     - 已跟踪提交：`typewriter-whole.webp`（`67886` B）、`typewriter-layers.webp`（`108132` B）、`typewriter.json`（`2410` B）、`piano-whole.webp`（`48522` B）、`piano.json`（`2899` B）。
     - 仅本地 gitignored（遵守原资产授权边界，不入库）：`reventon-whole.webp`（`102732` B）、`reventon.json`（`2859` B）。
   - `/` 首页深色封面维持 `/covers/museum/typewriter-whole.webp`（保持 `galleryCatalog.ts` 与 `galleryCatalog.test.ts` 深底对比度约定）；展品库中 `piano-cfx` 与 `reventon` 均展示本次刷新的 WebGPU 封面。

## 论文第 3.5 节统一实测成绩（`artifacts/stage4/thesis-acceptance-report.json`）

在隔离生产预览（`http://127.0.0.1:5184` → `8091` JAR，`trees_x_restore_test`）执行 `scripts/thesis-acceptance-check.mjs`：**`passed: true`**，`0` `pageErrors`、`0` `consoleErrors`、`0` `failedRequests`、`0` `httpErrors`：

1. **101 点双向可逆误差（`0.00 -> 1.00 -> 0.00`）**：
   - `typewriter-study`（`explore-layout`，`874` 节点）：`maxPosDelta = 0`，`maxQuatDelta = 6.661e-16`（`< 1e-6`）
   - `piano-cfx`（`sound-path`，`6401` 节点）：`maxPosDelta = 0`，`maxQuatDelta = 7.449e-8`（`< 1e-6`）
   - `reventon`（`open-doors` 与 `explore-parts`，`144` 节点）：两条通道均为 `maxPosDelta = 0`，`maxQuatDelta = 4.543e-9`（`< 1e-6`）
2. **50 次循环开合零漂移**：
   - `typewriter-study`：`maxPosDrift = 0`，`maxQuatDrift = 2.220e-16`
   - `piano-cfx`：`maxPosDrift = 0`，`maxQuatDrift = 3.423e-8`
   - `reventon`（`open-doors` 与 `explore-parts`）：两条通道均为 `maxPosDrift = 0`，`maxQuatDrift = 4.543e-9`
3. **0% / 25% / 50% / 75% / 100% 热点引线投影误差与 HUD 避障**：
   - `typewriter-study`（20 样本）：`maxAnchorErrorPx = 0`，`meanAnchorErrorPx = 0`，`labelOverlapCount = 0`，`hudCollisionCount = 0`
   - `piano-cfx`（20 样本）：`maxAnchorErrorPx = 0`，`meanAnchorErrorPx = 0`，`labelOverlapCount = 0`，`hudCollisionCount = 0`
   - `reventon`（21 样本）：`maxAnchorErrorPx = 0`，`meanAnchorErrorPx = 0`，`labelOverlapCount = 0`，`hudCollisionCount = 0`
4. **播控中指针拖拽接管与恢复**：
   - `typewriter-study`（`explore-layout`）：接管冻结 `0.108` → 等待 `400ms` 零漂移（`0.108`）→ 点击「继续」推进至 `0.1315`
   - `piano-cfx`（`sound-path`）：接管冻结 `0.1` → 零漂移（`0.1`）→ 点击「继续」推进至 `0.1296`
   - `reventon`（`explore-parts`）：接管冻结 `0.1125` → 零漂移（`0.1125`）→ 点击「继续」推进至 `0.1388`
5. **跨展品单渲染器复用与 WebGPU 实测记录**：
   - 路径：`/`（`0` `<canvas>`）→ `typewriter-study`（`18873 ms`、`155.67 FPS`）→ `piano-cfx`（`4651 ms`、`43.76 FPS`）→ `reventon`（`25877 ms`、`70.62 FPS`）→ 返回 `typewriter-study`（`18616 ms`、`144.34 FPS`）。
   - 四次就绪均保持 `canvasCount = 1`、`sameCanvas = true`、`sameRenderer = true`、`isWebGPUBackend = true`、`data-render-backend = "webgpu"`、`productRoots = [slug]`。

## 回归脚本、构建、后端测试与演示体检

- `scripts/museum-resilience-check.mjs`（`artifacts/stage4/resilience/report.json`）：`passed: true`，**7/7** 用例通过，`0` 错误。
- `scripts/system-foundation-check.mjs`（`artifacts/system-integration/browser/report.json`）：`passed: true`，`0` 错误，7/7 `/api/v1/explorations` 返回 `204`，`overview.totals` 核验通过。
- Edge `1440×1000` 首页与展品库截图：`artifacts/stage4/01-hero-typewriter-cover.png`、`artifacts/stage4/02-library-refreshed-covers.png`（`0` 控制台/页面错误，协调器目视核验通过）。
- 文档定稿后全量门禁复跑：
  - `npm.cmd run check`：退出码 `0`（`vue-tsc -b`、`eslint .`、`prettier --check .`、`check-architecture.mjs` 138 组件 `<= 300` 行、`model:check`、`vitest run` 179 文件 / 1166 单测、`test:demo-tools` 49/49、`test:realtime-probe` 23/23、`test:typewriter-v2-tools` 36/36、`test:typewriter-paint-tools` 14/14）
  - `npm.cmd run build`：退出码 `0`
  - `npm.cmd run server:test`（Maven + `TREES_MYSQL_TEST=true`）：退出码 `0`，**81/81** 测试全部通过
  - `npm.cmd run demo:prepare`：退出码 `0`（生成 `dist/`、`server/target/trees-x-server-0.1.0.jar` 与 `artifacts/demo/prepared.json`）
  - `npm.cmd run demo:doctor`：退出码 `0`，`"ok": true`

## 未验证边界与后续说明

- `docs/user-evaluation-protocol.md` 与 `docs/user-evaluation-template.csv` 为待执行的 6–8 人形成性用户评估规程与空白记录表，不包含任何预填或虚构样本成绩；真实参试者测试需在线下实机组织后补填。
- 无头 Edge 核验未覆盖物理扬声器声音输出与真实触摸屏手势拖拽手感，仍保留为现场人工核查项。
