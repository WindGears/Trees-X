# Stage 3 验收记录：中文机械文案、管理端性能重构与响应式适配（2026-12-07）

## 阶段目标与改动范围

本次在不改变既有三维工作台渲染管线、单 Canvas/renderer 宿主、`ProductPresentation` 协议版本及基础管理契约的前提下，完成文案中文化收口、后台性能与交互重构、公开 `/facts` 解耦缓存及平板/移动端响应式适配：

1. **中文机械解说重写、免责收口与封面保护**
   - `server/src/main/resources/presentations/typewriter-kimi-v1.json`（572 热点 + 5 导览）：全部改写为机械结构中文命名与联动说明，保留 `按键 · 24 · A`、`字杆 · 01` 与 8 个 `marker: true` 关键字串（`字杆`/`按键`/`色带`/`滚筒`/`机架`），清除 `Backspace`/`Narrow bridge` 等英文零件名及「联动演绎」等免责套话。
   - `server/src/main/resources/presentations/piano-kimi-v1.json`（823 热点 + 9 导览）：将原 815 条英文编码命名全部重译并按分区/编号规整，按键盘 → 击弦机 → 弦槌 → 琴弦 → 弦桥 → 音板 → 制音器/踏板声学链路重写说明。
   - `server/src/main/resources/presentations/reventon-workbench-v1.json`（10 热点 + 7 导览）：清除内联免责语句并润色中文结构说明。
   - `src/components/gallery/GalleryHelp.vue`（73 行 `<= 90`）新增「展示说明」区块集中承接模型比例、配色、动画与实车边界说明；`src/components/workbench/WorkbenchPanel.vue`（159 行 `<= 165`）精简提示文案；`scripts/apply-typewriter.mjs`、`scripts/apply-piano.mjs` 增加已有封面保护（`old?.item.cover` 优先于默认静态路径）；新增 `src/lib/workbench/presentationCopy.test.ts` 验证数量、绑定及零英文编码/免责词泄漏。
2. **管理端性能重构、连续预览滑轨与概览/分类确认闭环**
   - `src/lib/admin/productDraft.ts`：高级 JSON 采用延迟求值（非高级分区编辑不再逐键全量 `JSON.stringify`），脏状态检测改为 160ms 防抖比较并同步标记初始修改，新增 `focusHotspotId` 跳转定位。
   - `src/components/admin/AdminProductEditor.vue`（280 行 `<= 300`）：将编辑分区从 `v-show` 改为 `v-if` 按需挂载；`AdminHotspots.vue`（195 行 `<= 240`）支持关键词搜索、按分组筛选、仅显示带三维引线过滤及每页 20 条分页，同时支持编辑 `分组` 与 `在三维场景显示引线`，并基于 `p.hotspots` 真实索引执行移动/删除。
   - `src/components/workbench/WorkbenchExhibitActions.vue`（171 行 `<= 180`）：在管理端预览面板新增 `0.1%` 步进连续进度滑轨（`.wb-preview-slider` / `.wb-preview-percent`）。
   - `AdminOverview.vue`（174 行 `<= 210`）、`AdminProducts.vue`（209 行 `<= 220`）、`AdminRoot.vue`（171 行 `<= 180`）打通「展品探索热度」点击直达展品编辑器、`.ad-part-group` 分组标签、`导出统计`（`trees-x-overview.json`）及经 Reka `<AlertDialog>` 二次确认后清空统计；`AdminCategories.vue`（165 行 `<= 180`）将两处 `window.confirm` 全部替换为 `useAdminConfirmation()`。新增 `src/lib/admin/stage3Admin.test.ts`。
3. **后端校验明细、`/facts` 解耦缓存与统计接口扩展**
   - `AdminErrors.java` 与 `AdminProductService.java`：细化 `MethodArgumentNotValidException` / `HttpMessageNotReadableException` / `ConstraintViolation` 400 提示、配置体积 `1 MiB` 上限与配置解析异常 `503`。
   - `AssetFiles.java`（文档缓存上限 8 → 24）与 `AssetHealthService.java`：`facts(slug)` 与完整磁盘巡检 `inspect()` 解耦并引入 `24` 项 `slug:revision:configHash` 有界缓存，仅当存在 `motion.program` 时读取 GLB 节点（`health(slug)` 保持完整六项体检不变）。
   - `ExplorationDtos.java`、`ExplorationCounterStore.java`、`ExplorationService.java`、`ExplorationController.java`：`Part` 增加 `group` 字段，新增受管理员会话与 CSRF 保护的 `DELETE /api/v1/admin/overview/counts`（`204 No Content`）。
4. **平板（`<= 1024px`）与移动端（`<= 768px`）响应式样式**
   - `src/assets/styles/museum.css`、`src/assets/styles/museum-live.css`、`src/assets/styles/admin-museum.css`：适配 900px 平板双列/错层控制条（工具栏右下、氛围条左下、控制面板与车漆条逐层抬高，兼容状态条移至右上，WebGL 浅背景同步深灰墨色标题）与 390px 移动端单列展品库、`0.56dvh` 底部检查抽屉、紧凑顶栏及后台横向可滚导航/表格布局。

## 工程检查、构建与后端测试

- `npm.cmd run check`：退出码 `0`
  - `vue-tsc -b`、`eslint .`、`prettier --check .`（含 Stage 3 全部 34 个改/增文件均为 LF 行尾）：全部通过
  - `node scripts/check-architecture.mjs`：138 个 Vue 组件全部 `<= 300` 行（`WorkbenchStage.vue` 保持未改动 `300` 行）
  - `npm.cmd run model:check`：通过
  - `vitest run`：179 个测试文件、1166 项单元测试全部通过（含新增 `presentationCopy.test.ts` 与 `stage3Admin.test.ts`）
  - Node 工具单测：`test:demo-tools`（49/49）、`test:realtime-probe`（23/23）、`test:typewriter-v2-tools`（36/36）、`test:typewriter-paint-tools`（14/14）全部通过
- `npm.cmd run build`：退出码 `0`（`3.58s`）
- `.\server\mvnw.cmd -f server\pom.xml test`（`TREES_MYSQL_TEST=true`）：**81 run, 0 failures, 0 errors, 0 skipped**（含 `AdminManagementTest`、`MysqlPersistenceTest`、`AssetFilesTest`、`AssetHealthServiceTest`、`ExplorationServiceTest`、`ExplorationSecurityTest` 等全部后端契约与 MySQL 测试）；`server/target/trees-x-server-0.1.0.jar` 打包成功。

## 数据库同步与多视口实机浏览器验证

1. **MySQL 文案同步（封面字段无覆盖）**：
   - 本机开发库 `trees_x`（临时 Stage 3 JAR 端口 `8092`，结束后在 `finally` 关闭）：三件均已同步（`typewriter-study` 572 部件、`piano-cfx` 823 部件、`reventon` 10 热点），三件原有封面 `/covers/workbench/*-real.png` 均原样保留；备份目录：
     - `artifacts/typewriter-migration/backups/2026-12-06T16-29-11-185Z`
     - `artifacts/piano-migration/backups/2026-12-06T16-29-11-890Z`
     - `artifacts/reventon-migration/backups/2026-12-06T16-29-12-461Z`
   - 隔离恢复库 `trees_x_restore_test`（Stage 3 JAR 端口 `8091` + Vite 生产预览 `5184`，`finally` 中均已清理）：最新复验同步备份目录：
     - `artifacts/typewriter-migration/backups/2026-12-06T16-45-12-526Z`
     - `artifacts/piano-migration/backups/2026-12-06T16-45-13-258Z`
     - `artifacts/reventon-migration/backups/2026-12-06T16-45-13-796Z`
2. **多视口真实无头 Edge 验证（`artifacts/stage3/verify.mjs`，`http://127.0.0.1:5184` → `8091`）**：
   - `passed: true`、`0` `pageErrors`、`0` `consoleErrors`、`0` `failedRequests`、`0` 非预期 `httpErrors`（仅登录前预期 `/api/v1/admin/session` 401 探针）、`nativeDialogs: 0`。
   - **Desktop `1440×1000` 访客端**：`typewriter-study` WebGPU 就绪（`18024ms`、唯一 `<canvas>` 与唯一渲染器）；「部件」搜索确认 `按键 · 退格键（左）`、`外壳 · 窄桥色带护盖` 并聚焦 `按键 · 24 · A`；`?` 帮助框可见「展示说明」；`/facts` 全部返回 `200`（`typewriter-study`: `572` / `20ms`，`piano-cfx`: `823` / `556ms`，`reventon`: `null` / `18ms`）；`piano-cfx` 与 `reventon` 接口响应不含英文编码词及内联免责语。
   - **Desktop `1440×1000` 管理端**：`AdminOverview` 显示 `.ad-overview-metrics` 与 `.ad-part-group`（`键盘`），`导出统计` 触发 `trees-x-overview.json` 下载，点击「机械打字机」直达编辑页；`info` 分区下 `article.ad-entry` 数量为 `0`（`v-if`），切至「部件热点」首屏仅挂载 `20` 张卡片并验证 `分组`/`在三维场景显示引线`、`退格键` 搜索（`1` 条）及 `键盘` 分组筛选（`共 51 项（第 1 / 3 页）`）；「预览当前配置」`0.1%` 滑轨拉至 `37.5%` 同步更新 `.wb-preview-percent`；`AdminCategories` 与 `AdminOverview` 清空统计均弹出 Reka `<AlertDialog>`（`.ad-confirm-content`），`0` 次原生 `window.confirm`。
   - **Tablet `900×1000` & Mobile `390×844`**：全页面（封面、展品库、`< 1024px` WebGL 兼容 3D 舞台 `1280ms`、底部抽屉检查面板、管理端概览与编辑器）`scrollWidth === innerWidth`（`900 === 900`、`390 === 390`），无水平溢出或控件重叠。
   - 9 张实机核验截图：`artifacts/stage3/01-visitor-chinese-parts.png`、`02-visitor-help-note.png`、`03-admin-overview.png`、`04-admin-hotspots-paginated.png`、`05-admin-preview-slider.png`、`06-tablet-visitor.png`、`07-mobile-library.png`、`08-mobile-live-inspector.png`、`09-mobile-admin.png`。
3. **回归脚本**：
   - `scripts/museum-resilience-check.mjs`：`7/7` 用例通过，`0` 错误（`artifacts/stage3/resilience/report.json`）。
   - `scripts/system-foundation-check.mjs`：`passed: true`，`0` 错误（三件顺序演示与统计回写 `views: 9, structures: 9`，7/7 `204`）。

## 未验证边界与后续阶段

- 无头浏览器未实测真实手机触摸屏手势拖拽手感及物理扬声器声音输出（已通过 DOM 视口溢出校验与 Web Audio 单测覆盖状态逻辑）。
- Reventón 展示封面重绘与论文第 3.5 节统一实测验收脚本／6–8 人用户评估留待 Stage 4 收尾。
