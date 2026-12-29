# 新版目标架构与当前实现

## 三角钢琴装配与单音剖面（2026-12-29）

- `pianoAdapter.ts` 在原资源包、绑定及模板视角同时匹配时接入 `pianoMechanism`。原场景从展示树移出，源加载器仍负责释放原几何和材质。派生组件只借用其中部分材质。请保留 `piano-key-action` 取景标识，避免用新文案显示旧轮廓。
- `register.ts` 建立 758 个分音地址和 65 个共用地址。`sequence.ts` 把唯一的 `sound-path` 进度送入 `drive.ts` 和各组刚体，不累加旋转。装配和平铺共用几何与材质。过渡期间两者共存，拾取用可见表面和最短命中距离。
- `index.ts` 处理单件、同音和延音观察。单音剖面另取真实横档、轴架和导钉的局部截面，切换时释放截面几何，主材质由 `kit.ts` 释放。`GalleryPianoPart.vue` 通过原会话发送试按、踏板及减弱动态指令。检验边界见[钢琴复核](../docs/graduation/grand-action.md)。

## 打字机传动与装配（2026-12-28）

- `typewriterAdapter.ts` 对核验通过的三个包使用 `typewriterMechanism`，保留 572 个入口。部件表通过 `mechanics.mjs` 读取真实姿态。`flat-targets.mjs` 在平铺姿态通过正式实例拾取逻辑确定默认落点，保留管理端自定义落点。
- `tracks.ts`、`escapement.ts` 与 `platen.ts` 分别管理导轨、进位和送纸。滑架坐标可以后退，星轮前进齿数与色带步数单独记录。统一走键盘队列，不额外启动逐帧循环。带叉导座、压纸轮、功能键压簧的局部矩阵同时供实例化、拾取和离线检测读取。
- `profiles.ts`、`fasteners.ts` 仅用于托盘参考件。原始编号不能证明安装位置。先由实例管理器归还原网格，再由 `kit.ts` 还原节点并释放派生几何。网格交叉和支承间隙两项都需复测。

## 汽车部件与连续播放（2026-12-27）

- `reventonGeometryMap.ts` 记录经原始 VPB 对象边界核对的 GLB 三角面区间，`reventonPartition.ts` 校验批次面数并分配索引。不得将相同材质或相邻空间直接当作同一部件。切片共用原模型的顶点属性，释放前先归还原网格，再移除切片对属性的借用。车门连接件在绑定时转换到原门铰链坐标。
- `reventonAdapter.ts` 先校验源模型，再经 `neutralEdition.ts` 去标识。仅在两份已核对资源上调用 `src/lib/reventon/mechanicalEdition.ts`，重建轮端、减振器、门内板、灯壳、内衬与排气等装配面。先释放派生面及自建材质，再恢复去标识版本及源网格。原网格及纹理一直归加载器所有。
- `reventonDisassembly.ts` 按两个通道的绝对进度求姿态。车门先让开前翼子板，铰链销脱离导板，再移出总成。仪表台、中央通道和脚踏留在车内。转向柱与座椅从门洞退出。轮胎和轮辋成组运动，前轮回正，卡钳径向让位，具体路径见 `wheelRemoval.ts` 和 `seatRemoval.ts`。`reventonLayers.ts` 定义可见层、说明和动作区间。面板、拾取和分组播放共用。
- [汽车结构检查](../docs/graduation/car-assembly.md)按 40 个入口、77 个子层核对真实索引与姿态。验证脚本使用离线三角面树，不向渲染循环增加碰撞求解。
- `reventonInspection.ts` 用相机图层掩码隔离实际网格，切换时恢复各自原掩码，保持间接光代理拓扑稳定。`carPartFocus.ts` 按选中范围更新镜头中心和距离，保留手动转角与相对缩放。`reventonAdapter.ts` 持有唯一的部件补光灯，随展品释放。Pinia 只保存部件和选择层标识。
- `carShadow/geometry.ts` 按实际索引压紧主光投影顶点，保留各切片的原始局部变换。修改分组后同时测试主光缓冲、DDGI 追踪、动作包络、实际三角面相交、复原与释放。新增绑定时同步调整展示模板，执行 `npm run asset:reventon-presentation` 生成展示配置及 `asset-health/reventon-sources.json`。后端 `ReventonBindings` 用后者比对默认场景中的源网格和索引三角面数。
- 镜头输入、车漆及部件选择不控制动作时钟。拖进度条只接管对应通道。显式暂停和继续操作所有相应通道。页面隐藏、帮助和展品库等暂停场景仍保留检查点。

## 桌面汽车与交互恢复（2026-12-12）

- `reventonDisassembly.ts` 仅为不可变的刚体拆分网格登记追踪视图。可见几何保留共享属性与原索引。每个 DDGI `proxyScene` 通过 `traceGeometryViews.ts` 按需重排被索引引用的顶点，用原顶点编号保留法线和 UV 接缝，复用到源几何退出或场景释放。借用的几何仍由原所有者释放。
- `carOverview.ts` 在访客整车全景与结构全景之间沿球面弧取景，共用动作进度。控制器只在镜头仍处于上一次全景时跟随，尊重手动取景、部件聚焦、自转和后台预览。后台取景仍读取实际相机。暂停时控制器释放瞬时按键，持久动作保留进度。
- `productDraft.ts` 持有无效数字输入与字段位置。分区切换和部件筛选只卸载控件，删除对应配置、纠正输入或接受新草稿才清除错误。预览与保存共用校验。

## 系统骨架（2026-12-07 Stage 4 验收完成）

`App.vue` 仅组装异步根组件；`appSurface` 将默认首页和普通商品参数路由至
`GalleryRoot`，管理路径进入 `AdminRoot`，仅显式 legacy／研究／工作台条件走原通道。
`galleryRoute.galleryLocation` 移除 `gallery=next` 兼容别名，并沿用缺省 showcase 参数与
显式 webgl 规则。`ExhibitionRoot` 保留源码，已退出默认装配；这次入口转正没有改写
现有 Three 管线或新增 renderer。

`GalleryRoot` 拥有目录、封面／互动切换、URL 与浮层；`galleryCatalog` 依据公开接口
筛选正式商品，封面替换只作用于原默认图，管理员自定义封面优先。
`ExhibitionViewer` 继续借用唯一 `WorkbenchStage`。`GalleryControls` 由
`galleryInteraction` 的动作描述器组织里程碑及独立动作，`GalleryProgress` 仅显示
会话进度并发出 hold／seek；不新建动作时钟。汽车两个进度独立，钢琴章节与打字机
结构共用同一命令通道。相机接管只停止运镜补间。进度指令同步分发到目标通道，
同一节点的每个变换只归一个通道所有。滑轨只接管自身，统一暂停和继续读取
`motionPlayback` 发布的 `playing` 与 `paused`，不能从未完成进度猜测。后续商品通过已登记适配器／动作配置扩展。

`useExplorationTelemetry` 在真实可操作会话内匿名上报 view／part／structure；
结构命令按动作 ID 做 600ms 防抖，导览操作不计数。最多四个在途请求、8 秒超时，
切商品或卸载取消请求与定时器；记录失败不重试、不阻塞展品，也不逐帧同步 Pinia。
`ExplorationController/Service` 校验 JSON、同源浏览器来源、已上架商品及有效配置引用；
进程令牌桶默认 20 次／秒、突发 40 次，不保存调用方身份。V7 仅新增
`exploration_counts` 聚合表，不存访客、网络、会话或设备标识，不改变商品配置版本。
`GET /api/v1/admin/overview` 与 `DELETE /api/v1/admin/overview/counts`（`204`）受管理员会话保护，`popularParts` 附带热点 `group` 分组；其他管理写入继续使用原 CSRF。
Vite 开发／预览与本机 demo 代理保留原 Host，供同源判断使用。

`AdminRoot` 登录后默认展示 `AdminOverview`（支持导出统计、`useAdminConfirmation()` 清空确认与点击热度行直达对应展品编辑器），再进入列表及编辑。
`AdminProductEditor` 采用 `v-if` 按需挂载七个分区；`productDraft` 延迟格式化高级 JSON 并以 160ms 防抖同步脏检查；`AdminHotspots` 分 20 条／页展示并支持搜索、分组与引线筛选；`WorkbenchExhibitActions` 在预览中复用 `0.1%` 连续进度滑轨；`AdminCategories` 全量改用 Reka 确认框。
`AdminAssetHealth` 以 slug／已保存 revision 请求六项体检，草稿 dirty 只提示待保存；
`AssetHealthService` 复用展示校验器，并核验本机清单、资源、GLB 引用及动作摘要。
不可核验和未知状态保留，不将配置通过当成动作或画质预览通过。
`GET /api/v1/products/{slug}/facts` 与完整磁盘巡检 `inspect()` 解耦，基于 `AssetFiles`（上限 24）与 `slug:revision:configHash` 有界缓存（24 项）仅在存在 `motion.program` 时读取 GLB 节点，`GalleryFacts` 独立校验响应、取消过期请求；语义部件数只有动作表与 GLB 节点对应时才返回。`AdminErrors` 与 `AdminProductService` 返回具体字段校验与 1 MiB 上限提示。
概览、事实与体检组件使用 `LatestRequest` 取消过期结果；均为 DOM，不创建 Canvas。

`WorkbenchLoadSteps` 将 config、manifest/download、parse、首帧准备映射为四个实际
阶段，进度不表示字节比例，也不覆盖增强编译状态。

`GalleryPreparation` 仅在帮助内由用户主动启动，以真实 API 配置和已登记 runtime-v2
选择 `demoPreparation` 文件集。GPUAdapter 能力查询只决定原生 BC7／便携 KTX2 分支，
不创建 GPUDevice。最多三路任务共用 `downloadWork`；源压缩字节受既有 256MiB
驻留预算约束，每文件消费完立即释放，而非整包读完才释放。
`preparedAssets` 是独立 CacheStorage 字节所有者，key 关联同源路径和 SHA-256；
写入核对 sealed 字节、读取重新核对大小／摘要／来源。每 key 锁与清除 epoch 处理
不可中止的 Cache.put 和取消清理竞态；它只清除自己的缓存。manifest、streaming
及 legacy 加载通道均能读取可选缓存，缺失／损坏／权限失败回落正常网络。显式准备
只写模型包文件，不包含包外房间、管线记录，也不缓存场景、解码结果或编译器状态。
详见[资源准备验收](demo-preparation-validation.md)。

未晋级的 `shaderPreparation=staged` 分帧预编译实验已于 2026-12-06 退役并从工作区移除（历史记录见[准备与恢复记录](runtime-preparation-validation.md)）。
`resolvePassPreparationContext` 受检 Three r185 的 PassNode 缓存形状，预编译与实际
`updateBefore` 共用同一个 context 身份并按 pass version 重建；不创建仅供预热的 context。
场景加载失败后，活动门控与 requestFrame 均拒绝唤醒；只有显式重试重新进入 loading，
且仍以真实首帧开放交互。单测与浏览器证据见[准备与恢复记录](runtime-preparation-validation.md)。
`captureFirstFrameFence` 同步读取原生 backend.device.queue 的已提交前缀完成 Promise。
宿主首帧 pending 仅在局部生命周期中维护；等待期间停止重复绘制与输入，以现有准备租约
持有依赖。完成后核对选择代次、配置 revision、signal、controller 与 renderer 身份，
再发布 ready。新选择先逻辑失效旧 token，旧 finally 不得解锁新加载；WebGL 保留同步路径。
队列完成不是实际呈现时刻，coordinator.firstRasterMs 仍是原有 JS 提交范围。
`GalleryRoot` 拥有目录、封面／互动切换、URL 与浮层；封面垫底保留至 `ExhibitionViewer` 挂载完成，展品库点击直接进入三维互动，顶栏切展保持封面态换预览、互动态换三维；`GalleryHelp` 集中展示「展示说明」。`ExhibitionViewer` 继续借用唯一 `WorkbenchStage`，`immersive` 模式仅挂 `museum-live`、绑定 `:data-showcase-mood` 并挂载 `createTypewriterKeyboardBridge`（`typewriterKeyboard.ts` + 零外部资源 `typewriterAudio.ts`，44 索引键 + 7 控制键 + 回车铃声通过 `controller.strikeKey` 驱动 `typewriterRig`）、`GalleryStudioMood`（`展厅/明亮/暖夜` 三模式切换与静音按钮）及 `GalleryCarPaints`（5 色悬浮车漆盘）。`GalleryTools` 将「导览」升为一级工具，`GalleryInspector` 提供独立导览步骤与接管提示。`showcaseBay.ts` 分别提供打字机米灰石材展台与 `setShowcaseMood`（解锁 `studio.ts` 中 `loungeLook` 而不挂载空间桌台）、钢琴音乐厅聚光灯 + 半分辨率 `pianoFloorReflection.ts` + 俯视平铺 `fadeMeshes` 隐藏、`studioEnvironment.ts` `createGpuPianoEnvironment` 镜面环境，以及 `reventon.ts` 可见 `rim`/`fill` 面板柔化。`museum.css`/`museum-live.css`/`admin-museum.css` 在 `<= 1024px` 与 `<= 768px` 断点完成平板及移动端响应式排布，并在 Stage 3 通过 `1440×1000` / `900×1000` / `390×844` 实机核验（[Stage 3 验收记录](stage3-validation.md)）；`calloutOverlay.ts` 避障选择器已补充 `.museum-mood-bar,.museum-paint-bar`，Stage 4 已通过三展品论文第 3.5 节 WebGPU 统一实测（`scripts/thesis-acceptance-check.mjs`）、`museum-resilience-check`（`7/7`）、`system-foundation-check` 与演示打包体检，五阶段收束路线全部完成（[Stage 4 验收记录](stage4-validation.md)）。

**机械拆解专项升级（Plan A，2026-12-07）**：

- `typewriterDisassemblyLayout.ts` + `typewriterRig.ts` 在 `bindTypewriterRig` 初始化时归一化预计算 572 部件两阶段无碰撞姿态与走廊（`apply()` 零每帧分配），`typewriterInspection.ts` 校准 `splitOffset` 为 `[-0.85, 0.25, 0.85]`，`loungeSpatialTable.ts` 更新 `loungeMotionBounds`（`max[1] = 1.8556600788891604`），`createDdgiVolume()` 保持 `[16, 9, 10]` / `1,440` 探针预算与零 `MeshBVH` 新增碰撞。
- `reventonDisassembly.ts` + `reventonAdapter.ts` 在 `bindGlb` 前零拷贝拆分 VPB/空间子网格至 `17` 个 `ReventonPart__*` 与 `7` 个 `Motion__*` 节点，保存并统一在 loader `release()` 前释放派生 `BufferGeometry`，并用 `createHighlightOverlay()` 隔离 `ReventonPart__*` 高亮；`AssetHealthService.java` 通过 `REVENTON_RUNTIME_PART_SOURCES` 校验 `reventon-v1` 运行时拆分热点背后对应的静态 `fixed__*` GLB 网格，保持未注册节点严格报 `invalid`。

**WebGPU 稳定性、大理石桌台与性能收口（2026-12-07）**：

- `showcaseBay.ts` 为打字机展台恢复深炭色冷白棚石材全套贴图（`#b3b3b5`、`map`/`normalMap`/`roughnessMap`、`normalScale: 0.16`、`roughness: 0.45`）并改为原地改写 `RectAreaLight` 参数与显隐状态，杜绝心情切换时增删光源引起的 WebGPU 管线全量重编译。
- `typewriterInstances.ts` 按批次数量分流：仅 `items.length > 1` 的复用批次构造 `InstancedMesh`，266 个单表面部件保留原生 `Mesh` 以消除 r185 `NodeBuffer_<id>` 顶点着色器缓存失效（管线由 `1,737` 降至 `135`）。
- `useWorkbenchScene.ts` 与 `realtime/coordinator.ts` 让 `typewriter-study` 默认 showcase 复用原生 WebGPU PBR 路径（`?showcaseSignals=1` 按需开启信号后处理），延迟增强改由 `withPreparationLease` 持有并调用异步 `signals.prepare()` 编译，同时为所有 `signals` 配置启用 `frameSchedule` 空闲收敛，消除 `draw()` 同步编译冻结与空闲空转。
- `studioReflection.ts`（`resolutionScale: 0.5`、`samples: 0`、3×3 过滤）、`studioShadow.ts`（`512×512`、13-tap 模糊）、`productReflectionCapture.ts`（`!preserve` 提前剪枝子树遍历）与 `WorkbenchStage.vue`（WebGPU DPR 上限 `1.5`）统一收敛辅助通道与显存带宽开销。

## 历史阶段架构

以下按各自日期、参数与当时默认入口阅读；当前装配以上方为准。

## 可扩展展厅候选

`GalleryRoot` 维护封面/互动模式、URL、目录筛选和浮层，`galleryCatalog` 根据公开
接口的正式状态组织目录，新展品不依赖三件 ID 白名单。`galleryInteraction` 由已登记
动作程序产生章节和独立动作；`ExhibitionViewer` 继续借用单一 WorkbenchStage。
目录/帮助遮挡时传递 suspended 门控并暂停操作，不重建 renderer。关闭详情只收起
界面，回到本段显式请求镜头；回到封面卸载场景。`galleryRoute` 在创建宿主前补齐
缺省 showcase 参数，保持旧舞台 URL 读取与宿主一致，显式 webgl 不覆盖。
此为候选路径，不修改 API、数据库与展示配置版本。见[验证](museum-validation.md)。

管理端候选沿用 productDraft：`configIssues` 缓存完整配置校验，数值原始输入单独校验；
AdminNumber 仅在用户输入时登记缓冲，初次挂载不登记全部默认值。确认 owner 在 AdminRoot，
显式接受才允许丢弃；会话失效取消挂起确认。AdminDirectoryPreview 只读取草稿/图片。
相机采集回填后定位到对应按钮，保持手动保存。`galleryCover` 仅替换既有默认封面，
管理员提供的新封面优先；不将 Three 对象放入草稿或新增渲染循环。

## 机械结构展厅

`ExhibitionRoot` 持有首屏目录、封面、URL 展品选择及异步组件生命周期。进入互动时装载 `ExhibitionViewer`，三件展品之间由同一场景宿主按代次替换资源，回到封面则释放场景。展位的章节、部件详情及引线排序是界面状态。现有适配器负责机构动作，打字机字杆在已核验分层和平铺姿态使用各自的取景偏移。管理预览复用舞台、保存接口与取景草稿流程。

## WebGPU 答辩候选

`showcase` 按正式资源的适配器和摘要解析展品预设，访客和管理预览共用工作台宿主。汽车继承 R18，打字机与钢琴借用同一组冷白棚石材和房间几何。汽车与打字机在当前姿态的 PBR 首帧后准备增强图，钢琴保持原生光栅并按动作更新方向光阴影。异步准备、模型和派生舞台跟随商品代次释放。[验收与启动](showcase-validation.md)

## 汽车共享场景查询准备（2026-11-05）

carShadow/bvh在原owner内暴露nearestHit与sourceForHit，继续共享派生BLAS/TLAS，
不新建renderer或时钟。最近命中通过局部WGSL指针桥接读取固定上游结构；TLAS
槽位须经实际打包映射关联语义Mesh，不能按输入顺序取材质。源资源只借用；
当前仍为阴影owner，反射生命周期及命中着色未接入。可选surfaceData携带UV0/1、
法线、切线、材质槽位和倒角遮罩，只拆材质边界；默认阴影保持位置缓冲。
queryTexture借用纹理，不拥有/复制loader图片。详见[验证与后续](reventon-world-reflection-validation.md)。
carReflection/vendor为固定0.185.1可重建衍生源码，只增加同射线miss回调及局部
GGX切线退化修正；源码摘要/许可受检，不改node_modules或全局原型。reflectionRays
支持可选工厂注入，默认仍原生；实验工厂复用双射线调度、source分类和target释放。
2026-11-09 收尾后保留实验代码及复现入口，整车绑定与着色移出当前交付。

## 亮银细边候选（2026-11-04）

carShowroom/materialBinding为r18默认安装paintBevelStudy，显式baseline关闭；
其他棚版本仅在carBevelStudy=finish下启用，
只为已核验汽车的四个漆面拥有派生geometry和局部材质节点。派生索引按源顶点和
二值选区复用，仅拆分选区边界，不焊接或改写源属性。恢复先于loader释放，
实时换色走现有uniform和历史失效流程，无新增时钟或HTTP配置。
启发式选区及辅助DDGI材质限制见[验收记录](reventon-silver-seams-validation.md)。

## r18反射源候选（2026-11-02）

wrapWideColdStudioConfig继承r17，改变fill宽度及中心，完整配置同时用于
几何、灯光、导出与烘焙校验。r18独立资源沿用bakedProbe唯一owner及取消路径，
不新增查询或渲染时钟，API/数据库不变。详见[验证](reventon-wrap-wide-validation.md)。

## r17 布光覆盖候选（2026-11-02）

`wrapColdStudioConfig` 从r16派生，原fill加宽后移且降低单位面积辐射；构造、
导出、烘焙加载均引用同一配置，资源独立保存。不改变材质、SSR、DDGI预算、
所有权或时钟；真实资源/运行观测见[r17记录](reventon-wrap-room-validation.md)。

## 同尺寸环境候选 r16（2026-11-02）

`bounceColdStudioConfig` 只改变 r14 现有 fill，导出/离线制作/运行共用配置。
`bakedProbe` 按完整配置与实际文件摘要加载独立 r16，不与 r14 环境叠加。
复用原纹理/PMREM owner，不增加实时目标、查询和时钟；车漆参数不变。
同尺寸不是性能测量结果，实际收益和边界见[r16 记录](reventon-bounce-room-validation.md)。

## 汽车局部材质选择（2026-11-01）

场景成功挂载后发布carPaintChoices能力，store只保存能力和finishId意图；
`@car-paint/`不进入公开配置。controller调用适配器setPaintStudy并通知材料
历史失效，studioMaterials唯一保存/恢复源材质参数，runtime同步沿用原机制。
切换商品清能力，设备恢复重新确认；普通试色恢复装载基线，无额外纹理或时钟。
具体边界与验证见[漆面记录](reventon-paint-studies.md)。

## 车漆样片参数所有权（2026-10-30）

`carPaintStudies` 只存静态艺术参数，`carStudioQuality` 精确资源/展厅门控，
`carStudioMaterials` 唯一保存和恢复颜色、金属度、清漆及粗糙度。适配器仅在
成功挂载后提交复原色；失败与dispose恢复原值。无新贴图、图节点或绘制时钟，
不改变公开配置。实际限制见[样片记录](reventon-paint-studies.md)。

## 摄影棚照明与反射透射缓存（2026-10-28）

panelBrightness场景局部owner分别维护灯板与统一照明倍率，灯光/环境基于初始值
计算并恢复；useWorkbenchScene通过既有all事件唤醒DDGI及失效相关历史。
productReflectionCapture的同步renderer实例作用域隔离r185原生透射目标的Source
尺寸记录，finally恢复copy方法；原纹理仍由Three拥有，dispose监听及退出恢复
清理借用记录。定制车窗viewport也独立记录尺寸。无全局原型改动或第二时钟。
证据及失败过程见[本批记录](reventon-lighting-control-validation.md)。

## 座舱局部高光候选（2026-10-27）

`carShowroom/receiver` 按汽车 owner 标记、材质来源 ID、名称和透明性统一判定
四处皮革的局部 LTC 支路。`lights` 恢复它们原生面积光镜面；`materialBinding`
改用已有去灯板环境且保留室内盒投影；`realtime/materials` 仅清零其镜面捕获，
漫反射和 DDGI 通道不变。adapter 精确门控、失败/卸载清标记；不新增资源所有者
或渲染时钟。效果与近似边界见[验收记录](reventon-cabin-light-validation.md)。

## 汽车局部多采样（2026-10-27）

`sceneInputs` 单独配置 beauty samples；surface 继续 0，不共享多采样深度。
`prepare` 使用与 draw 相同的 sample count，`signalIdentity` 隔离候选图。
原信号 owner 负责目标清理，不新增 renderer 或时钟。实际目标状态及
局限见[抗锯齿记录](reventon-showroom-antialias-validation.md)。

## 摄影棚与车漆候选隔离（2026-10-26）

`resolveColdStudioConfig` 在内部选择 r10/r11，灯光工厂、建筑、离线导出与
烘焙加载共用同一配置；完整配置、HDR 摘要及灯方向都核对后再挂载。
石墨漆独立门控到已核验汽车，`studioMaterials` 唯一恢复原值；候选复原色
在 stage attach 成功后提交，失败时不污染 setFinish 基线。无数据库变更。
新图继续使用既有 renderer/时钟/贴图所有权。见[本批记录](reventon-refined-showroom-validation.md)。

## 汽车车漆语义兼容（2026-10-26）

reventonFinishBindings在已核验包、精确旧15023列表及四个20159原材质来源均成立时，返回独立绑定列表；不修改配置。bindReventon将列表交给通用适配器，并用于本地试色与studio校准。解析不分配Three资源；释放职责保持。自定义包/绑定与缺失来源不猜测。见[绑定证据](reventon-paint-binding-validation.md)。

## 汽车地面反射所有权（2026-10-26）

`carShowroom/carFloorReflection.ts` 拥有石板geometry副本、Node合成材质及Reflector目标，借用汽车和唯一renderer。stage准备后挂载，先于房间/模型清理。复用透明product-only捕获和r185非对称投影桥接，不进入DDGI代理，不增加时钟。近似和实机证据见[本批验收](reventon-floor-reflection-validation.md)。

## 离线Cycles反射源（2026-10-25）

`export-cold-studio-source.mjs` 从生产几何构造器导出28个建筑网格；独立后台Blender制作六面线性HDR。注册工具按四灯方向校验、转换行序和量化误差，再写入独立cycles-r10包及类型记录。现有bakedProbe owner增加显式cycles选择及HalfFloat数据支持，复用取消、摘要、配置一致性和PMREM释放。舞台/SSR源分类不增加绘制循环。原baked-r10保持Float32及原选择语义。材质和空间近似边界见[本批记录](reventon-cycles-room-validation.md)。

## 汽车地板静态反射（2026-10-24）

`carShowroom/bakedProbe.ts` 在 `carFloor=baked` 候选中校验固定配置、压缩/原始摘要、取消状态，读取离线保存的Float32 HDR。舞台继续唯一拥有纹理与PMREM；候选不分配捕获房间、立方体和转换目标。`floorReflection.ts` 精确识别候选地板，specular MRT写零以跳过SSR源射线与最终修正，仍写深度/beauty作为其他物体的命中对象，保留漫反射GI。车身及其他商品保持原支路。真实失败沿用基础画面并报告，不静默重拍或宣称烘焙成功。详见[验收记录](reventon-baked-floor-validation.md)。

## 光滑墙面与摄影棚柔光（2026-10-24）

冷白棚 revision 10 的墙体、弧面与面板统一使用无贴图的深灰缎面，保留真实板缝、倒角和原生面积光高光。资产 owner 仅加载地板三张贴图，历史墙图保留但不下载；可见、捕获、cutaway 与 trace 材质保持一致。

`carShowroom/bloom.ts` 借用实时合成输入，自有 HDR RTT 与原生 Bloom 目标，在线性光照修正之后、唯一 `renderOutput` 之前合成，保留原 alpha；只在真实 showroom environment binding 存在时分配。环境探针与 DDGI 不包含镜头辉光。重建及卸载释放自有资源，姿态历史重置不重建后效，不增加 Canvas 或时钟。

## 摄影棚空间尺度与灯架（2026-10-23）

revision 9缩紧roomBox并同步floor、灯板/灯光位置、局部捕获边界。`ceilingFrame.ts` 一次构建合并安装框架，中间BoxGeometry立即释放；最终geometry与借用共享rim材质由room唯一拥有。框架沿用建筑traceSupport及主相机cutaway，不额外建立渲染循环或独立资产。墙地连续性、边界投影及灯板无遮挡测试按当前配置求取坐标，不再硬编码旧18×22空间。

## 冷白棚建筑高光分流（2026-10-23）

`carShowroom/receiver.ts` 统一区分建筑边界与汽车/地板接收者。revision 8 的墙、弧面、顶棚和灯壳恢复原生面积光LTC镜面，环境hook同时改用既有灯板置黑的捕获，避免中央探针直接灯板像造成墙脚整圈发白。汽车与地板保留完整环境及原镜面策略；不增加pass、捕获或资源所有者。后台测试触发既有controls零位移滚轮接管后设置特殊视角，不能以固定900ms等待假设GSAP已停。证据与剩余视觉限制见[摄影棚修整](reventon-studio-refinement.md)。

## 汽车同场景冷白摄影棚（2026-10-22）

`rendering/carShowroom` 独立拥有配置、建筑、主相机cutaway、双信号捕获及盒投影节点。控制器attach仅新增可选实际camera参数；汽车精确候选将其传给专属舞台。舞台在既有lease中先准备完整镜面／低频间接环境，再由realtime.materials安装运行材质和scene-local投影hook；卸载先恢复hook再释放适配器。普通WebGL和其他商品不引入新的宿主。

完整1024²六面源保留灯板辐射，额外256²六面源将灯板置黑、保留面光照墙地，分别服务specular与irradiance/DDGI SH，避免重复直射。面光专用Node在当前renderer局部屏蔽它的base/coat specular累加，保留原生diffuse与主灯可见性；Basic/深度等编译不要求Physical字段。投影只更改环境方向，不设置envMap或退出现有SSR支持。房间可见性用主相机材质uniform，原traceMaterial与独立捕获场景保持完整；地面仍不透明。全程复用唯一renderer/绘制时钟，无逐帧像素读回。细节、近似与证据见[冷白棚验收](reventon-cold-showroom-validation.md)。

尺寸改变先预置scene表面／beauty附件和嵌套阴影RTT，并用公开initRenderTarget解决深度尺寸／GPU代次，不能在beauty绑定后懒销毁。投影hook同时登记真实envNode，避免r185 NodeMaterialObserver漏掉函数返回的节点图而跳过静态部件绑定刷新；销毁恢复原字段与方法。修复保留既有图、Canvas和renderer，五尺寸实际GPU回归通过。

## 汽车逐光源可见性（2026-10-22）

`realtime/carShadow` 独立拥有派生几何、Worker BLAS、GPU BVH、全分辨率可见性及最多八帧历史。105个不透明刚体代理各一个TLAS叶；开门与分离仅更新世界变换。`CarKeyAreaLight` 在当前renderer局部注册专用节点；surface写汽车接收掩码，beauty才读取可见性并调制该灯直接贡献，深度不匹配／透明／地面不应用。既有六MRT中diffuseResponse未读取的alpha用作实验掩码，不增加附件。

准备在首个完整帧后由现有协调器串行取得lease，不占用第二时钟。r185 PassNode.compileAsync不应用context，sceneInputs明确合并本pass上下文；carShadow两张单附件RTT局部隔离MRT／稳定context，实际quad必须完成初始化与真实PSO编译。BVH 0.9.16的tagged pointer参数与r185函数解析存在差异，局部Node保持明确双参数调用和WGSL函数局部结果变量，不修改依赖。原生编译错误在准备期退回基础光照，不能假报ready。

切换商品即退役旧阴影owner，即使适配器／能力相同也不能复用旧root；实际释放遵守preparation lease。移动遮挡体可影响屏幕外接收者，不能可靠限定影响时保守清空阴影历史；相机连续移动保留通过几何／运动检查的历史。细节与证据见[自阴影记录](reventon-key-shadow-validation.md)。

## 汽车 studio 局部能力（2026-10-21）

`carStudioQuality` 在精确资产匹配及真实WebGPU attach后发布局部能力；材质数值覆盖由专属owner恢复，舞台沿用原来的唯一所有者。`reflectionRays`拥有一／两套原生SSR目标及分类桥接，双射线由受检r185 `_noiseIndex`桥接按完整成功帧推进。每条命中先计算signed修正，再平均，不能混合原始RGBA后判定命中。`realtimeSignalIdentity` 将候选能力／射线选项纳入图复用键，保持renderer复用并隔离同profile自定义资源。失败保留单射线并报告，不释放借用纹理。见[验收记录](reventon-studio-quality-validation.md)。

## 汽车PSO准备与采样复用（2026-10-21）

场景本地`SceneAdapter.prepare(signal)`经controller委托，注册汽车WebGPU在装配最终运行材质后串行准备私有depth／两种depth布局blur及surface／beauty真实MRT；打字机实时入口共享MRT准备，普通WebGL／hybrid保持。host为选择持独立AbortController，停止绘制并等待旧lease后，在新lease外卸载旧owners，随后取得新lease准备。lease仅保活，不是renderer互斥锁。取消只能停止后续任务／发布，不撤销已提交compile，资源仍至结算后释放。

`preparationState`完整保存临时pass状态；预编译按实际线性HDR／附件／sample及r185读取的depth／stencil，编译不消耗有效历史或清除阴影dirty。真实完整首帧继续作为交互门禁，后效及DDGI未全部预热。Gaussian仅将同核相邻权重按线性插值配对，固定目标／范围／sigma；严格像素与生命周期证据见 [效率节点一](reventon-efficiency-node1-validation.md)。

Three r185的异步编译会在恢复原context后执行节点更新，透射viewport可能提前分配为Canvas BGRA而实际copy来自HDR。只在MRT准备期间按唯一材质暂时排除transmission／transmissionNode／backdropNode，成功、拒绝、取消与同步异常均恢复；普通alpha字符继续预热。透射PSO与快照留在加载遮罩下的真实首帧建立，不改可见材质或私自修改Three全局原型；不得称全部玻璃已异步预热。

## 汽车4K与事件调度候选（2026-10-19）

`reventonCandidate`仅接受摘要、路径、版本均匹配的原汽车源，在显式runtime-v2参数下换用本地完整验证后登记的bundle；管理员自定义源不替换。未登记时明确失败，不回退原8K伪装候选。登记文件通过glob按需编入，缺少本机派生包不阻止普通入口构建。API、数据库和ProductPresentation版本不变。

汽车DDGI由局部scheduler按世界变更唤醒，纯相机/尺寸事件不重算；最多15Hz、12个完整固定预算solve尾步后复用，异步求解和绘制仍串行且保留lease。只在真实场景dirty时扫描代理；打字机不启用此策略。反射当前/历史各增加RGBA16统计附件，保持同一fullscreen过滤draw及signed负修正。汽车adaptive将同表面随机miss作为零新样本积累，连续缺样32帧硬截止；unsupported、几何拒绝或cut立即失效。打字机和legacy保留原严格零规则。统计均值从历史RGB重算是近似，不声称无偏；r185 owned RTT局部转发MRT结构输出标识，不改全局原型。profile换场重建并释放信号图，renderer继续复用。

Speedball 0.8.0的CPU图集不能直接读CompressedTexture。汽车候选离线派生74张256²辅助PNG（匹配上游采样尺寸），GLB image extras登记路径。`compressedTraceTextures`按源Source维护只供CPU代理借用的普通Texture视图，保留UV/色彩空间和动态材质标量；不替换可见4K KTX2，不上传这些视图。准备期取消处理迟到bitmap，成功后移交owner并解除下载session取消监听，避免session.dispose误释放仍使用的追踪副本。协调器先退役field/proxy，再由适配器释放视图/bitmap，loader继续拥有原GPU纹理。辅助失败明确报告SSGI降级，不默默丢贴图。

`renderDiagnostics=1`才开启GPU查询；测试工具将GPU pass耗时、JS完整提交回调与真实呈现追踪分开，默认访客不持续读回。实际进展与未验收范围见 [4K运行候选验收](reventon-runtime-v2-validation.md)。

## 加载与准备生命周期（2026-10-19）

`assetSession` 提供 `read/release/dispose`，256MiB只计其持有的压缩字节预约，不包括已移交解析器的容器、几何、像素或GPU纹理。跨选择共享3下载／2重解码槽，旧解析宿主结清已提交任务并释放KTX／Draco池后才创建下一个宿主；默认保留整包兼容路径，仅摘要匹配的汽车在 `assetLoading=streaming` 开启流水线。不能把交叠阶段的顶层时间当纯下载或纯解码耗时。

`preparationLease` 保活明确登记的原生init、启动环境、商品load／compile及DDGI tick。选择变更立即取消排队工作和停用输入，在新lease外等旧任务排空，再卸载并处理最新选择；scope退出先脱离Tres自动销毁图，再按局部owner→源资源→renderer释放，宿主替换等待退休lease排空。DDGI field立即逻辑关闭，物理资源延后；灯光及地面由 `workbenchLighting` 显式拥有，primitive不重复释放。等待异步准备／提交结清不等于GPU队列完成，hybrid异步采样未全部纳入；私有阴影预编译和纹理分帧预热尚未接入。

汽车GPU绑定前规范化完全等价的普通／压缩Texture对象，保持Source、UV、颜色空间、采样、变换及mip identity；卸载恢复源引用，loader仍唯一释放。每灯阴影门控只对姿态／灯光／投影参数变化失效，不因观察相机移动重画。当前实机与边界见 [汽车迁移验收](reventon-webgpu-validation.md)。

## 汽车实时迁移（2026-10-18）

仅显式 realtime 入口增加已注册汽车适配器；内部 `realtimeProductProfile` 描述商品舞台能力、ground 和固定探针范围，不进入数据库或 ProductPresentation。汽车与打字机可复用同一 GPU 宿主，管理预览采用同一路由，钢琴继续 WebGL。汽车 GPU 舞台／玻璃依赖由 loadAdapter 动态装配，不将 NodeMaterial 模块静态拖入普通 WebGL 汽车块。

协调器每次 prepare 接收当前商品 profile，首个完整实时帧提交前不运行探针，之后仍串行 tick/draw。汽车使用真实动作包络及独立探针体积，追踪包含汽车和显式地面，不追踪图像布景／阴影覆盖；汽车不得继承暖夜 DOF。派生玻璃与阴影由汽车 owner 释放，源几何、材质、纹理由 loader 继续拥有。资源压缩及文件流水线是后续独立节点，当前进展见 [汽车迁移验收](reventon-webgpu-validation.md)。

## DDGI 活动门控（2026-10-18）

实时协调器局部维护真实场景活动时间，交互 hold、连续动作与相机、离散跳转、材质、灯光和环境变化均刷新；完整帧结束的绘制请求不刷新。传给 DDGI 的是有限非负安静时长，hold 为零，恢复前台重新计时。`loungeLook.setMood` 已在创建补间时立即通知环境变化，后续实际更新继续通知，不额外执行 `beforeRaster`。

低层适配器保留 `continuous: true`，让实例／材质数值更新和固定预算求解继续，约 200ms 安静窗口只门控上游重建等重路径。动作与用户活动统一映射至 idle，`playing: false` 刻意避开固定 0.8.0 播放结束后的预算缩减；`resetFramePacing`、预算校验、串行 `await tick → draw` 保持。未知时长保守归零，不用 Infinity 强迫重建，不增加第二时钟。首次构建仍可发生在运动中，本节点不承诺所有卡顿消失。当前证据及未验收范围见 [活动门控验收](ddgi-activity-validation.md)。

## 渲染一致性修补（2026-10-18）

本节点仅补齐实时打字机的桌台追踪材质与离散操作历史，不更换既有工作台、商品资源、HTTP API、数据库或展示配置版本；此前面板与倒影构图修复继续保留。工程、GPU 和视觉检查分别记录于 [一致性修补验收](rendering-consistency-validation.md)，未完成项目不得借用旧批次成绩。

`loungeTraceMaterial` 为可见桌台建立独立的标量 PBR 追踪视图，并通过 `mesh.userData.traceMaterial` 提供单材质或 `Material[]` 绑定。`loungeLook` 拥有这些派生材质及绑定恢复，DDGI 代理只借用；共享岩板纹理仍由 `loungeAssets` 唯一释放。明亮端点清除岩板贴图并恢复基线颜色与粗糙度；素材就绪的暖夜端点使用白色 tint 乘底色、粗糙度标量 1 乘粗糙度图，避免重复染色或缩放。约 0.42 秒过渡采用 palette-only 颜色／粗糙度近似，不在每个补间帧重建纹理图集。`ddgi/proxyScene` 跟踪数组槽位、绑定替换及材质值变化，绑定变化走既有结构重建通道，不修改可见 NodeMaterial。

追踪视图不是可见 TSL 图的完整复制：Speedball 对材质贴图共用一套 UV 变换，岩板粗糙度沿用底色 UV 变换；独立 repeat 的微法线不强塞进该追踪图，追踪保留几何法线；Physical 清漆 BRDF 仍不由探针追踪实现。这些差异需随画面证据保留，不能将端点颜色同步描述成完整材质等效。

场景局部事件新增 `pose-jump` 与 `camera-cut`，不改变数据库契约。连续相机／刚体姿态变化继续保留运动历史；指定进度、动作复原、减弱动态下的即时操作和键盘离散步进按相应 cut 通知实时协调器。cut 在下一完整绘制前同时失效 signed SSR 历史和刚体／实例运动基线；旧 hybrid 将新事件映射到原有 `updateCamera`／`updateTransforms` 路径。DDGI 探针自身的时域收敛仍由上游管理，本节点没有重置所有光照历史。

`signedHistory.resetHistory()` 只取消未提交帧并禁用旧历史有效位，不重新分配目标或改写上次成功数据。`signals` 在构造、模式变化或 DDGI receiver 绑定变化时组合图；普通姿态／镜头 cut 复用 SSR 输出、DOF、SMAA 与合成目标，只清历史有效性。成功完整帧的 prepare／commit／cancel 所有权不变，不增加第二绘制循环或逐帧 CPU 像素回读。

DDGI 活动门控后续节点见本页顶部，仍保留固定射线预算和同 renderer 串行调度，不能移除 `await tick` 后并发绘制。主软箱动态自阴影仍需独立的逐光源可见性实验，不得全图乘暗，也不能声称 DDGI 已提供该直接光遮挡。被反射物体的 hit-point 历史与暖夜背景／HDR 空间匹配仍是未完成项，本次 cut 处理不代表这些缺口已修复。

## 独立黑漆资源样片（2026-10-16）

`typewriterCandidate` 仅在明确 `typewriterAsset=paint-study` 时，将已核验的原 v1 或 v2 引用快照替换为 `typewriterPaintBundle.json`；其他商品、未知摘要和管理员自定义包不替换。只变更资源引用，不写数据库或升级展示配置。普通实时仍 v2，普通 WebGL 仍原通道。

`scripts/blender/typewriter_paint_study.py` 离线制作三张线性技术图和忽略目录下的数值母版／独立 `.blend`。`scripts/typewriter-paint/build.mjs` 核对源摘要并以独立目录装配包版本 3，保留整个原 binary 前缀、accessor、UV、切线、节点与 rig，只附加清漆纹理绑定及新 image 50。三个漆面共用贴图，标量与 treesFinishVersion=2 保持；原 GLB loader 唯一释放新增图与材质，不引入运行修图或第二渲染时钟。制作和验证命令见 [样片验收](typewriter-paint-validation.md)。

## 当前实时管线接入（2026-10-16）

`studioReflection` 默认仅捕获实际商品与灯光，`productReflectionCapture` 在同一 renderer 的离屏反射前暂存并清空背景／隐藏非商品根分支，结束或失败恢复。RGBA 一起过滤，再以 coverage 解预乘并合成，避免地台／天空混入商品倒影。`planarReflection=scene|off` 仅为旧捕获与关闭的对照；WebGL／hybrid 原实现保持。

2026-10-18 面板重新构图修复：左右 UI 通过非对称透视投影居中商品，r185 原生 ReflectorNode 镜像相机右轴却原样复制水平主点，导致倒影相对商品漂移。局部 `reflectionProjection` 桥接只在虚拟透视相机复制主投影时镜像 `projectionMatrix.elements[8]`，先于原生 oblique clip 计算；商品与 scene 捕获共用修正。保留原生 flipX、垂直主点和主相机，不锁屏倒影、不偏移采样 UV；版本／内部形状检查、异常回滚与卸载恢复均由舞台反射 owner 负责。具体检查状态见 [反射与面板构图验收](reflection-framing-validation.md)。

`signedSpatial` 的半径引导排除未命中及非同表面邻居，实际 signed Δ 平均仍允许同表面的零修正；`signedHistory` 同样检查平面距离、法线与粗糙度。保留有符号值、原生材质参数与八 tap，不扩大模糊掩盖字符或金属问题。

`realtime/coordinator` 按 `indirectLighting=ddgi` 异步装配 `ddgi/field`，在既有绘制时钟上串行执行探针 tick 与辅助／最终绘制。探针读取上个已完成姿态，`beforeRaster` 只在真正光栅帧内执行一次；迟到模块和回调受商品／渲染代次保护。准备期及失败使用 SSGI，局部状态向界面报告实际模式；高频变换和 Three 对象不进入 Pinia。

`ddgi/proxyScene` 借用 loader 几何、源材质及实例属性，只拥有代理对象／变换；field 拥有 BVH、追踪辅助纹理和探针资源，不使用会释放场景材质的默认 installer。`materials` 用同一打包版 TSL 和 r185 原生多散射函数捕获带源 AO／清漆透过的漫反射响应；既有六 MRT 的 surface output 存储该响应，无第七附件。`signals` 以 DDGI irradiance × response 替换已捕获的原生间接漫反射，有效像素不再加 SSGI；透明 transmittance、镜面和不支持的 Physical 支路保留。

固定版本／预算、SH9 环境、矩形灯中心点近似、追踪辅助贴图重采样、主线程分步构建与收敛延迟见 [DDGI 记录](realtime-ddgi-validation.md)。不得把该组合称为完整 Physical、硬件光追或路径追踪等效。图像空间暂停扩展，以下历史实现仍保留独立入口；API、配置版本和后台不变。

## 图像空间实验（2026-10-16）

`rendering/studio` 只在实时 WebGPU 的显式 `loungeSpatial=box|depth` 参数下启用 `loungeSpatialTable` 厚桌台，并同步平面反射与接触阴影尺寸。`loungeSpatialGeometry` 拥有有限盒体或径向代理的几何和 NodeMaterial，借用 RGB 纹理；`loungeDepth` 校验实际 DA² 512×256 Float32 距离。预测地面经尺度标定拟合桌体底面；跨深度三角形剔除暴露的洞使用原图远盒补底，不能称为遮挡重建。

`loungeSpatialLook` 统一编排投影与 mood 可见性。2026-10-16 按用户反馈，`box&loungeLayers=1` 通过 `loadLoungeCleanRoom` 只加载去家具底图，不再加载或创建椅桌／台灯卡片；实体桌台与其他光影保持。图片 loader 独占 Texture／ImageBitmap，投影借纹理；先释放投影，再释放图片，迟到取消也遵循该顺序。底图不再完整打光，不加额外循环或逐帧响应式状态。`loadLoungeLayerAssets` 和 `createLoungeImageLayers` 仅保留历史实验／单测，舞台不再导入；原家具素材与卡片实验记录也保留为历史。

`realtime/signals` 可选 `loungeSpatialDof`：真实 view-Z 与当前商品／实例包围盒确定清晰范围，在线性 HDR 合成后景深，最后一次 ACES／sRGB 与 SMAA。RTT、DOF 自有目标及 r185 遗漏的内部 blur 子节点由受检 owner 释放；不销毁共享 quad 几何或 loader 资源。无参数时保留现有通道。测试工具校验运行清单、模型身份、同输入相机、状态保持和实际模式，不将图像差异计作视觉通过。

## 当前暖夜舞台与原位切换（2026-10-15）

`WorkbenchStage` 的局部环境状态只作用于实时 WebGPU 打字机；`WorkbenchStudioMood` 提供明亮／暖夜入口和加载失败重试。场景通道把环境意图交给既有适配器与 `rendering/studio`，`loungeLook` 管理舞台 NodeMaterial、背景采样及三软箱过渡，不写商品节点、镜头或 Pinia 高频状态。明亮恢复既有舞台；普通 WebGL、hybrid、钢琴／汽车、HTTP API、数据库与 ProductPresentation v1/v2/v3 保持。

`loungeAssets` 是四图的唯一加载通道：固定同源白名单核验字节数、SHA-256 与尺寸，使用显式翻转的 ImageBitmap，Texture.flipY=false；全景／底色为 sRGB，粗糙度／法线为 NoColorSpace。返回包唯一拥有 Texture 与 bitmap，由 `loungeLook` 释放；失败、取消、迟到解码和重复 dispose 各有清理路径，不建全局缓存。`scripts/amber-lounge/build.mjs` 逐字节复制生成 r2 原图，独立生成 512²周期数值微表面图；运行清单与原母版分开保存。

全景仅是 LDR 可见背景，TSL 固定 LOD 3.5 虚化并作接缝／极点采样保护，不是源图修复、真实 DOF 或 HDR 照明重建。Studio Small 05 HDR 保持，三软箱颜色／强度由 `loungeLook` 过渡；地台单块底色不要求平铺，技术法线不读取底色亮度。GSAP 补间约 0.42 秒、暂停式创建，只由已有 `studio.beforeRaster` 时钟推进；快速切换取消旧补间，减弱动态直接到目标。首次暖夜异步读四图，失败保留可操作舞台并可重试，不借切换重建宿主或恢复商品默认状态。

本节是实施边界，实机结果由主代理更新于 [暖夜运行验收](amber-lounge-runtime-validation.md)，不预填通过或性能成绩。下节深灰绿方案保留为此前批次。

## 可见舞台配色与照明隔离（2026-10-15，深灰绿历史）

`studio/palette` 选择可见舞台 light/dark 配色，实时 WebGPU 打字机默认 dark，`studioMood=light` 对照。`rendering/studio` 按 renderer 的已注册实时身份传给 `studioGeometry`，只变天空、地台、地面与派生 traceFloor 颜色；capture 路径强制 light，不改变照明环境。`studioPreset` 同步实际背景／雾色，WebGL 与 hybrid 原值保持。Stage 的 DOM mood 依赖实际后端与商品能力，局部 CSS 只调整暗背景上直接绘制的文字／引线；不改变浅色玻璃面板、不增加 Three 所有者或逐帧响应式状态。配置版本与接口保持。验证见 [暗色舞台](typewriter-dark-studio-validation.md)。

## 当前 WebGPU 接入与反射核调度（2026-10-15）

用户要求工程检查成功后逐项接入实时入口，画质交由本人肉眼判断。`typewriterCandidate` 对显式 `renderPipeline=realtime` 默认选择 v2；`typewriterAsset=v1` 显式保留旧材质。原适配器、包 ID、版本与摘要校验仍限制替换范围，普通 WebGL、其他商品和管理员自定义包不变，不写数据库或修改展示配置版本。

`signedSpatial` 保持原有八个几何引导 tap、半径与 signedDelta 语义，加入像素 IGN 和每个成功完整帧的 golden-angle 核旋转；`reflectionKernel=static` 沿用原固定核用于同输入对照。`reflectionResolve` 在已有 prepare／commit／cancel 通道管理 phase：只有历史目标成功提交后才推进，失败或取消复用 phase。沿用 Three MIT 的 Vogel 核旋转组织思路，不新增 renderer、绘制循环、采样数量或 CPU 像素回读，不修改 Physical 参数。

本批 check、生产构建与 API 启动、真实 WebGPU 两核六取景对照、v2 动作／复原／重复加载及管理取景检查通过，结果集中记入 [WebGPU 接入记录](typewriter-webgpu-rollin-validation.md)。工程成功不等于视觉、实际呈现间隔或 P95 已通过；整体画质待用户评定，实际呈现预算仍待验证，DDGI／FidelityFX／BVH 尚未接入。下方 dated 实现和门槛仅说明其对应历史批次，新接入规则以本节为准。

## 打字机 v2 资源初始接入（2026-10-14，历史入口约定）

用户明确直接推进 v2，覆盖此前节点一的资产制作门槛；旧 SSR 画质状态和默认入口不变。`scripts/typewriter-v2/build.mjs` 在独立目录生成候选 GLB、原动作文件副本、七张共享 2048²线性数据 PNG、manifest 与 production-record；原 v1 不被覆盖。十个缺 UV 表面分为六个 xatlas 展开和四个确定性局部投影，保留已有 UV0；微表面另用按部件面积标定的 UV1。MikkTSpace 生成切线并按 Three 的 glTF 手性约定转换，退化 fallback 仅修正切线 XYZ，不修改源法线或切线 W。接缝拆点允许，三角形位置、法线、节点姿态、语义映射与 rig 必须由独立校验核对。

`typewriterCandidate` 只在显式 `typewriterAsset=v2` 且原 `typewriter-v1` 适配器、包 ID、版本及摘要完全匹配时返回新的源配置副本；不会覆盖自定义后台包。`loadAdapter` 沿用同源清单校验、加载代次、解码、首帧及取消释放通道，记录实际包版本；没有额外 Canvas、renderer 或绘制循环。`typewriterFinishes` 对 `treesFinishVersion=2` 的已制作材质先整体校验后借用原输入，不再生成 v1 的 128²运行图或改写 v2 材质参数。

新贴图、材质和派生几何由现有 loader 唯一拥有；渲染支路只能借用。GLB 文件增长来自 UV／切线和接缝顶点，并保留制作前数据以便核查；不宣称已经完成体积或显存优化。纹理预算是明确的质量成本，实际加载、GPU 资源与画质仍按 [v2 记录](typewriter-v2-validation.md) 验收。下方反射/HDR 段落保留各历史批次的事实，其“不进入候选 v2”已由用户覆盖。

2026-10-14 新候选：reflectionResolve 组合局部 signedSpatial／signedHistory。raw RGB 是 SSR 命中辐射乘捕获权重后减 nativeSingle，miss／unsupported 为零；空间与历史过滤 signed RGB，最终 beauty 加 filteredDelta 乘 correctionWeight，不再减未过滤 nativeSingle。空间 alpha 为 support，历史 alpha 为有效帧数；raw alpha 仍为 ray length。signals.prepare 按尺寸准备，coordinator 在最终 pipeline 成功且无同步 renderer 错误后调用 commitFrame，失败调用 cancelFrame；复制上一帧 delta／depth／normal 与相机矩阵不发生在 updateBefore。材质、SSR、SSGI、透明混合及接口保持；这是有限八 tap 与表面重投影，不等同原官方自适应核／hit-point 历史。详见 [修正验收](typewriter-signed-reflection-validation.md)。

2026-10-14：realtime/ownedRtt 必须显式设置 HalfFloatType；r185 的非空 options 替换 RTTNode 默认参数，不能只设 depthBuffer 后假定仍为 HDR。目标与 quad 材质保持唯一 owner，上游 pass／loader 纹理只借用。新增 scripts/realtime-probe 为一次性验收工具，只在独立测试页面截取生产已有的四路纹理，不增加产品调度器或逐帧 CPU 回读。实际格式、完整帧及迟到代次保护见 [HDR 修复记录](typewriter-hdr-rtt-validation.md)。

## 实时基线阶段记录（2026-10-13，历史）

节点一改动后，`WorkbenchStage` 仍唯一拥有 TresCanvas／renderer，`realtime/coordinator` 与受检时钟拥有唯一实际绘制调度；`sceneInputs` 使用同一 renderer 的两个 pass：不透明 surface 六 MRT（output、normal／roughness、albedo／metalness、motion、baseSpecular、baseDiffuse），完整 HDR beauty 两 MRT（output、correctionThroughput）。两 pass 深度目标独立，不能描述为所有信号共享同一个 G-buffer pass。不透明六附件存储为 40 字节／像素、对齐成本 44 字节／采样点，请求 64 上限不变；完整 beauty 增加一次不透明绘制及约 16 字节／像素（HDR 色、RGBA8 transmittance 与深度），需实测其成本，不改输出尺寸或源贴图。

源 GLB 的 51 个字符／铭牌贴片直接沿用 loader 材质身份、原贴图 alpha 与 alphaTest=0，不再克隆低阈值裁剪。surface pass 排除透明绘制；完整 beauty 保留透明层与舞台叠层。`correctionThroughput` 的 alpha 使用实际 opacity，通过材质混合累计剩余 transmittance；其 RGB／R 成为 `correctionWeight`，最终为 `beauty + (specularCorrection + diffuseCorrection) × correctionWeight`。这样底层照明增强按前方透明遮挡衰减，不能把 roughness／清漆捕获 alpha 误当 opacity。两 pass／深度由 sceneInputs 唯一释放，runtime Physical 材质仅用于支持的源支路，不释放 loader 源材质与纹理。

实时参考环境通过可中止同源请求加载 Studio Small 05，校验 1,723,695 字节与 SHA-256 `358d532ee8233f17499830eb512591c1e308ce16ed181e0efc938cb7f0f0e11f`；环境强度 0.35、曝光 1。三个既有 RectAreaLight 软箱保持，ambient=0.16，两盏 Directional=0；WebGL 原环境强度 0.9、两盏 Directional=0.75／0.35 不变。商品、地台和线性天空在 HDR beauty 中合成，最终仅一次 ACES／sRGB 后进入 SMAA。WebGL 的天空／叠层顺序不同，不以相同曝光冒充全管线像素等效。

真实 GPU 原始地台反射 probe 的高亮峰值从 16376 降至 9.4140625；隐藏接触阴影或已知字符贴片时仍为 16376，只有隐藏两盏 Directional 的对照降低峰值，支持方向补光是地台极亮点来源的诊断。未借用扩大模糊、能量 clamp 或降低各向异性掩盖问题。校准后六取景已无原先极亮白块，漆面 SSR 颗粒仍明显，分层／平铺没有明确整体画质收益；该结果不证明文字细边、整体质感或呈现预算通过。

当前节点一 check（385 单测＋48 工具测试）、build、`demo:prepare` 与 `demo:start` 通过；生产六取景的 2 项契约、核心 4 项、管理取景 2 项、故障恢复 4 项检查通过，均使用真实 API、原 GLB 与原生 WebGPU。六组图保留相同资产、源 PBR、姿态、物理相机及三个软箱，但两后端环境与 Directional 强度有意不同，不作为匹配布光的算法消融。故障批次覆盖真实模型 503、受控 renderer.onError 的暂停／同 renderer 重试，以及实际 GPUDevice.destroy 后先释放旧宿主再恢复唯一 Canvas 和检查点；受控回调仅证明集成，不冒充原生 GPU 校验故障。核心真实隐藏未观察到 hidden，未替换合成可见性；本轮 30 次重载与 20 分钟操作未重跑。`fullJointAcceptance=false`、`frameBudgetValidated=false`；完整画质与本人走查未通过，默认 WebGL 保持，不进入 DDGI／FFX／BVH 或候选 v2。详见 [节点一验收](typewriter-quality-node1-validation.md)。

### 2026-10-13 节点一之前的统一 resolve 记录（历史）

以下为本次双 pass／参考 HDR／补光改动之前的实现与测试；保留来源，但其中“当前”只指该历史批次。30 次重载、20 分钟操作、管理及生产图不能替代节点一新实现的验收。

`?renderPipeline=realtime` 仅为 `typewriter-v1` 装配 WebGPU 实验宿主，钢琴／汽车继续原 WebGL。`WorkbenchStage` 的唯一 TresCanvas 仍拥有 renderer；`useWorkbenchScene` 处理商品代次、加载、首帧就绪与管理预览，`rendering/realtime/coordinator` 统一调度舞台辅助 draw、共享 G-buffer、SSR、SSGI、内置过滤和最终呈现。renderer 工厂为该 G-buffer 的 44 字节对齐附件成本明确请求 64 字节上限；不支持设备通过完整宿主卸载进入兼容后端，不叠加 Canvas。

`realtime/clock` 是固定 Three 0.185.1 的受检时钟桥接，Tres 拥有唯一实际绘制时钟；`realtime/motion` 记录完整投影、世界和实例矩阵，最终呈现成功后才提交一次 previous，辅助 draw 不提前更新运动历史。`realtime/materials` 借用源贴图并拥有运行 Physical NodeMaterial，通过 r185 DFGLUT 捕获原生环境辐射的单次散射项，乘原生镜面 AO 和清漆透过权重；不再捕获后直接减掉完整间接镜面。非默认 IOR／specular 参数或贴图、独立 envMap、各向异性／透射等未支持支路保留原生。

`realtime/signals` 的 SSR 只提供屏幕空间命中辐射，环境强度设为零，但保留上游所需 HDR 节点依赖；未命中不再用随机 HDR 采样覆盖稳定原生 PMREM。当前 `realtime/reflectionResolve` 根据原始 SSR ray length，在过滤前逐射线组合：命中为 `rawSSR × AOcoat`，未命中为捕获的 `nativeSingle`，未支持像素为零；同一个 RGB＋ray length 信号统一进入时域重投影与 RecurrentDenoise。最终为 `beauty + filteredReplacement − nativeSingle`，未支持像素不应用修正，保留原生多次散射与清漆，不回馈完整替换到已有 IBL 的 beauty。

此前 `reflectionCoverage` 分别过滤反射颜色与覆盖概率，但两个信号受不同的亮度相关非线性权重影响，不能确保互相抵消匹配的原生环境贡献；半径 5 的校准后仍有明显点噪，画质未通过，已移除这条独立 coverage 支路。它及相应生产图是历史试验，不描述当前实现；当前统一 resolve 已通过四项生产核心与六组公平对照契约，仍未证明全面优于 WebGL。过滤后的 alpha 仍不能当作原始 ray length 判断命中。

`realtime/signals` 的 packed normal／roughness 为 RGBA HalfFloat，roughness 读取原生导数调整后的值；albedo／metalness 保留 RGBA8，base diffuse 改为 RGBA HalfFloat、alpha 保存独立清漆透过权重。六附件存储合计 40 字节／像素，对齐验证成本仍为 44 字节／采样点。SSR 固定 quality 1、thickness 0.035、完整输出比例 1；这些是待画质验证的当前参数，不是已经证明的改善结论。

原摄影棚地台平面反射继续复用唯一 renderer 的离屏目标；它采用原生 Basic 材质、增强捕获权重为零，排除 SSR 基础镜面替换，保留屏幕外整机反射。SSR 负责受支持商品表面的局部反射。不能为了“只用 SSR”删除已有舞台效果而降低整体完成度；画质优先于技术支路数量。

当前两个后端的呈现顺序并不等效：实时 WebGPU 全幅 ACES 包括原 `toneMapped: false` 天空盒，WebGL 天空盒只做输出颜色空间转换；原 WebGL 地台先色调映射后叠层，实时支路先 HDR 混合后 ACES。只读核查确认这些差异，但没有证明白点或完整倒影缺失的根因。当前代码冻结，后续先分离检查固定取景的原始反射纹理与最终合成，不盲调强度或修改 Three。

SSGI 是已着色 beauty 的屏幕空间估计，含官方亮度 7 的限制，不是已物理标定的 irradiance。当前打字机透明材质为字符／铭牌贴片，键帽本体不透明；受控贴片的运行克隆采用低 alphaTest 丢弃透明孔，未宣称完整通用透明 G-buffer 已验收。源几何与原尺寸贴图继续由 loader 拥有。API／配置版本保持不变。

`realtime/ownedRtt` 显式拥有表达式转换所需的 RTT 目标与 quad 材质，替换和卸载时释放；不释放上游 pass、借用纹理或模块共享 QuadMesh geometry。`rendering/environmentPMREM` 固定核查 r185 的 EnvironmentNode 缓存／PMREMNode 所有权：源环境纹理 dispose 触发原生输出目标释放，随后只释放节点生成器的 LOD 几何／材质与 ping-pong 目标并移除缓存。两处桥接均须版本与形状检查，不作为 Three 稳定公开 API；释放修复仍需实际重复加载验证。

`realtime/geometryOwnership` 固定核查 r185 原生 geometry／attribute 管理器，补齐共享 geometry 在多个 RenderObject 中使用时，原生只清理首个 RenderObject attribute 的缺口。桥接汇总实际绘制使用的 GPU attribute，包括节点生成的实例 attribute；按底层 backing 引用记录处理交错 view，最后一个活跃 geometry 释放后才销毁 GPU backing。loader 仍唯一决定源 geometry 的 dispose，桥接不提前释放或改写源数据。`useWorkbenchScene` 局部持有桥接，先销毁协调器，再释放 controller／环境，最后卸载桥接并恢复原生方法；它不改变整个 Three 原型。8 项真实模块机制测试与 radius 1.25 版本的 30 次实机重载已通过，不替代新画质参数检查。

当前统一替换信号的 RecurrentDenoise 半径为 5，不再维护独立 coverage 过滤器或该支路的 flickerSuppression=0 参数。实时舞台叠层在 HDR 中先混合再经 ACES，与原 WebGL 的显示空间混合不同，因此仅实时支路的反射 strength／接触阴影 opacity 保留 0.5／0.68；旧 hybrid／WebGL 保持 0.28／0.46。此为舞台视觉校准，不假定 BRDF 或两个后端像素等效。统一 resolve 的 check（70 文件／375 单测＋48 工具测试）与生产准备通过，已采集六组图，完整质量和最新生命周期联合检查仍待验收。

当前统一 resolve 的核心、六组公平对照契约、管理取景、故障恢复、尺寸兼容及实际 20 分钟操作通过，后者同根节点／宿主完成 52 正式循环，固定预热资源差异为零。check 与 demo:prepare 通过；503 并行取消只在严格窗口且真实同宿主恢复后分类，受控回调与实际 GPUDevice.destroy 分别记录。三轮 JS 提交测量不代表 GPU／实际呈现帧预算。新生产静图仍有前罩噪点、文字颗粒、地台倒影不足，画质未通过；当前 30 次真实重载及默认 WebGL 五项操作回归已通过；真实隐藏因本机环境未暴露 hidden 仍待验收，本人走查待完成，旧 coverage 版重载不替代新链。不以工程成功或提交计时代替图像质量，不扩 DDGI／动作调度／FFX／BVH。详见 [实时渲染验收](realtime-rendering-validation.md)。下方自动光栅／静止追踪与 OIDN 是 hybrid 历史实现，不适用于实时入口。

2026-10-12 混合管线实施：WorkbenchStage 按需注入 Tres renderer 工厂，useWorkbenchScene 承担共享宿主生命周期，rendering/coordinator 管理同一 WebGPURenderer 的光栅、采样与完整 OIDN 融合。协调器与独立比较器各在生命周期内复用一个引导 MRT 节点，避免 Three 按 MRT 身份不断保留渲染程序。主动 1024 续算将实际累积原图写入呈现目标，覆盖此前完整降噪图；128 仍只呈现完整降噪结果。Pinia、HTTP 与配置版本不变；WebGL 默认保留，设备重建需先卸载旧宿主。当前只完成打字机，钢琴／汽车另行规划。资源所有权与阶段状态见 [混合管线验收](hybrid-pipeline-validation.md)。

2026-10-08。目标以官方模板终稿及 workbench-contract.md 为准。本文明确区分已有候选与待实现设计；旧说明见 history/2026-10-08-before-restart/architecture.md。

## 分层

工作台UI管理目录、工具、单活动面板与反馈。展示配置描述资源、能力、镜头、热点、外观、动作与导览。场景适配器管理加载、节点/材质绑定、动作与释放。商品差异通过配置和注册行为表达，不按名称复制页面。

App仅组装页面，按pathname异步装配/admin管理端，原访客/legacy路由保留。访客工作台默认打字机（2026-10-09 用户调整）；管理预览复用WorkbenchStage/Panel/Tools，进入管理列表不挂场景，关闭预览卸载宿主。旧LegacyExperience仅为候选与历史入口，旧商品不能自动算入新项目正式目录。

## 当前前端候选

- WorkbenchRoot/Catalog/Panel/Tools：导航、目录、能力面板、镜头工具与URL历史。
- WorkbenchStage：唯一TresCanvas、DOM热点、状态覆盖层、局部键盘观察和上下文恢复。恢复Scene，不重复创建renderer。WebGL2探测使用离屏临时上下文并立即释放，不创建renderer；不支持或初始化失败时不挂载Canvas，WorkbenchFallback保留真实商品图文和目录，状态content区别于ready。
- WorkbenchScene：环境目标、首帧编译、可见性与监听器。
- stores/workbench：配置、UI状态与操作意图；Three与高频数据留在场景局部。
- controller：OrbitControls、拾取、相机/动作GSAP。手动观察立即接管，面板滚轮隔离；卸载先杀动画再释放。
- latest/ResourceSlot：API和适配器递增代次、取消、旧失败隔离、迟到释放。
- loadAdapter/glbLoader/glbAdapter：程序化与GLB统一接口；按需decoder，资源和部分解析结果去重释放，环境目标有唯一所有者。
- ProductPresentation v1/v2/v3：v3复用已有资源/舞台并增加进度动作、局部锚点与结构动作引用。源类型、舞台和manifest机制不要求建立后台资源平台。

阶段B已复核共同流程。v3进度动作由motionConfig执行契约/通道校验，motionPose加载时记录初始局部位置和四元数，按轨道区间从基准计算位移或旋转，旋转单段不超过180°。motionPlayback仅用GSAP补间进度，不让旧动作覆盖受控通道。程序化和GLB适配器共用此核心；节点组/任意动画片段仍未实现。

WorkbenchRoot提供局部motionSession，记录数字反馈和上下文恢复检查点，不放Three对象。播放反馈限15Hz；手动定位、暂停、完成即时反馈。Pinia仅保存motionCommand操作意图，不保存实时播放进度。控制器拥有补间，卸载前杀掉并发布暂停状态；商品代次不符的反馈被拒绝。切换商品清空检查点，上下文恢复重载当前商品并在同一进度暂停。

热点可配置anchor局部坐标；adapter.point在当前世界变换下转换，再用于投影与聚焦，父子节点分层后仍对应。旧配置缺anchor时沿用节点原点。音箱structureActionId将旧结构意图映射至explore-layers，不再叠加原布尔分离；旋钮仍独立旋转。汽车open-doors拥有双门旋转，旧分离拥有位移，组合互不覆盖。

## 状态与资源

### 汽车注册适配器（2026-10-10）

`reventon-v1` 复用 `loadBundle/decodeGlb/bindGlb` 与 v3 轨道控制器。源运动采样在制作脚本中提取为两条门旋转轨道和七条分离位移轨道；运行时不请求 motion.json，也不导入旧导演相机。初始局部姿态与四元数为唯一计算基准，旋转与位移通道组合，热点局部锚点跟随当前世界变换。

SceneAdapter 新增可选 attach/beforeRender：控制器把商品灯光与实时接触阴影挂到同一场景，WorkbenchScene 的原时钟仅在真正渲染前调用。汽车适配器拥有两盏 RectAreaLight、两张阴影目标与辅助几何，卸载时先移除并释放；loader 唯一拥有源几何/材质/纹理，loadAdapter 拥有 EXR PMREM。相机、controls 和 renderer 仍由共同工作台拥有。阴影只在部件姿态改变时重绘。

纹理解析采用三任务队列：每张原图解码完成后及时撤销临时 Blob URL 并释放压缩字节引用，避免 1.7 GB 图片同时占用浏览器 Blob 存储。重复源图克隆 Texture 但共用已解码图像，部分失败/迟到结果仍由 ownedResources 去重释放。外部图像按 glTF 约定保留原始行方向；ImageBitmap 中不能预先 flipY，后续 Texture.flipY=false 无法撤销位图内的翻转。汽车专属表面修正只更改已识别绒面底色和透明装饰贴片渲染参数；不复制资源，去掉的底色纹理仍由 loader 的 ownedResources 释放。不改变像素尺寸、格式或几何。进度反馈只拷贝 progress/target/playing 三个数字/布尔字段，防止 GSAP 缓存进入界面与恢复检查点。

资源清单是按字节校验的不可变运行文件，不参与全局格式重写。制作脚本在计算摘要前使用项目格式；管理修复脚本只在全部资源字节核验通过后更新已有清单摘要，保留商品与自定义配置并备份，不放松摘要校验。

### 统一拆解引线标签（2026-10-09）

WorkbenchStage 按配置选取最多12个重点热点并优先保留当前选中项，统一挂载 WorkbenchCallouts。controller.project 读取实际 adapter.pose 的结构/持续动作状态，按节点当前世界变换提供屏幕锚点和显隐依据；恢复后的非重点选中项由工作台业务选择传入，不依赖已清空的局部聚焦状态。

calloutOverlay 只管理DOM/SVG、ResizeObserver与GSAP：拆开渐显、合拢淡出，布局避开标题/工具和紧凑部件中心；calloutLayout确定性分配位置与容量，calloutTransition检查移动轨迹。安全路径平滑移动，相交路径冻结淡出、等旧标签释放占位后重定位并渐显。标签与引线始终采用当前屏幕锚点和实际标签位置，淡出立即取消指针/键盘入口。短暂过渡使用局部GSAP时钟，不额外请求WebGL渲染；静止收敛后注销ticker，页面隐藏及卸载清理监听、观察器和补间。

标签位置、透明度与避让状态不进入Pinia，不持有Three对象，不改变公共API或配置版本。商品代次、ready状态与上下文恢复沿用原场景生命周期；当前统一工作台商品及管理预览共用此层，legacy独立页面保持历史实现。证据见 callout-validation.md。

### 打字机注册适配器（2026-10-09）

typewriter-v1 继续通过 loadBundle/decodeGlb 下载和验证清单；572 个稳定 part-* 节点留在已解码 GLB。motion.program 只允许注册的 typewriter-layout-v1 + 同包 motion 文件，不能与 tracks 同时存在；typewriter-strike 只接受有效按键索引。前后端同步校验，v1/v2 和原 v3 tracks 不自动升级，公开 API 与数据库结构不变。

typewriterRig 从每个部件记录的初始/展开/平铺姿态确定性计算位置与四元数；GSAP 仍只补间统一 progress 或 strike 变量，相机独立。2026-10-11 修正两盖板的分层 Z 路径和十个大件的平铺空间避让，源几何、初始姿态及最终平铺端点保留，不能再将中间过程描述为完全照搬原路径。typewriterInstances 把共享几何/材质重新批处理为 InstancedMesh，但保留逻辑节点、instanceId 到部件的拾取映射及世界锚点；每帧只更新已分配矩阵，不重建几何。适配器拥有实例缓冲，loader 唯一拥有源 geometry/material/texture，PMREM 由 loadAdapter 释放。选择使用实例颜色，不破坏用户外壳配色。材质微表面现使用标准 PBR 贴图通道，新增贴图另由 typewriterMicroMaps 唯一管理。

WorkbenchParts 维护局部检索/分组/分页；完整 572 标识仍可选，舞台仅展示当前选中或细节面板的八个重点标记。WorkbenchLayoutMotion 采用整机/分层/平铺按钮，访客不常驻百分比滑块；同一控制核心仍支持连续定位、暂停、回退、复原及上下文恢复。源页面的滚动导演、renderer、相机与 DOM 未迁入。

配置读取、资源下载、解析、材质准备、首帧、ready/error均绑定商品和选择代次。首帧后开放操作，失败重试、不回退假模型。相机与动作分开；复位视角、全景与还原商品语义见契约。动作/分层由基准TRS组合，多个行为不累积覆盖。减弱动态直接完成；页面隐藏暂停非必要活动。

几何、材质、纹理、skeleton、ImageBitmap、decoder、控制器、GSAP、PMREM和监听器均明确释放。稳定AO/表面烘焙可以保留，不能把开门后变化的阴影永久烘死。源/运行资产分开，质量对照后决定压缩，不称KTX2无损。

## 目标后端

Spring Boot单体：Controller处理DTO/校验，Service处理上下架、配置/分类约束与事务，Repository持久化。单管理员Session认证、密码散列、CSRF，同源/api。Java17、Boot4.1.1、JPA、Flyway、MySQL继续锁定现有版本；端口5181/8089。

四类数据：管理员、分类、商品、展示配置。商品关联分类，配置商品一对一。结构版本与基本并发版本分开；配置保存校验、版本冲突返回明确错误。公开只读上架内容，管理员可编辑/预览下架商品。无独立草稿、发布快照或回滚平台。

模型/贴图/封面由开发者管理静态文件，业务记录保存同源资源引用和来源说明。开发工具manifest/来源/摘要可继续使用。正式三件统一GLB，程序化模型为原型/回归。当前会话使用该次配置，更新后重新加载读取新值。

## 阶段D实际实现

SecurityConfig使用Spring Security表单认证端点、Session及默认XOR CSRF。SPA每次写入前GET masked token，登录后的token重新获取；认证401和CSRF403展示重新登录并保留编辑器。演示默认admin/123456，可通过本地环境覆盖；管理员表持久化BCrypt(12)散列，正常重启不修改账号。仅显式设置TREES_ADMIN_RESET=true时事务替换单管理员，配置或散列失败不得先删除旧账号；不持久化重置开关。默认本机HTTP、HttpOnly/SameSite=Strict会话cookie，路径/api，30分钟过期。

AdminProductService事务保存基本信息和受校验的配置；产品revision为JPA乐观锁，配置变动同时更新商品updatedAt，因此配置与上下架共享冲突边界。类别更名同步商品旧category字符串并提升受影响产品版本；category_id外键为关系真值。公开只读过滤listed，下架详情404。保留公开数组列表契约，当前三件目录不引入分页；无运行时数据库代码、上传或快照执行。

AdminRoot/Login/Products/ProductEditor/ConfigEditor/Categories/Preview职责分开；预览POST只验证并返回规范ProductDto，随后调用store.preview安装局部配置；取消公开读取，重试仍使用该预览配置，首帧和释放沿用原代次协议。节点/材质是否实际存在在加载预览时核验，服务端契约通过不能替代资产验收。

写入前无静默自动重试。未保存导航有丢弃提示，会话过期后重新登录保留当前编辑内容。当前不含可视化节点选取、独立草稿/发布快照或上传。

V6追加管理员/分类实体及listed/revision/updatedAt/category_id，沿用原utf8mb4_unicode_ci。现有商品保持上架，slug/封面/展示配置不修改，V1—V5不改。公开过滤与管理读取分开，真实MySQL重启、安全与迁移验收见admin-validation.md。

## 阶段D2编辑草稿与取景

src/lib/admin/productDraft是编辑器局部真值，通过provide/inject传给各表单，不借用Pinia场景状态。item/presentation与JSON缓冲分别管理；JSON显式应用经过完整parseProduct，未应用文本阻止保存/预览。数字字段保留原始空字符串，不写零；分区用v-show保留输入，删除字段销毁自身缓冲。保存成功用服务端返回的配置与revision建立新基线；失败/冲突/重新登录不替换草稿。editor负责标识、引用保护、字段错误定位及镜头回填，Common表单只写自身可编辑字段，不升级结构版本。

AdminPreview提供局部cameraCaptureSession。WorkbenchScene注册按需数字快照读取器，controller读取实际camera.position/OrbitControls.target前退出导览并暂停镜头、动作和进度补间。右键平移只由此局部会话启用，访客默认关闭。快照仅含slug、选择代次和两个Vec3；当前商品、代次、首帧就绪与页面可见全部匹配才接受。恢复场景替换读取器，旧注销不清除新读取器；退出或失效时清空桥接再卸载场景。没有逐帧相机响应式同步，没有新增renderer。

默认回填同步camera和perspective视角，其他回填只改命名视角，缩放范围/外观/运动不改。回填仅更新编辑草稿，手动保存才持久化。API及v1/v2/v3契约不变，本阶段无Flyway迁移；详细检查见admin-usability-validation.md。

## 方案 C 访客界面（2026-10-11）

WorkbenchRoot 的 `wb-floating` 只装配访客全幅舞台、WorkbenchRail、单目录/操作面板与 WorkbenchTools。`workbench-floating.css` 限定在该 class，管理端、管理预览和 legacy 保留原布局与基础主题。快速栏通过真实公开 API 独立读取完整目录，不借用目录抽屉的筛选结果；未就绪仍使用现有首帧门禁，不给 UI 补假资源。

`interfaceMotion` 唯一拥有面板/介绍的 Vue Transition 补间；快速切换先取消旧补间，离场立即设置 inert。同一面板内工具切换立即更新内容并执行 0.22 秒进入补间，不设置嵌套 out-in 等待。Root 管理入口与关闭焦点，Tools 只拥有导航指示块补间。两者卸载清理 GSAP 与 resize/键盘监听。滚轮仍由实际命中的场景或面板处理，产品动作与导览继续沿用现有优先级与生命周期。

`viewportFraming` 在现有 PerspectiveCamera 上维护 zoom/viewOffset，只调整可用观察区域的投影构图，不写 camera.position 或 OrbitControls.target。面板改变时用 0.32 秒 GSAP 横向插值并 invalidate，zoom 只随视口尺寸计算，不因为面板开关缩小商品；尺寸变化与减弱动态直接到目标，不创建 renderer、controls 或额外 RAF。Scene 唯一释放构图补间；热点从更新后的真实投影计算。管理预览仍读取实际位置/观察目标，未接入访客浮动面板策略。

引线标签障碍从访客 Root 收集，纳入快速栏、浮动面板和顶栏；MutationObserver 发现相关 DOM 挂载/卸载后重新收集，ResizeObserver 跟随实际尺寸，不把已移除障碍永久保留。观察器只服务 DOM 布局，卸载全部断开；管理预览继续沿用其原布局范围。

访客 stage 只覆盖浅灰背景与地面色；商品曝光、照明、环境强度、几何/PBR、适配器和资源所有权沿用原配置。未增加墙窗、天空贴图、展厅 HDR 或物理地台。本轮 API、v1/v2/v3 和数据库不变，验收范围见 ui-c-validation.md。

## 验证

### 打字机摄影棚与有限击发（2026-10-11）

`studioPreset` 根据已注册的 `typewriter-v1` 展示源选择摄影棚照明，不按商品名称复制场景。`WorkbenchLighting` 保持共用光源装配，打字机隐藏旧平面地面，其他商品保持原灯光/地面。`studio/` 分为设计、几何、反射、接触阴影和装配；模型、相机与 v3 动作核心不迁入其中。管理预览使用同一舞台，取景回填仍只保存相机数字。

适配器拥有实体圆角地台、地面、无缝天空盒、面光源库引用、一个反射目标和两个阴影目标。`studio/backdrop` 使用六面 BackSide box 与方向渐变，投影去除相机平移并落到远平面，不新增背景贴图或逐帧同步。地面远处透明渐退，不展示有限布景边缘；原墙窗与可见软箱已移除。反射复用唯一 renderer 的离屏渲染；接触阴影仅在姿态变化后刷新。

`createStudioCaptureGeometry` 独立生成临时 PMREM 场景，三块 HDR 软箱沿用面光源布局，但不挂入主场景。临时天空盒/地台/地面/灯板与面光源由环境构建方释放，返回目标由 loadAdapter 唯一释放；主舞台的背景、几何与材质另行唯一释放。实例化、源 geometry/material/texture 的所有权沿用原通道；卸载先移除舞台再释放实例与源资源。默认镜头变化通过真实展示配置及生成器表达，不使用运行时隐式覆盖，管理预览、实际取景回填与前台复位继续使用同一配置。

`typewriterFinishes` 复用已有 Physical 材质的清漆/各向异性，已移除早期微表面的 onBeforeCompile 噪纹；UV 完整的漆面及金属使用 typewriterMicroMaps 一次生成的确定性 128² normalMap/roughnessMap。源贴图、贴花、材质身份与配色保留；混合 UV 的 enamel/steel 仅调整标准参数，不偷偷生成 UV。每种微表面在同一模型内共用两张线性、可重复、带 mipmap 的 DataTexture；重复 apply 不分配新图。新增图由材质 dispose 监听递减引用，最后一个引用释放一次；loader 的 ownedResources 只继续拥有加载时的源图，不承担这些后加贴图。材质参数和贴图本身可供后续渲染对比复用，不代表所有引擎的 BRDF 特性已经等价。

`studio/contactShadow` 仍用当前姿态深度投影和两次模糊，按 dirty 标志刷新；两个 1024² 目标改 HalfFloat，接收平面与正交投影尺寸一致，收紧模糊并减轻高处部件阴影，不改变地台或相机。这是接触阴影近似，不是实时全局光照。

`typewriterRig` 保留有限 0.35 rad 击发与键帽/杠杆联动。分层对后挡板 part-095 和前罩 part-097 加确定性 Z 避让；平铺对十个大件采用错开的横移、转向及下降区间，仍从源基准姿态计算，不使用逐帧碰撞求解或累积位移。真实 GLB 三角面测试覆盖指定部件与抽样进度；初始及平铺端点保持。未声明全 572 部件连续无碰撞，也未声明工厂机械精度。生产确认通过 10 组检查、35 张截图和零浏览器错误；本轮事实与范围见 typewriter-quality-validation.md。

### 独立渲染比较（2026-10-12，混合管线接入前的对照）

`renderlab.html` 为独立多页入口，`src/lib/renderlab` 分离共同设置、场景、后端与页面状态。每页仅创建一个真实 WebGL2 或 WebGPU renderer，不使用第二个工作台 Canvas；切换模式卸载旧页面，资源与时钟由该页唯一释放。工作台仍由 TresCanvas 创建 renderer，不导入实验场景；后续混合入口使用独立的共享渲染协调器按需载入追踪器。比较读取现有同源资产，不改 API、商品配置、数据库或 Pinia。

三个模式复用同一 GLB、姿态、标准 PBR 输入、相机投影、HDR 与面积灯。实验统一移除生产 Reflector、接触阴影 shader、天空盒/地面渐退及专属 PMREM 捕获，不能把实验光栅截图当作现有增强生产画面。后端校验实际 GPUDevice 并拒绝 fallback；路径模式锁定镜头，实际样本达到目标后停钟。光栅按需渲染；隐藏暂停，关闭释放控制器、目标、几何、材质和纹理，无生产逐帧监测。

当时五取景三模式的 15 图检查与整机/金属各 1024 样本补测通过，路径追踪仅为静止材质与布光参考。随后打字机已接入工作台混合入口，默认仍保持增强 WebGL2；接入与当前验收以 hybrid-pipeline-validation.md 为准。基础 WebGPU、SSGI/SSR、完整 GI 方案不能混为一谈；该次比较仅覆盖已实现后端。BRDF、PMREM 与纹理过滤存在差异，缺 UV 的漆面也未补图。历史输入、原图和结论见 render-pipeline-comparison.md。

OrbitControls 的 change 事件通过无参数回调调用 Tres invalidate，避免事件对象污染按需渲染帧数；卸载注销同一回调。`controller.test.ts` 在空闲帧验证真实控件事件、数字帧数与注销行为。详见 typewriter-studio-validation.md。

### 本机交付与联合验收（E1）

scripts/demo.mjs 只编排诊断、准备、生产启动和停止；scripts/demo/ 分离配置、资源摘要、进程身份、控制锁和真实就绪检查。Java 直接运行指定 JAR，Node 直接运行本地 Vite 生产预览，固定本机端口。控制状态和日志位于忽略目录，不保存数据库密码；停止依据 PID、启动时间、可执行路径、完整命令和运行标识，拒绝结束外部进程。演示过程不调用 Maven 或安装依赖。

数据库交付脚本只读正式库备份，隔离恢复限定 trees_x_restore_test，拒绝非空目标与会切换数据库的 SQL；恢复后核对全部表、列、结构与行摘要。运行资源另有清单，SQL 不能替代模型文件备份。HTTP API、结构版本与数据库迁移均未增加。

联合与帧间隔采集只存在测试浏览器：实际 Three 节点、变换、热点和资源释放证明身份/生命周期，生产构建另外检查真实画面和操作。生产组件不增加持续遥测。联合预检发现钢琴21个LineSegments最终材质漏释放，loader的唯一资源收集方扩展到Line/Points，实际glTF解析回归覆盖迟到结果和重复释放。

### 钢琴注册适配器（2026-10-09）

`piano-v1` 沿用 loadBundle/decodeGlb 的清单、摘要、取消与首帧协议，decodeGlb 同时返回动画片段。仅允许 v3 配置绑定一个 `piano-sound-path-v1` 程序，结构 ID 必须一致；不能混入任意轨道、旧动作或 explosion。前后端同时验证，API 与数据库结构不变。

`pianoRig` 验证823语义节点、表面映射与透明度曲线；原生 AnimationMixer 定位 `piano-sound-path`，覆盖位移、四元数、缩放与34个形变网格。透明度和可见性独立采样，同一进度可正反向重复定位。热点按可见 section/flat 表面的预计算局部边界转换，拾取回到稳定语义节点；高亮保存并恢复材质状态。loader 唯一释放原 geometry/material/texture，适配器解绑 mixer，loadAdapter 拥有专属 PMREM，控制器拥有 GSAP/相机/监听。环境临时场景只释放一次。

`WorkbenchPianoMotion` 提供八个具名章节、暂停/继续/复原和独立章节取景；不复制 Canvas、相机或源页面 DOM。关闭面板保留状态，观察时动作继续，隐藏与恢复保持暂停检查点。暖白舞台与深色工具继承已有体系；部件聚焦时收起舞台介绍，顶栏保留商品身份。Tailwind 扫描限制为 src，避免导入大 GLB 时开发工具误扫资产。

本地check/build、契约/生命周期和真实API浏览器测试；正式模型单独测量。后台阶段另加授权、CSRF、冲突、分类约束、上下架和配置更新。主桌面三个尺寸，移动基础兼容。拟6—8人形成性任务测试，手势不进入核心完成条件。

新路线见 implementation-roadmap.md。历史旧测试只说明过去特定构建，不直接证明新版质量或安全。

## 冷白棚资源与边界（2026-10-23）

`carShowroom/assets`校验六张同源PNG的字节、SHA256与真实尺寸，独占bitmap/Texture释放；geometry/cutaway/capture仅借用。shell用共享圆角周界定义连续墙脚、墙体和顶棚；tiles将相同floor轮廓裁切为真实独立砖面后合为一个geometry，下沉接缝床单独拥有。摄影棚局部盒投影将边界容差内的起点向盒内偏置0.1毫米，避免浮点符号抖动导致交替回退；显著盒外仍使用原方向。参数和来源见[摄影棚修补](reventon-studio-refinement.md)。

`wallPanels`按现有房间边界生成倒角墙板与收边，合并为8个静态网格，合并后立即释放中间几何。room拥有最终几何／材质，新增墙板借用同一wall贴图，加入现有cutaway、capture与DDGI；不增加逐帧创建、渲染器或时钟。墙面底色的镜像包装不用于法线，以保留技术贴图切线方向。
