# 机械探索馆候选：阶段记录

## 范围与入口

本批实现全幅单展位、独立展品库、三件展品交互及管理端候选。`?gallery=next` 为真实候选，`?galleryPrototype=1` 为静态原型，后台为 `/admin?gallery=next`；无参数默认入口未切换。模型、纹理、房间和既有渲染质量没有随 UI 再次验收。最终故障与生命周期仍待完成，不宣称整套计划完成。

## 阶段 1：界面与目录

- `artifacts/museum/prototype/report.json` 为 passed=true，errors=[]，覆盖 1280×720、1440×1000，resources=[]；它只证明静态原型，不能代替真实场景。
- `artifacts/museum/catalog/report.json` 为 passed=true，errors=[]，modelRequests=[]。隔离目录夹具在 1280、1440、1920 宽分别覆盖 1/3/12/30 件；前两尺寸三列，1920 四列。夹具不写数据库，也不代表已有 30 件真实展品。
- `artifacts/museum/catalog/library-30-{1280,1440,1920}.png` 保存目录扩展截图。

## 阶段 2：真实打字机

`artifacts/museum/typewriter/report.json` 最后确认为 passed=true，errors=[]；运行身份为 WebGPU，1440×1000，root 为 typewriter-study。末次首帧 8301.8137ms 仅是该次运行观测，不是多轮启动基准或显示帧率。补查部件关闭后焦点返回、视角面板 Esc 关闭与焦点恢复均通过。

已有整机、分层、平铺、部件与展品库截图，桌面整机为 1280×720、1440×1000、1920×1080；`desktop-capture.json` 记录三个宽度动作条可见、空闲播放按钮隐藏。`video/` 保留本地流程录屏。报告与截图是当前阶段运行证据，局部后续修复需按实际复测追加，不追溯修改旧结果。

## 工程检查

主执行记录：1021 项单测通过，另新增 2 项 galleryRoute 测试；末轮生产构建通过。完整 `npm run check` 停在用户既有 PERFORMANCE_OPTIMIZATION.md 的格式问题，不能写为完整检查通过；其余分项工具测试 49+23+36+14 通过，架构检查 127 个 Vue 文件均未超过 300 行。以上为主执行传入的检查记录，本次文档任务未重复运行完整套件。

## 当前修复与待确认

直接候选深链接曾缺少全局 renderPipeline，使历史 lounge colorNode 覆盖产生白色地台。galleryRoute 当前源码仅在参数缺失时补 showcase，显式 webgl 保留；生产构建后重新捕获 whole-1280/1440/1920，已确认回到石材台面；显式 webgl 保留由两项路由单测验证。辅助状态和操作提示已加入暗色承托，三个桌面尺寸的新截图已确认可读。此次没有改动渲染或材质源码，仍不代表整体画质重新通过。

已实现 CSS 短反馈、GSAP 封面/展品库/面板补间及 reduced-motion 分支；尚不能据此宣称所有计划动效和全部生命周期场景通过。模型表面、墙面及房间质量不在本轮重新认可范围。

## 后续与同步

2026-11-28 核对 `artifacts/museum/exhibits/report.json` passed=true、errors=[]：
实际模型分别为 kimi-typewriter@2、kimi-piano@1、reventon-workbench@2。钢琴八个结构
进度、汽车先开双门再分离/仅关门保留分离、浏览器前进后退均通过；五次就绪核对
同一个 Canvas 与 renderer，均为真实 WebGPU，返回封面后 Canvas 数量为零。
此为操作回归，不代替新增画质、设备恢复、性能或全部动效验收。

打字机候选封面现由同一默认机位的无 UI 实机截图生成，1440×1000，WebP 213728 bytes；
摘要与来源见 public/covers/museum/sources.json。无 AI 生成商品图或模型变更。

独立界面审查的两项修复（辅助文字承托、当前设计文档）均评分 resolved；此结论仅
覆盖这两项，不能称为完整计划或渲染质量通过。

前台节点已提交并推送 `main / 8ef2eb3`，见 https://github.com/WindGears/Trees-X/commit/8ef2eb3 。
候选按桌面需求验收；本地截图、视频、运行报告为临时验收材料，不纳入功能提交。

## 管理端布局与草稿（2026-12-02）

候选统一实色表单、顶部预览/保存、左侧分区与宽屏静态目录效果。1280 宽收起右侧卡片，
保留基本信息内的封面；预览占据顶栏/导航之外的剩余高度。三个尺寸均检查了工具可见性。
异步丢弃确认只在显式接受时继续，取消及 Escape 保留输入；取景返回镜头分区并聚焦目标。
既有商品自定义封面不再被前台优选图覆盖，其他资源/配置契约保持。

独立审查 disposition 为 ship，仅针对管理端桌面 UI 截图及指定源码。该结论不代表渲染、
性能或全部功能通过。真实浏览器测试由 `scripts/museum-admin-check.mjs` 执行，所有 API
代理到 8091 的 `trees_x_restore_test`，保存后恢复隔离数据，正式库不写入。

### 卡顿定位与边界

退出曾有 25.59 秒总等待，其中一次点击事件长任务约 13.58 秒。CPU 采样定位到字段
挂载逐个登记数值缓冲，导致重复执行完整配置校验。将默认缓冲登记移到用户输入，
完整配置校验与原始数值校验分别缓存后，同条件样本点击到 Canvas 移除为 231.5ms。
以上是单次观测，不是多轮性能基准。

同份修复后采样仍出现点击前 9592ms 长任务，主要为延后增强首次构建 Three shader graph、
后处理和倒影变体。该问题与表单重建分开，尚未解决，不能据此称为全程流畅。
原始 CPU profile 与 before/report 记录在 `artifacts/museum/admin/exit-profile/`。

工程分项：1026 单测、架构限制与模型检查通过，生产构建通过。`npm run check` 的类型和
lint 通过，完整流程仍被用户既有 `PERFORMANCE_OPTIMIZATION.md` 格式问题中止；未修改该文件。
最终浏览器确认以本地 `artifacts/museum/admin/report.json` 为准，未完成的最终恢复/快速切展
检查继续保留，不提前宣称默认入口晋级。

12 月 2 日末次生产浏览器确认 `passed=true`、`errors=[]`、`restored=true`：
取消离开/放弃 JSON、未保存真实 WebGPU 预览、实际相机回填、隔离 MySQL 保存读回、
新访客读取已保存镜头、会话失效重新登录并保留输入均通过。三个桌面宽度无横向溢出，
预览工具完整在视口内。末次“发起 Playwright 点击→Canvas 移除”总等待 13265.23ms，
包含点击前增强编译等待，不可替换为 231.5ms；两个采样的计量范围不同，仍保留卡顿问题。

## 前台故障与状态补验（2026-12-02）

`node scripts/museum-resilience-check.mjs` 在生产预览 5183 后台运行，报告
`artifacts/museum/resilience/report.json` 为 `passed=true`、`errors=[]`，七项均通过：

- 封面状态从展品库选钢琴再选打字机，Canvas 为零，开始互动前模型请求为零。
- 加载钢琴时延后真实接口响应，改选汽车，再放行旧响应；实际 root、URL、配置均仍为汽车。
- 一次注入配置 503，真实失败提示及重新加载可见，重试读取真实接口并恢复打字机。
- 分层/平铺运动中打开展品库与帮助，进度停止，关闭后不自动继续，主动继续后到位。
- 减弱动态下真实动作端点、面板终态与焦点恢复正确。
- 返回封面释放场景，浏览器后退重新进入单一宿主，前进再次释放。

整个互动切展/重试过程核对原 Canvas 和 renderer，实际后端为 WebGPU；实际运行包为
`kimi-typewriter@2` 与 `reventon-workbench@2`，不只检查 DOM 名称。封面退出前跟踪到
286 个 geometry、66 个 material、83 个 texture 均收到释放事件；该计数只覆盖被跟踪的
模型资源，不是整个 GPU 字节统计或全资源泄漏证明。重新进入封面后的互动创建新宿主
属于预期行为，互动内部切展不创建新宿主。

此报告的 elapsedMs 是完整测试步骤耗时，不能当作冷加载、帧率或退出延迟。故障注入与
延迟只在隔离浏览器请求上执行，模型/成功元数据来自真实本地服务，无数据库写入。
真实设备丢失/恢复、每项动效录屏审查、统一性能目标及用户最终视觉确认仍未整体完成；
默认入口未晋级。管理端节点已同步 `main / 2745fad`。
