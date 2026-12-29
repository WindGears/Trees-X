# Trees X 新版项目入口

## 当前节点（桌面机构重建）

[三角钢琴的单音与延音传动](../docs/graduation/grand-action.md)沿用 823 个编号，按 A0 至 C8 的 88 个音位重新装配。更改琴键、联动器或弦列时必须同步核对该音的各个邻件，运行 `verify-piano.mjs`、`piano-review.mjs` 和 `check-piano-parts.mjs`。原始照片轮廓只用于比较。既有配置缺少新取景时，仍走原版剖切与平铺。

[前击式打字机](../docs/graduation/front-strike.md)和[汽车装配校核](../docs/graduation/car-assembly.md)记录当前运动、补建件、来源及验证边界。打字机保留 572 个入口，含两盘共 342 个参考件。维护运动时对三个包分别运行 `verify-action.mjs` 与 `verify-support.mjs`，再以 `check-keys.mjs` 复测实际键盘。汽车当前保留 40 个入口、16 个分层总成，共 77 个子层。检查分组或改形时，运行两份 GLB 的 `verify-car.mjs`，并检查对应的单独查看范围。工程文件和带模型的图像只在本地生成。

## 桌面中期演示（2026-12-13）

先看[启动和演示路线](desktop-midterm-20261212.md)。Reventón 使用 40 热点、8 步导览的配置，兼容旧版 25、30 热点。40 个部件按 6 组查询，16 个总成可再选层。用实际 GLB 检查可选层、分离姿态与逆向复原。拖动镜头、缩放、选择部件和切换车漆均保持动作播放。已有库的管理员配置优先，禁止通过重置数据库覆盖。默认 WebGPU 继续使用 4K 资产与原探针预算。后续调整刚性拆分时需要同时复查追踪缓冲大小、全行程取景与热点避让。

## 五阶段收束（2026-12-07 Stage 4 验收通过）

产品定位为「三维商品展示与交互系统」。`App.vue` 仅按 `appSurface` 组装入口；
`/` 及普通商品参数进入 `GalleryRoot`，`/admin` 进入统一 `AdminRoot`。
`gallery=next` 是兼容别名，进入后移除；显式 legacy、研究管线及工作台入口保留。
默认目录由 Spring Boot + MySQL 的公开正式商品数据驱动，旧 `ExhibitionRoot` 不再作为首页。

本节点已实现阶段里程碑与 0.1% 连续进度，汽车双门与分离可并行播放。
镜头操作不中断结构播放，暂停与继续读取实际通道状态。后台登录先显示真实展品／探索概览，编辑页显示已保存版本的六项
资产体检，前台读取有证据的部件与能力概览。匿名统计只有 view／part／structure
累计次数，结构操作 600ms 防抖，不统计独立访客。新增 V7 只创建探索计数表，
商品展示配置版本不变；公开写入校验同源、上架状态与有效引用并设进程级限流。

加载 UI 按配置、资源、解析、场景准备四阶段更新，不伪造完成百分比。入口、界面和
业务扩展复用现有舞台，不新增 Canvas／renderer／时钟，也不改变默认渲染管线。
系统骨架已验收并同步 `main / d9b591d`。帮助内新增「答辩前准备 → 准备汽车演示」，
显式将已核验 runtime-v2 资源保存到浏览器 CacheStorage；实际加载器读取并重新校验，
损坏或不可用时回落网络。保留 4K 与现有画质，不创建第二场景，也不提前准备 GPU。
真实浏览器已核对 150 个预备文件、进入汽车时这些文件无重复 HTTP 请求，详见
[资源准备验收](demo-preparation-validation.md)。资源准备已同步 `main / 0998322`；准备耗时不能冒充加载提速比例。

首帧现在以同一 WebGPU 队列已提交前缀完成作为交互开放条件；等待期间停钟并保留资源租约，
迟到结果不能覆盖新选择，WebGL 保留原同步路径。真实三件连续切展、结构进度与后台复验通过；
这修正就绪语义，不把 GPU 队列完成当作浏览器呈现，也不宣称加载提速。

2026-12-07 已完成 **Stage 3** 交付与验收（[Stage 3 验收记录](stage3-validation.md)）：三件正式展品（打字机 572、钢琴 823、Reventón 10）全部重写为中文机械解说并将「展示说明」集中至帮助弹窗（迁移脚本保留已有数据库封面）；管理端编辑器切换为 `v-if` 按需挂载、延迟 JSON 序列化与 160ms 防抖脏检测、`AdminHotspots` 支持搜索/分组/引线筛选与 20 条分页、预览面板新增 `0.1%` 连续进度滑轨、`AdminOverview` 支持行点击直达编辑/部件分组标签/导出与经 Reka `<AlertDialog>` 确认后清空统计、`AdminCategories` 移除原生 `window.confirm`；后端细化 400 校验提示、将 `AssetFiles` 缓存升至 24 项并将公开 `/facts` 与完整磁盘体检解耦且缓存；`museum.css`/`museum-live.css`/`admin-museum.css` 补齐 `<= 1024px` 平板与 `<= 768px` 移动端响应式布局（含 WebGL 浅背景深灰墨色标题）。

2026-12-07 已完成 **Stage 4** 收尾交付与最终验收（[Stage 4 验收记录](stage4-validation.md)）：在 `calloutOverlay.ts` 补齐 `.museum-mood-bar,.museum-paint-bar` HUD 避障；新增 `scripts/thesis-acceptance-check.mjs` 在默认 `/` WebGPU `GalleryRoot` 上完成三件正式展品的论文第 3.5 节五项实测（101 点双向可逆、50 次开合零漂移、0/25/50/75/100% 零像素投影误差与 `hudCollisionCount = 0`、播控拖拽接管与恢复、单 Canvas/WebGPU 切展复用，全通过且 `0` 错误）；新增 `docs/user-evaluation-protocol.md` 与空白 `docs/user-evaluation-template.csv` 支撑 6–8 人形成性评估；重生成 `public/covers/showcase/` WebGPU 展示封面（`reventon-whole.webp` 与 `reventon.json` 保持本地 gitignored），并完成 `demo:prepare` / `demo:doctor`（`ok: true`）及 `museum-resilience-check`（`7/7`）、`system-foundation-check`、`npm run check`、`npm run build`、`npm run server:test`（81/81）全量复验，五阶段收束路线（Stage 0–4）全部收口。

2026-12-07 后续完成 **机械拆解专项升级（Plan A）** 并通过全量验收：

- **打字机 572 部件分层与平铺重构**：`src/lib/workbench/typewriterDisassemblyLayout.ts` 与 `typewriterRig.ts`（含 `typewriterInspection.ts` 取景偏移校准与 `loungeSpatialTable.ts` `loungeMotionBounds` 更新至 `max[1] = 1.8556600788891604`）以确定性同心分层替代原有离散散射——Phase 1（`0 -> 0.6`）外壳、统一 27 部件滑架（导杆保持静息姿态）、44 字杆扇形展开、色带与上抬键盘均互不穿模；Phase 2（`0.6 -> 1.0`）按无碰撞高度走廊平铺至石材台面内（含双排字杆扇弧）。572 部件全量 `MeshBVH` 核验 `0..1` 零新增碰撞、`1.00` 处总碰撞 `0 / 163,306`、401 采样零交叉、静息误差 `< 1e-11`，保留 44+7 击发间隙与 DDGI `1,440` 探针固定预算（`[16, 9, 10]`）。
- **Reventón 整车多层运行时拆解**：`src/lib/workbench/reventonDisassembly.ts` 与 `reventonAdapter.ts` 基于零拷贝索引/空间拆分为 `17` 个 `ReventonPart__*` 与 `7` 个 `Motion__*` 运动总成（外覆盖件剥离、四轮五层轴向分解、升起后盖下的 V12 三层引擎舱、座舱座椅与中控），精确守恒 `1,500,363` 三角面与 `2,998` `sourceObjects`，并通过 `highlightOverlay` 隔离选中高亮而不污染共享材质；`reventon-workbench-v1.json` 扩至 `25` 热点（`9` 枚主标注）、`8` 步导览及 `car-engine` / `car-wheel` 视角，`AssetHealthService.java` 补充 `reventon-v1` 源网格支撑校验。
- **验收证据**：`npm run check`（Vitest `180/180` 文件、`1,173/1,173` 用例 + Node 工具链全过）、`npm run build`、`npm run server:test`（`81/81`）、`demo:prepare` / `demo:doctor`（`ok: true`）、双库同步（`trees_x` / `trees_x_restore_test` 保留封面）、`scripts/thesis-acceptance-check.mjs`（`passed: true`, `0` 错误）及 13 张 Edge WebGPU `1440×1000` 实机截图全部通过。

2026-12-07 后续完成 **打字机首帧冻结/闪退修复、深色大理石桌台恢复与 WebGPU 性能优化** 并通过全量验收：

- **深色大理石桌台纹理恢复与氛围零重编译切换**：`src/lib/workbench/rendering/showcaseBay.ts` 将打字机 `bayPedestalMaterial` 恢复为深炭色大理石参数与完整冷白棚石材贴图（`#b3b3b5`、`map`/`normalMap`/`roughnessMap`、`normalScale: 0.16`、`roughness: 0.45`）；`展厅`/`明亮`/`暖夜` 切换改为原地复用场景内已有 `RectAreaLight` 参数而非移除/重建光源，避免全场景 WebGPU 着色器重编译卡顿（`暖夜`/`展厅` 切换停顿降至 `0ms`）。
- **消除 `InstancedMesh` 管线爆炸与同步首帧后卡死**：`src/lib/workbench/typewriterInstances.ts` 仅对 `items.length > 1` 的 32 个批次创建 `InstancedMesh`，其余 266 个单实例网格保留为普通 `Mesh`（WebGPU 管线由 `1,737` 条降至 `135` 条）；`src/composables/useWorkbenchScene.ts` 默认让 `typewriter-study` showcase 走原生 WebGPU PBR（保留 `?showcaseSignals=1` 与 `?renderPipeline=realtime` 入口），`src/lib/workbench/rendering/realtime/coordinator.ts` 为全部信号管线启用 `frameSchedule` 空闲休眠结算并将延迟信号改为 `withPreparationLease` + `signals.prepare()` 异步准备（不再在 `draw()` 内同步触发全图编译，打字机加载耗时由 `16.8–22.1s` 降至 `7.8–8.8s`，就绪后卡顿峰值 `139ms`，彻底消除原 `6.0–21.4s` 浏览器卡死与 `?renderPipeline=realtime` 卡死）。
- **辅助渲染与高分屏预算收敛**：`src/lib/workbench/rendering/studioReflection.ts` 平面反射降至 `0.5` 分辨率 / `0` MSAA / 3×3 二项过滤；`src/lib/workbench/rendering/studioShadow.ts` 接触阴影降至 `512×512` / 13-tap 高斯；`src/lib/workbench/rendering/productReflectionCapture.ts` 跳过 `child === product` 冗余遍历；`src/components/workbench/WorkbenchStage.vue` 将 WebGPU DPR 上限收紧至 `1.5`。`npm run check`、`npm run build`、`demo:prepare` / `demo:doctor` 与 `scripts/thesis-acceptance-check.mjs`（`passed: true`, `0` 错误；1440×1000 实测拖拽帧率 打字机 `171.07 FPS`、钢琴 `43.40 FPS`、Reventón `55.63 FPS`）全部通过。

完整活动目标、顺序与未完成项见[系统收束计划](system-completion-plan.md)。
当前节点的 check／build、API、生命周期与后台浏览器证据由验收流程单独确认；
下方历史记录不自动证明本节点通过。先完成当前节点验收，再推进后续阶段。

## 历史阶段入口

以下内容保留对应日期的入口及验收边界；现行系统状态以上方和活动计划为准。

## 可扩展机械探索馆候选（2026-11-28）

`?gallery=next` 使用满幅展位、可搜索展品库、固定章节操作和按需检查面板；
`?galleryPrototype=1` 是明确标注的静帧交互原型。候选已跑通打字机真实流程、
钢琴八章、汽车独立开门与分离、前进后退和同宿主切展。默认入口暂不切换。
后台统一布局位于 `/admin?gallery=next`，表单校验与数值缓冲已分开，避免挂载字段时重复解析整份配置。
最终故障/生命周期与首次增强编译卡顿仍待处理。见[阶段记录](museum-validation.md)。

## 一体式暗色展厅

首页在同一页展示三个展品、封面和互动入口。互动后直接切展，部件详情与章节操作可以同时使用。管理端将预览与保存置顶。当前实机结果见[展厅验收](exhibition-integrated-validation.md)。

## WebGPU 答辩候选

`renderPipeline=showcase` 以汽车 R18、WindGear v2 和三角钢琴组织同一个 WebGPU 工作台。默认晋级按三件画质、操作和实际呈现验收判断。通过 `TREES_DEMO_SHOWCASE=1` 选择本地打包检查。运行方式、实测和五分钟流程见[答辩版验收](showcase-validation.md)。

## 汽车画质阶段收尾（2026-11-09）

交付以已认可的 r18 冷白摄影棚、wrap-wide 亮银和窄倒角白边修正为准。
局部世界空间反射保留 GPU 夹具与可复现代码，整车材质接入及清漆对照移出本阶段。
复查入口和验收边界见[阶段记录](reventon-world-reflection-validation.md)。

## 冷白棚冻结，进入局部反射对照（2026-11-05）

用户确认冻结r18 wrap-wide、偏黑亮银及已采用的白边校准。开始独立世界空间
反射阶段，不再调整摄影棚定调。本批新增同BVH最近命中/语义槽位接口，真实GPU
32项查询对照通过；尚未接入反射着色，默认画面保持。见[阶段记录](reventon-world-reflection-validation.md)。
后续已补可选UV/法线/材质槽位与借用纹理采样，47项真实GPU检查和995单测通过；
整车纹理组织、命中光照及最终反射合成仍未接入，不把夹具结果当作画质提升。
11月6日同射线SSR miss→BVH纹理命中接点通过后台GPU夹具，原SSR命中及miss回退
保持；实验局部修正轴向法线GGX切线退化。整车接入现已移出本阶段。

## 亮银白边局部材质候选（2026-11-04）

保留用户认可的wrap-wide，显式carBevelStudy=finish仅校准亮银窄面响应，
20状态对照及真实设备丢失恢复通过；大面反射保留，部分非漆面高光仍存在。
用户已认可右侧效果，r18 wrap-wide亮银默认采用，显式baseline可对照；详见[代价与验证](reventon-silver-seams-validation.md)。
11月5日保留该外观，派生几何改为仅拆选区边界；真实属性摘要一致，资源分配减少
10.52MiB，默认入口切商品与设备恢复通过。实际呈现帧率仍待验证。

## wrap白边过滤未晋级（2026-11-04）

用户接受wrap-wide整体反射，当前只处理白边。两档局部几何粗糙度过滤完成32图
对照，仍有白线且强档损伤大块反射，均已撤回。保留原wrap及银色，不以实验
工程PASS代替修复；见[本轮结论](reventon-wrap-filter-validation.md)。

## wrap接缝采样验证（2026-11-04）

实际亮点命中多为不足一像素的细倒角，抽查77个漆面命中没有反向法线证据。
centroid及逐样本插值真实GPU对照收益不足，已撤回生产，不新增着色开销。
原wrap及汽车资产保持，详见[实验与限制](reventon-wrap-edge-validation.md)。

## wrap亮银细边法线定位（2026-11-03）

后台隔离显示面法线能减弱部分接缝高光，但产生三角形块感；面积加权法线
未明显解决。两者均不进入生产，保留wrap及原车漆，不用整车重算法线冒充修复。
证据、恢复与下一步局部检查范围见[本轮记录](reventon-wrap-normal-validation.md)。

## wrap方向确认与侧面覆盖补足（2026-11-02）

用户已选择wrap继续完善，保持原偏黑亮银。独立wrap-wide/r18只延长同一fill，
不增加实时反射预算；不将方向认可当作整体验收。
实机与性能证据见[本轮记录](reventon-wrap-wide-validation.md)。

## 亮银加宽补光候选（2026-11-02）

`carStudioFinish=wrap` 为 r17：加宽并后移现有fill，保持相对r16的面积×辐射，
不加灯或实时追踪。默认斜前视角侧板反射更清楚，正侧下门板略暗；981项测试、
构建、16张对照和后台短测完成。默认未晋级，见[r17记录](reventon-wrap-room-validation.md)。

## 亮银同尺寸环境候选（2026-11-02）

`carStudioFinish=bounce` 为独立 r16，同尺寸环境、原亮银、四灯和既有绘制路径。
侧视反射带改善，默认斜前视角仍偏黑，整体画质未晋级。工程与短测证据见
[r16 验收记录](reventon-bounce-room-validation.md)，不得将它称为车身固定高光烘焙。

## 汽车亮橙方向与亮银外观（2026-11-01）

用户选择亮橙精修，并增加亮银金属。冷白棚候选外观面板提供本地材质方案，
复用同一场景/动作，普通入口及管理配置不变。实现与待验收状态见
[漆面样片记录](reventon-paint-studies.md)。

## 汽车漆面独立样片（2026-10-30）

在冷白棚 r14 下保留旧 graphite，对照 metallic 缎光灰、matte 哑光灰及 orange
亮橙。所有候选均为艺术参数，不宣称原厂配方或实测珠光。真实20159绑定、
失败恢复、试色复原沿用单owner；默认入口保持，整体摄影棚未晋级。
资料依据、参数及实际验收状态见[漆面样片记录](reventon-paint-studies.md)。

## 地面反射率单变量候选（2026-10-30）

`carStudioFinish=stone` 为 r15，只提地板反射率并独立重烘焙；同机位八组
实机对照显示地面更易辨认，但侧板问题没有显著改善。保持显式对照，
默认不切换，整体视觉仍未通过。见[结果与边界](reventon-stone-room-validation.md)。

## 侧板反射信号与材质隔离（2026-10-30）

r14 后台隔离未发现关闭 SSR/GI/AO 可解决侧板质感；局部 LTC 试验无明显收益，
已撤回生产分支。实际漆面没有底色贴图；浅化底色和改变粗糙度也未通过视觉
晋级。几何方向估算提示侧面主要反射地面，下一步验证对应地面受光，不能
将估算当作可见像素或亮度。见[诊断与限制](reventon-paint-signal-validation.md)。

## 后墙横条灯候选（2026-10-30）

`carStudioFinish=rim`选择r14，按实际反射方向将rim移至后墙并调整长宽比，
保持发光面积/亮度及其余三灯。独立重烘焙环境；一轮集中修正清除默认灯板
与商品说明重叠，八取景确认车顶高光改善。954项单测和构建通过；整体暗部/
空间及本人验收仍未通过，不切默认、不进世界空间反射。见[本批记录](reventon-rim-room-validation.md)。

## 摄影棚构图隔离（2026-10-29）

r13同灯光四机位及动作静帧对照确认：低近机位可突出汽车，但不能解决车顶/
侧面高光不足，且分离状态会挤入标题与画框。默认镜头保留，下一步继续核查
灯板反射覆盖，不以裁切隐藏房间问题。见[构图证据](reventon-composition-validation.md)。

## 主软箱反射构图候选（2026-10-29）

`carStudioFinish=balanced`为r13，仅移动主顶灯并重新制作匹配Cycles环境，
玻璃反射参数和汽车保持。951项单元测试及生产构建通过，八视角对照确认默认
全景/开门/分离的玻璃泛白改善，车顶更暗的取舍和整体空间仍待用户确认，
默认未切换。见[灯位修正记录](reventon-balanced-room-validation.md)。

## 玻璃泛白有效输入隔离（2026-10-29）

后台五状态诊断确认车窗镜面贡献是泛白的主要来源；纠正旧诊断只改
envMapIntensity、没有实际关闭场景环境输入的问题。真实三角形反射方向
提示优先检查主软箱覆盖，不能将计数当像素覆盖率。保留完整玻璃与默认
参数，不以关闭反光当修复。见[隔离记录](reventon-glass-signal-diagnosis.md)。

## 紧凑摄影棚对照，视觉未晋级（2026-10-29）

`carStudioFinish=compact`为独立r12房间与匹配Cycles资源；缩小房间、降低顶灯、
侧墙竖灯，保持原汽车材质/曝光/动作。八组同相机对照及后台短测通过，但
前挡风玻璃泛白仍未解决，整体视觉未通过，默认仍旧版。不进入车身世界空间
反射节点。见[对照与失败点](reventon-compact-room-validation.md)。

## 摄影棚照明联动与透射缓存修复（2026-10-28）

候选新增25%—200%统一照明调试，联动真实面光、可见灯板和离线环境辐射，
独立灯板外观倍率折叠保留。修复开门后扩大窗口造成原生/定制玻璃透射缓存
尺寸与GPU分配不一致。后台调光、动作及五尺寸回归通过；整体空间、座舱和
移动取景仍未完成，默认不切换。见[本批证据](reventon-lighting-control-validation.md)。

## 座舱局部高光候选（2026-10-27）

`carCabinLight=local` 在已核验冷白棚汽车中仅给四处皮革恢复局部面积光镜面，
同时移除对应探针灯板及SSR重复贡献。实际环境源和六取景检查通过，仪表台高光
与压印可读性改善；源材质参数不变，整体摄影棚仍未通过，不切默认。
见[局部高光记录](reventon-cabin-light-validation.md)。

## 座舱诊断与未通过候选撤回（2026-10-27）

皮革倍率补偿工程通过但视觉收益不足，未提交候选已撤下。后台九状态隔离
检查确认绑定，分别比较底色、AO、间接光及侧灯；未发现可据此全局修改
颜色空间的证据。保留可重跑诊断工具和真实未通过状态，不把座舱记作已修复。
见[诊断记录](reventon-cabin-audit.md)。

## 轮胎与轮毂候选（2026-10-27）

`carStudioTrim=satin` 在已核验冷白棚汽车中校准四只轮胎及四组轮毂漆面，
按运动组与原始ID双重限制，避免修改复用同材质名的门板。六取景对照和
后台短测通过；座舱底色过暗已定位但未修正，整体画质仍未收束。
见[本批记录](reventon-trim-validation.md)。

## 摄影棚边缘抗锯齿候选（2026-10-27）

已核验汽车 studio 的 `carAntialias=msaa` 增加 beauty 4× MSAA，surface
保持单采样，预热与真实目标一致。七取景及后台短测通过，改善几何点状边缘；
默认未切换，暗部与整体画质仍待收束。见[本批记录](reventon-showroom-antialias-validation.md)。

## 冷白棚 r11 与石墨漆候选（2026-10-26）

`carStudioFinish=refined` 使用窄顶灯、竖向侧灯及匹配重烘焙的独立房间资源；
`carStudioPaint=graphite` 仅校准核验车漆并维护正确复原范围。默认保持 r10。
工程与画面证据见[候选记录](reventon-refined-showroom-validation.md)，摄影棚整体视觉仍未通过。

## 汽车车漆绑定纠正（2026-10-26）

实际分色确认旧配置15023是黑色塑料，车漆是20159。适配器仅对已核验包、精确旧列表及完整原材质来源进行本地修正；试色/studio校准共用真实车漆绑定，不改数据库、自定义配置或模型。见[绑定验收](reventon-paint-binding-validation.md)。摄影棚画质仍未收束。

## 汽车动态地板倒影（2026-10-26）

`carFloorReflection=planar` 在既有烘焙冷白棚中增加汽车独立平面反射；房间仍离线，汽车开门/分离与相机实时变化。唯一renderer、全尺寸RGBA16F、源资源借用。实际GPU读回及面板非对称投影检查见[本批验收](reventon-floor-reflection-validation.md)。默认入口不切换，摄影棚整体画质仍待收束。

## Cycles离线摄影棚候选（2026-10-25）

`carFloor=cycles` 在冷白棚入口加载由当前28个真实建筑网格离线计算的Cycles HDR，保留原光栅捕获和 `carFloor=baked` 对照。256样本、12次反弹、OIDN、RGBA16F源图，浏览器继续实时Three交互，不运行路径追踪、不烘死汽车倒影。普通入口不切换。实际检查与限制见[Cycles反射源](reventon-cycles-room-validation.md)。

## 地板静态反射候选（2026-10-24）

用户同意将固定房间反射离线保存，避免把汽车倒影烘死。第一步 `carFloor=baked` 仅作用于既有冷白棚汽车候选：读取r10无损静态HDR，跳过现场12次六面捕获和地板SSR；车身SSR、动态接触阴影及漫反射GI保留。普通入口不改。此批是现有光栅探针持久化，不是Blender/Cycles lightmap，也不代表概念图已还原。资源成本与验收见[静态反射记录](reventon-baked-floor-validation.md)。

## 当前唯一视觉目标（2026-10-23）

用户明确要求先让汽车摄影棚像真实空间：墙地承托、房间尺度、灯具安装、材质及受光方向形成一致关系。先验收摄影棚，不进入车身世界空间光追第二节点，也不扩展其他商品。2026-10-24 revision 10 按最新反馈改为光滑深灰墙面和克制的灯板 Bloom；工程通过不替代用户肉眼验收。测试继续后台、不抢焦点。

## 当前汽车冷白摄影棚节点（2026-10-22）

用户已确认先完成概念A冷白实体摄影棚，再单独接入局部光追。显式 `carShowroom=cold-studio` 只作用于已核验汽车WebGPU studio：真实建筑、同房间1024²六面镜面捕获、分离的低频间接输入、盒投影及主相机建筑避让。车漆/4K资源/操作/API/数据库保持。测试全部后台无头，不抢焦点，只启动与三段30秒，禁用重载长测。普通入口不替换；本节点不宣称车身世界空间光追已完成。当前证据和剩余项见[冷白棚验收](reventon-cold-showroom-validation.md)。

## 汽车主软箱自阴影候选（2026-10-22）

第二节点采用显式 `carQuality=studio&carKeyShadow=1`，仅已核验汽车的 WebGPU 摄影棚启用。Worker 在首个完整实时帧后准备独立 BLAS，运动仅更新 TLAS；每像素两条面积光可见性射线、最多八帧独立历史，仅调制主软箱直接光。环境、DDGI、条灯、透明／透射与地面接触阴影保持。失败清理增强并显示真实基础状态，普通入口未切换；测试全部无头后台，不改变用户焦点。实现、实机证据与限制见[自阴影记录](reventon-key-shadow-validation.md)。

## 当前汽车画质第一节点（2026-10-21）

用户确认写实摄影棚、30帧目标及画质优先。汽车 `carQuality=studio` 增加独立材质／冻结布光和双随机射线；`carStudioReflections=1` 只比较材质布光。精准资源及真实WebGPU门控，普通WebGL、自定义包和其他商品不替换。先交付该样片由用户肉眼判断，主软箱BVH自阴影留在下一节点，不能当作本批已实现。用户要求后续测试后台运行、不改变焦点；无头提交与GPU数据不当作显示帧率。证据与待验收项见[汽车摄影棚样片](reventon-studio-quality-validation.md)。

## 汽车启动与帧数实测（2026-10-21）

按用户最新范围只看启动与运行帧数，停止重载／长测，不将未完成部分当通过。runtime-v2＋WebGPU＋DDGI、1440×1000五组cold/hot的首可操作中位19.910／20.240秒，DDGI观测22.677／22.935秒；前台普通短测绕行130.4、开门96.1、分离96.5个完整场景提交帧／秒。这是提交吞吐，尚非显示器呈现FPS或稳定30帧认证。未激活测试tab时约1FPS的异常也保留，不能用较高读数抹去。证据、复现和边界见 [启动与帧率短测](reventon-startup-fps-validation.md)。生产管线本批未修改。

## 汽车保画质效率节点一（2026-10-21）

落实真实PSO预热、65→33次双线性高斯采样复用，以及DDGI旧owner在新lease之前物理释放。汽车WebGPU启用私有阴影准备和采样复用，打字机共享真实MRT准备／透射安全修补；主Canvas／renderer／时钟、4K源贴图、灯光、2048²阴影和动作保持。`carPrewarm=off`／`carShadowKernel=legacy`为受控对照。GPU初验候选4次同宿主重载实际DDGI与动作通过，阴影三姿态原生目标最大仅1个alpha字节舍入差；不宣称整体30帧或所有缓存均已命中。实测、失败和剩余范围见 [效率节点一](reventon-efficiency-node1-validation.md)。

## 清后台后的汽车复测与缓存策略（2026-10-20）

已完成四种入口各5冷／5热的40次真实加载、汽车核心16项及管理预览2项检查；完整持续测试结果以 [清负载复测](reventon-clean-audit-2026-10-20.md) 为准。首次同宿主重载确认旧探针场释放被新preparation lease延后，导致DDGI单例冲突并回退；30次重载未通过，不能用基础画面仍可操作替代增强验收。

本次只增加审查工具和记录，未修生产管线。用户要求借鉴3A游戏的着色器缓存／PSO预热：Three已有同renderer缓存，下一修复须按真实MRT、阴影、玻璃与后效准备，而非重复调用一次主场景compileAsync。浏览器不提供原生PSO二进制导出；持续帧率问题另按重复绘制、阴影和调度处理。晚间测试已观察到约90W以上实际功耗，之前30W读数不代表RTX5060的固定上限。尚无可用实际呈现记录，稳定30帧保持待验收。

## 汽车全面审查（2026-10-20）

用户要求先找出汽车加载与帧率不达标的全部可确认问题。本轮完成源码、实际资产、CPU拾取、原生GPU分配/队列与机器负载交叉审查，生产代码未改。整包屏障、首帧GI串行依赖/未预热、重复opaque PBR、动作65tap双向阴影、点击全三角拾取、无变化materials失效及静止持续渲染均有具体证据；不可把后续待实现方案当作已修复。并行Lumin GPU负载由用户确认，显卡功耗条件变化单列，不替项目缺陷开脱。完整优先级、测量边界和建议顺序见 [汽车全面审查](reventon-comprehensive-audit-2026-10-20.md)。

## 当前执行：汽车4K运行包与降噪优化（2026-10-19）

用户已批准将汽车运行贴图最长边限制为4096，覆盖此前正式展品“绝不缩尺寸”的本轮限制；原始母版、WebGL入口和其他商品保持。独立runtime-v2采用UASTC q4、无RDO、完整mip，唯一8K AO缩至4K，其他图不放大或统一降2K。2026-10-20完整74张KTX及74张256²CPU GI辅助图已收束、校验并登记，包共473,608,445字节，manifest摘要`0bd2a01fb6f1edc1ddd8a2fa906b8b32981b907b0ab0f651d07a94d688b08ed1`。原图与派生包不混写；显式`reventonAsset=runtime-v2`替换仅精确原包引用，普通入口保持。真实GPU首帧已确认BC7线性/sRGB和完整13级mip；完整本批验收仍以专项记录为准。

汽车实时目标更新为实际输出1440×1000、画质优先的稳定30帧，呈现证据仍待取得。汽车候选增加15Hz世界光照事件调度和有限12次完整预算settling（不是物理收敛证明）、signed反射方差/命中距离历史及源像素分类；打字机保持原历史行为。源代码与小GPU契约通过不等于颗粒已经消失。完整阶段状态见 [4K运行候选验收](reventon-runtime-v2-validation.md)。

## 当前执行：汽车迁移与性能收束（2026-10-18）

用户最新批准先将精细汽车接入已有 WebGPU 实时组合管线，再制作原尺寸目视无差的压缩运行副本及优化加载／绘制。汽车保留摄影棚，不接入打字机暖夜桌台；打字机保持，钢琴继续原管线。此指令覆盖下方历史“本轮不扩展汽车”的范围限制，不改写历史成绩。

首节点是同资产的舞台／玻璃／商品 profile／探针范围迁移，默认 WebGL 不替换。帧率目标为实际输出 1440×1000 的动态 24FPS 以上，加载秒数先实测再定；资源母版与 API／数据库／展示配置版本不变。阶段事实与未验收项见 [汽车迁移及优化记录](reventon-webgpu-validation.md)。

## 黑漆与连笔铭牌样片（2026-10-16）

本轮只制作打字机黑漆与 WindGear 铭牌。`typewriterAsset=paint-study` 显式选择从已核验 v2 派生的资源包版本 3，ProductPresentation v1/v2/v3 不变。普通入口仍使用既有资源；不扩展金属、铸铁或其他商品。两张 GPT 母版原生 1254²，经独立 Blender 受控数值流程输出共享 2048²法线、ORM 和清漆粗糙度；不是图片灰度恢复高度或实测 PBR。铭牌是原创可编辑路径 SVG，保留 image 50／decal-62 的 UV、透明与存储翻转。

原 v2、572 部件、2257 表面映射和动作原件保持。资源、工程与本批实机记录见 [黑漆样片验收](typewriter-paint-validation.md)，整体画质及默认替换仍由用户实机判断，不沿用历史成绩。

## 当前执行：补齐打字机实时管线（2026-10-16）

用户要求回归修补并继续完善渲染管线，暂停扩展图像房间。显式实时入口继续 v2：商品独立捕获的透明覆盖率地台反射、同表面约束的 signed SSR 过滤，以及可选 `indirectLighting=ddgi` 动态间接光。SSGI 为保留对照与失败回退；DDGI 只替换支持表面的间接漫反射，不叠加第二套 SSGI 间接光。顶部状态报告真实模式和增强失败原因。

Three 0.185.1、Speedball 0.8.0 固定，唯一 Canvas／renderer／时钟；不修改数据库、API 或 ProductPresentation。钢琴、汽车和普通 WebGL 保持。FidelityFX 与独立 BVH 镜面／阴影未接入，不以技术名词或工程通过宣称整体画质与呈现预算通过。实机、生命周期和局限见 [本轮管线记录](realtime-ddgi-validation.md)。下方带日期的“DDGI 未接入／不扩展”保留历史，不再覆盖本次实现。

## 当前空间分层验证（2026-10-16）

用户最新要求移除突兀的分层家具贴图，保留实体厚桌台。仅实时 WebGPU 打字机的显式空间入口采用该桌台；`loungeSpatial=box` 为有限盒体投影，`loungeSpatial=depth` 为离线 DA² 径向距离代理，`loungeSpatial=box&loungeLayers=1` 现在只使用去家具房间底图，不加载或创建椅桌／台灯卡片。加 `loungeDof=1` 才执行商品保护的真实深度景深；默认关闭，先检查空间。普通实时暖夜、WebGL、hybrid、其他商品与管理业务不替换。

图片房间是 2.5D 候选，隐藏区域为生成推断，不等于完整房间重建。浏览器不运行 AI，不新增 renderer、时钟、数据库或配置版本。被撤下的两张家具素材、原实验记录、数值深度、摘要与许可记录保留，不删除历史资产或改写历史测试结论。结果与有效范围见 [空间验证记录](lounge-spatial-validation.md)，不继承旧批次通过成绩。

## 当前暖夜运行候选（2026-10-15）

用户要求将暖琥珀酒吧方向落实到真实舞台，并能原位切换明暗。仅显式 `?product=typewriter-study&renderPipeline=realtime` 的 WebGPU 打字机加入“明亮／暖夜”；`studioMood=light` 保留明亮初始入口。可见背景使用生成的原生 LDR 全景，固定 LOD 3.5 虚化并对接缝／极点作采样保护；不能称为真实 DOF、专业 HDR、无缝源图或从图片恢复照明。Studio Small 05 HDR 本身保持，三个软箱的色温表现与强度随暖夜过渡。

岩板使用生成底色及独立程序化数值粗糙度／微法线，原母版不改，不宣称扫描 PBR。首次暖夜异步加载四张同源图并核对摘要；失败可重试，基础舞台与商品操作继续。约 0.42 秒 GSAP 补间由旧舞台时钟推进，快速切换替换旧补间；减弱动态直接到目标。切换不重置相机、外观、结构、当前部件或动作，不增加 Canvas／renderer、配置版本、API 或数据库迁移。明亮恢复既有舞台，WebGL、hybrid、钢琴和汽车保持原通道。

当前仅记录实施事实，不把旧检查移作本批通过成绩。实机与画质结果由主代理更新于 [暖夜运行验收](amber-lounge-runtime-validation.md)；图片来源与原生尺寸见 [生成素材记录](amber-lounge-generation-validation.md)。

## 可见舞台暗色试用（2026-10-15，历史）

用户要求试一版更暗的环境。实时 WebGPU 打字机采用深灰绿天空盒、石墨地台与匹配雾色，`studioMood=light` 显式保留原亮色对照。曝光、HDR、软箱、材质与动作不改；浅色玻璃工具保留，暗场上的文字和引线改为浅色。只改变可见舞台，不改变环境捕获、WebGL、hybrid、钢琴、汽车、数据库或 API。当前工程与同输入对照证据见 [暗色试用记录](typewriter-dark-studio-validation.md)，不宣称这能消除反射噪声或完成最终画质验收。

## 当前执行：打字机 WebGPU 持续接入（2026-10-15）

用户要求继续 WebGPU，并将每个工程检查成功的改进落实到可用入口，整体画质由用户本人肉眼判断。工程检查保证操作与资源生命周期可靠，不代替画质或实际呈现预算。此指令覆盖旧记录中“整体视觉门槛未过就不接入下一项”的实施限制；没有改写旧批次的未通过结论。

显式 `?product=typewriter-study&renderPipeline=realtime` 现在默认选择已核验的打字机 v2 材质包；加 `&typewriterAsset=v1` 对照旧材质。只替换摘要匹配的原始打字机配置副本，普通 WebGL、其他商品、自定义包、数据库与 API 保持。反射八 tap 默认使用像素 IGN 与成功完整帧的 golden-angle 旋转，`&reflectionKernel=static` 保留旧固定核对照；采样数量、半径、Physical 参数与唯一 renderer／时钟不改。

旋转 phase 仅在历史成功 commit 后推进，失败或取消复用原 phase。这沿用 Three 的 MIT 核旋转思路，不宣称新算法、点噪已消失或 P95 达标。本批 check、生产构建与 API 启动、真实 WebGPU 两核六取景对照、v2 动作／复原／重复加载及管理取景检查通过；整体画质待用户评定，实际呈现预算仍待验证。证据集中于 [WebGPU 接入记录](typewriter-webgpu-rollin-validation.md)。DDGI／FidelityFX／BVH 本轮未接入，钢琴与汽车不扩展。以下按日期保存的阶段门槛与成绩属于历史批次，当前执行以本节为准。

## 打字机材质资源 v2 初始候选（2026-10-14，历史入口约定）

用户明确要求“我们直接进 v2”，并将机身 Kimi 铭牌改为 WindGear。这个指令覆盖此前“节点一通过后才制作 v2”的实施顺序；**节点一整体 SSR 画质仍未通过**，不会改写成已通过。当前制作独立 UV／材质资源包，默认入口仍为 v1＋增强 WebGL，钢琴与汽车保持原状，DDGI／FidelityFX／BVH 暂不扩展。

候选入口为 `?product=typewriter-study&typewriterAsset=v2`；加 `&renderPipeline=realtime` 检查同一资源的 WebGPU 实验效果。替换仅针对已核验的原始打字机包引用，不写数据库、不升级 ProductPresentation、不覆盖管理员自定义资源。制作与加载职责、来源、预算和待验收项见 [v2 资源记录](typewriter-v2-validation.md)。下方 10 月 14 日反射修正与 HDR 记录属于该用户调整之前的阶段状态，其中“不进入 v2”不再是当前执行限制。

2026-10-14 有符号反射修正候选：实时实验改为过滤 signed Δ，原生 Physical beauty 保持；每个空间／历史邻居均校验 support，历史只在完整帧成功后推进。暖历史全 miss 的原始、空间与历史 Δ 已经真实 GPU 验证为严格零，正常负修正保留。六个冻结取景、敲键及结构回归通过工程检查；金属近景点带仍存在，完整节点一未通过，默认 WebGL 保留，不晋级材质 v2／DDGI。新增证据见 [有符号修正验收](typewriter-signed-reflection-validation.md)，下方 HDR 修复记录属于此前版本。

2026-10-14 最新补充：打字机中间 RTT 已显式使用 HalfFloat，修复实际 GPU 的 RGBA8 截断 HDR 亮度与 10000 未命中哨兵。真实读回和六个冻结输入对照已确认格式修复；Cline 参与诊断编码，由 Codex 审查整合。漆面仍有残余点噪，完整节点一仍未通过；默认 WebGL 保留，不晋级 UV／材质 v2 或 DDGI。最新证据见 [HDR 修复记录](typewriter-hdr-rtt-validation.md)，下方成绩分别属于其标注日期的历史批次。

## 打字机实时组合渲染阶段记录（2026-10-13，历史）

用户最新目标是自由观察、敲键、分层与平铺时持续保留高质量材质和动态光照。当前已接入打字机 WebGPU 实时基线：随机 SSR、SSGI、Three 内置时域重投影与降噪、完整帧拥有的刚体／实例运动历史；通过 `?product=typewriter-study&renderPipeline=realtime` 检查。一个展示区域仍只有一个 TresCanvas／renderer，HTTP、Pinia 与 v1/v2/v3 配置不变。钢琴和汽车保持原管线，普通首页继续增强 WebGL。

用户再次明确：**整体渲染质量是唯一核心优先级**。当前执行 [实时画质路线](typewriter-realtime-quality-roadmap.md) 节点一，不以技术数量、像素差或低耗时替代画质。`sceneInputs` 将不透明表面的六 MRT 与完整透明 HDR beauty 的两 MRT 分开，两 pass 各自拥有深度；增加一次不透明绘制及约 16 字节／像素目标成本。源 GLB 的 51 种字符／铭牌贴片保留原材质身份、alphaTest=0，不再用运行克隆或 cutoff 修补 G-buffer。`correctionWeight` 按透明层 transmittance 衰减底层照明修正，最后统一 ACES／sRGB；原生清漆、多次散射和未支持材质支路保留。

实时打字机冻结 Studio Small 05 HDR：1,723,695 字节、SHA-256 `358d532ee8233f17499830eb512591c1e308ce16ed181e0efc938cb7f0f0e11f`、强度 0.35、曝光 1；保留三个摄影棚软箱与 ambient 0.16，两盏 Directional 补光强度归零。WebGL 保持原环境强度 0.9 与 Directional 0.75／0.35，不宣称跨入口灯光完全相同。真实 GPU 原始地台反射 probe 中峰值由约 16376 降至 9.414，指向方向补光造成的极亮点；这不证明 SSR 漆面颗粒或整体画质通过。

当前节点一 check（385 单测＋48 工具测试）、build、`demo:prepare` 与 `demo:start` 通过；校准后生产六取景的 2 项契约、核心 4 项、管理取景 2 项、故障恢复 4 项检查通过。六取景中地台极亮白块已消失，漆面 SSR 颗粒仍明显，分层与平铺未显示明确的整体画质收益，**节点一完整视觉门槛仍未通过**。故障批次含真实模型 503 重试、受控 renderer.onError 集成和实际 GPUDevice.destroy 恢复；受控回调不冒充原生 GPU 校验故障。核心批次未观察到真实 hidden，未用属性覆盖或合成事件补成绩；30 次重载与 20 分钟操作未重新执行。过滤半径仍为 5，实时舞台反射／接触阴影权重保持 0.5／0.68，旧 hybrid／WebGL 不变。`frameBudgetValidated=false`，实际呈现预算与本人走查待验收；默认继续 WebGL，不进入 DDGI／FFX／BVH 或候选 v2。证据见 [节点一验收](typewriter-quality-node1-validation.md)。研究题目为“面向可逆结构探索的状态感知混合渲染与调度策略”，已有算法分别归因。

2026-10-13 节点一修改前的历史基线：统一 resolve 的核心、六组对照契约、管理取景、故障恢复、尺寸兼容、30 次真实重载及 20 分钟操作通过；持续操作完成 52 循环、21 检查点，预热资源无增长。当时六组图仍有前罩／刻度噪点、文字颗粒、地台倒影不足，画质未通过。三轮 JS 提交间隔中位 15.1／15.4／15.3ms、P95 19.4／18.4／19.7ms，不是 GPU／屏幕呈现计时；真实隐藏未暴露 hidden、本人与呈现预算待验收。该批次 check 为 375 单测＋48 工具测试。旧成绩仅说明对应历史实现，不证明本次双 pass／HDR／补光改动的联合稳定性。原始证据保留于 [实时渲染验收](realtime-rendering-validation.md)。

下方 hybrid／128 样本／OIDN 段落记录此前静止精修阶段，不再是实时入口的产品目标；实时入口不等待路径追踪或 OIDN。

2026-10-12 当前交付收束为打字机：真实 WebGPU 工作台的 128 样本完整引导降噪、五取景画质对照、1024 原图续算、输入接管、资源稳定、失败重试及设备恢复已通过工程检查，待用户本人验收。默认仍是增强 WebGL，打字机混合入口通过 `?product=typewriter-study&renderPipeline=hybrid` 打开。按最新要求，钢琴／汽车新管线留待重新规划，不继续迁移或切换默认。最新状态见 [混合管线验收](hybrid-pipeline-validation.md)，体验顺序见 [打字机验收清单](typewriter-hybrid-handoff.md)。

2026-10-12 打字机混合接入前的阶段记录：材质、接触阴影及分层/平铺路径精修已完成实机检查。同输入的 WebGL2、真实 WebGPU 光栅与静止路径追踪完成五个取景共 15 图比较，并补采整机/金属各 1024 样本。当时正式交互保留增强 WebGL2，路径追踪仅作独立参考；后续工作台混合接入以上方最新状态为准。基础 WebGPU 未表现出独立画质跃升，该次未测试 SSGI/SSR。B0 仍是 10 月 11 日历史基准，不冒充完整控制变量比较。此轮只精修打字机，不宣称三件等质；部分源 enamel/steel 缺 UV，仍需后续资产制作。证据见 [精修验收](typewriter-quality-validation.md)、[渲染比较与管线选择](render-pipeline-comparison.md)。

2026-10-11 当前画质路线与基准已单独记录：[画质基准](visual-quality-baseline.md)。采用 WebGL2 PBR 与摄影棚照明增强，打字机为先行样片；冻结 `d5f46f2` 的 B0 图像、配置和摘要，未宣称跨渲染方案公平 A/B 或三件等质。

2026-10-11 打字机摄影棚已按用户反馈收束：实体圆角地台保留，墙窗与可见灯板替换为六面无缝银灰绿天空盒；三块软箱只存在于临时 PMREM 捕获环境，继续提供金属反射。默认整机镜头收近，展开与平铺镜头独立保留。实时柔化反射、姿态接触阴影、漆面/金属和 A 键有限击发沿用质量样片；钢琴/汽车舞台保持。完整系统未迁 WebGPU/路径追踪，仍不宣称概念图照片级等效。原样片见 [摄影棚样片验收](typewriter-studio-validation.md)，本次收束见 [天空盒与取景验收](typewriter-skybox-validation.md)。

2026-10-11 方案 C 访客 UI 已实现：浅银灰毛玻璃、左侧真实商品快速栏、右侧单活动面板、底部工具；面板快速切换立即更新内容，旧补间取消，相机仅横向投影重新构图，不改变观察姿态和商品大小。三件真实 GLB、标签避让、实际 WebGL 恢复与生产构建回归通过，管理端保持原布局。此 UI 阶段未制作实体展厅，后续打字机样片范围见上条；本人体验反馈仍待收集。证据见 [方案 C 验收](ui-c-validation.md)。

2026-10-10 最新调整：精细 Reventón 已通过 `reventon-v1` 迁入与打字机、钢琴共用的工作台。首页继续打字机，目录三件均为真实 GLB。汽车保留原几何、PBR/AO、EXR 反射和实时接触阴影，双门旋转与七组分离共用 v3 进度轨道，相机独立；具名按钮、暂停/回退、导览及细引线标签沿用共同操作。legacy 固定导演仅为历史入口。门板/座舱污渍底色与透明贴片已完成针对性修正，源资源保留；通用 ImageBitmap 解码方向对照原生 glTF 流程验证。来源、验证范围和待完成联合用户检查见 `reventon-workbench-validation.md`。

2026-10-08：按用户官方模板终稿重新立项。产品范围和阶段验收重新建立；现有代码、资源和测试为候选基础，旧阶段的通过状态不直接算作新版完成。

依据和来源摘要见 [实施基线](restart-baseline.md)。PRODUCT.md 定义产品，implementation-roadmap.md 定义阶段，workbench-contract.md 定义操作和业务契约，architecture.md 区分目标架构与当前实现。此前路线存于 history/2026-10-08-before-restart/，不作为当前待办。

## 核心交付

2026-10-09 用户调整为打字机首页，并加入自有钢琴。当前主线是统一工作台、打字机/钢琴/汽车 GLB、Spring Boot/MySQL 基础管理闭环；手表只是候选。程序化样板保留作测试。打字机按键联动/分层/平铺/复原、钢琴八段结构与平铺、汽车双门开合为必验；汽车分离按资产条件。至少一件重点打磨材质、光照与取景。打字机与钢琴本阶段验收后再迁精细汽车，不继续音箱制作。

单管理员维护分类、商品、展示配置和上下架。模型由开发者放入规范静态目录，访客重新加载读取更新后的配置。在线上传、独立草稿/发布快照、历史回滚与手势属于扩展，不作为核心交付前置；暂不配置 CI，执行本地检查。

## 当前阶段与事实

- 新版阶段 A：范围、流程、契约与候选复用清单已完成，未改变运行时行为。
- 阶段 B：共同流程、无WebGL内容回退和主要键盘路径已实现并通过真实API浏览器检查。详见 [本轮检查](restart-validation.md)。
- 新增阶段 B2：双案例可逆结构探索。使用音箱分层与汽车双门共用进度控制，v3兼容v1/v2；本阶段完成验证后进入D基础管理。证据与限制见 [可逆探索验收](progress-validation.md)。
- 当前工作台目录为三件正式 GLB，兼容 v1/v2/v3 配置与程序化回归夹具；公开读取 API 与单管理员维护 API 分开，管理员、分类、商品、展示配置四类业务数据持久化。
- 阶段D基础管理已实现：/admin 单管理员Session/BCrypt/CSRF，分类、商品及v1/v2/v3配置维护，未保存预览和上下架。真实MySQL与浏览器闭环见 [基础管理验收](admin-validation.md)。prototype/formal 是资产完成度，不能替代上下架。
- 阶段D2管理易用性，2026-10-09验收：常用配置表单、统一局部草稿、完整JSON显式应用、稳定ID/引用保护及实际相机取景回填。默认镜头同步perspective复位，预览与回填不落库；会话失效卸载场景并保留输入。API、v1/v2/v3与数据库不变，无新迁移。操作及证据见 [管理操作](admin-operations.md)、[本轮验收](admin-usability-validation.md)。
- 精细汽车已迁入统一工作台，旧固定演示仍保留；手势尚未迁入。阶段 E1 工程验收已完成：三件至少30次切换、20分钟持续操作、真实管理闭环、加载/交互记录、生产停启、禁止外网浏览器回归与独立备份恢复。本人走查仍待反馈，不能据此宣称完整阶段通过。证据见 demo-validation.md，运行方法见 demo-operations.md；后续6—8人形成性测试另列，不以自动化替代。
- 2026-10-09：自有 Kimi 打字机已直接导出正式 GLB，572 个部件进入唯一工作台，原始分层/平铺姿态与击发联动经过确定性对照；通过现有管理 API 保存配置，默认首页改为打字机，音箱下架而历史资源保留。新增受控注册 typewriter-v1 适配器与 v3 结构程序，不执行数据中的代码。手表仍是额外候选。证据见 [打字机迁移验收](typewriter-migration-validation.md)、[来源检查](kimi-reuse-audit.md)。

## 工程约束

2026-10-14：本地 Cline MCP 升至监督式子代理 v2。仅授权快照与暂存文件，Codex 审查摘要后显式合入并运行测试；不授予模型 shell、Git、数据库或实时主仓库写入能力。默认请求 max，上游未确认实际强度；使用与证据见 [Cline 协作](cline-delegation.md)。本轮不改变渲染阶段或画质晋级条件。

2026-10-09 用户新增同步要求：每个功能节点验收后提交并推送到 `WindGears/Trees-X`。这是持续授权，后续无需重复询问；同步规则见根目录 `AGENTS.md`。保留本地凭据、日志、备份和临时材料，公开运行资产核查来源，大模型使用 Git LFS；同步失败须如实报告。仍不新增 CI。

Vue 3 Composition API、TypeScript strict、npm 锁文件；Vue ≤300 行，App 仅组装。单 Canvas/renderer，UI/配置/场景分层，Three 实例不进入 Pinia。GSAP 管理复杂动画，遵循减弱动态。每种资源、控制器、动画和监听器都有唯一释放方。禁止运行数据库脚本，禁止静默假数据回退。

当前锁定 Boot 4.1.1、Java 17、JPA、Flyway、MySQL 8；保留独立 trees_x / trees_x_test 和 5181/8089。凭据用本地忽略文件/环境变量，追加迁移、不改历史迁移、不清库重开。

修改前说明位置、职责、性能和扩展。先验收当前阶段再扩展；运行 check/build 和相关测试，持久化用真实 MySQL。视觉/Three/动画改动读取对应规则。不得编造商品结构、许可或测试成绩。

## 冷白棚概念素材与几何修补（2026-10-23）

摄影棚候选采用用户概念图指导的image_gen底色与受控技术贴图、真实分块石砖、共享周界连续弧墙和表面安装软箱。资源位于 `public/studio/cold-studio/concept-v2`；原件及提示词位于 `assets-source/cold-studio/concept-v2`。顶棚盒投影边界误差已修补，普通入口与车漆保持；先完成摄影棚视觉确认，再进入局部光追第二节点。详见[本轮记录](reventon-studio-refinement.md)。
