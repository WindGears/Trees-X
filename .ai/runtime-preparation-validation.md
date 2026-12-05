# 加载准备与失败恢复（2026-12-04）

## 已确认问题与独立修补

加载失败会清理场景和 coordinator 错误，但宿主 finally 的舞台更新与后续 invalidate
仍可能重新启动时钟。活动门控与 requestFrame 现在都检查 store 的 error 状态；
错误期间保持停止，显式重试才重新加载，真实首帧仍是交互开放条件。

另一个问题位于带自定义 context 的 MRT 预热。Three r185 的 RenderObject 动态缓存
包含 renderer.contextNode 的 id/version；原 prepare 新建合并 context，真实
PassNode.updateBefore 再建另一份，导致预热结果与绘制身份不同。
受检桥接现在复用或初始化 PassNode 自己的 _contextNodeCache，按 pass version
重建，surface 与 beauty 独立，成功、失败与取消仍恢复外部 renderer 状态。
这个条件主要影响有阴影绑定的 pass，不能解释默认打字机的全部重复编译。

## 未采用的全管线预编译实验

`shaderPreparation=staged` 仍是本机未提交实验，不随本次独立修补发布。
它尝试在停止的唯一绘制时钟和加载租约内，准备接触阴影、原生环境及组合管线。
PMREM 必须实际生成纹理；仅截获其绘制会缓存空环境，因此不能放开未知 Mesh 守卫。

以下两次在后台 Edge、1440×1000、真实 WebGPU 与真实本机 API 中串行运行，
未与完整 check 并行；单次带探针功能观测，不是多轮冷启动基准或画质晋级证据。

| 观测                     |  普通入口 | 完整预编译实验 |
| ------------------------ | --------: | -------------: |
| DOM 首次报告 ready       |  8613.4ms |      43322.9ms |
| 封面实际移除             | 20897.3ms |      56189.2ms |
| 500ms 定时器首次观察增强 | 31228.0ms |      43328.0ms |
| 最大 JS 长任务           |    9363ms |         6858ms |
| ready 后最大 JS 长任务   |    9363ms |            0ms |
| 原生同步管线创建调用     |      1742 |            876 |
| 原生异步管线创建调用     |         0 |           1108 |

实验把等待移到加载期，并未消除总开销；长任务仍在，封面等待明显退步，保持不晋级。
原生调用数量不是 GPU 实际编译次数，queue.onSubmittedWorkDone 仅是已提交前缀完成，
不等于呈现时刻。封面移除延后与 GPU 队列等待有相关观测，根因尚未完全证明；
不能简单归咎于 GSAP 时长，也不能把同步调用减少写成优化通过。

原始忽略材料位于 artifacts/system-integration/shader-preparation/：
baseline-final-observation.json、native-prime-observation.json 及对应截图。
探针只保留前 512 条详细事件，后段仅有总计，不足以归因后续每一次同步调用。

## 本次修补验收

聚焦测试已验证失败后的迟到 invalidate、活动切换与显式重试；上下文测试调用
真正的 PassNode.updateBefore，核对预热与绘制身份、版本切换及状态恢复。
`npm run check` 通过：当前工作区 173 个测试文件、1175 项单测，136 个 Vue
组件均不超过 300 行；分项工具 49 + 23 + 36 + 14 项通过。生产构建通过。
日志为 artifacts/system-integration/check-runtime-fixes.log 与 build-runtime-fixes.log。
检查包含本机未提交实验，不能将其整体计数当作本次提交新增测试数。

`node scripts/workbench-load-failure-check.mjs` 在隔离生产预览 5184 后台运行，
读取真实 API／模型，仅注入一次 compileAsync 拒绝。报告 passed=true、errors=[]：
失败后保持不可操作、绘制调用为零；真实元素隐藏再显示也不增加绘制；显式重新加载
恢复真实 WebGPU／打字机 root，同一个 Canvas 和 renderer，只有一个活动 Canvas。
这是失败恢复功能检查，不测量启动时间或帧率。

重构建后以 SYSTEM_START=car 运行 system-foundation-check.mjs 通过：真实 WebGPU
汽车、65% 双门和 43% 部件分离、1280／1440／1920 三尺寸，以及真实管理员概览
和六项已保存资产体检均正常。此 direct-car 模式没有执行钢琴；不得引用旧版通用
checks 文本宣称本轮又测了三件。报告位于 artifacts/system-integration/browser-car-direct/。
第一阶段加载性能仍未通过；第二阶段不据此提前宣称完成。

## 后续定位：嵌套缓存与准备编号

安装的 Three r185 中，空闲 renderer._callDepth 是 -1，顶层绘制是 0；不能把顶层
一律当作 1。compileAsync 查询 RenderContext 时省略深度，嵌套绘制则将深度计入
缓存。深度又影响 RenderObject 和 TSL builder 的缓存，故只编译顶层不能预热全部
嵌套 MRT／反射变体。实验按最终图发现依赖及深度，不硬编码所有场景 pass 的层级。

另一个冷启动问题来自 NodeFrame：新 RENDER 节点的更新标记默认是 0；compileAsync
在逐对象更新前恢复 renderId，空闲时恢复为 0，于是跳过 RTT 的 updateBefore。
独立负数准备编号可避免跳过，且不会令真实非负编号的首帧误以为已经产出纹理。
准备 scope 恢复全部时钟与对象引用，不提交反射历史。

每个任务使用不同 frameId 又会重复准备 FRAME 通道。共享 frameGroup 后，同一图
保持同一准备帧、每项使用独立 renderId；真实 NodeFrame 单测验证两种语义及真实
首帧的再次更新。以下仍是后台单次带探针功能观测，未晋级默认：

| 实验           | DOM ready |   封面移除 | 最长 JS 任务 | 原生同步／异步创建调用 |
| -------------- | --------: | ---------: | -----------: | ---------------------: |
| 独立负帧编号   | 99711.9ms | 100437.5ms |         89ms |               25／3297 |
| 同图共享准备帧 | 31670.9ms |  32136.3ms |         80ms |               25／1117 |

后一组队列前缀完成为 32155.0ms。它证实长任务被拆开、重复工作减少，但总等待仍未
明显优于旧入口的完整增强，不能将其当作整体加载验收通过。原始记录为
negative-frame-observation.json 与 grouped-frame-observation.json，位于前述忽略目录。

## 首帧状态计量修正与实机复验（2026-12-05）

旧 store.ready 由 JS 绘制通知触发，只代表提交返回。新的独立首帧门控同步捕获
当前原生 GPUQueue 的已提交前缀，保持租约并停止重复绘制；完成后核对商品代次、
配置 revision、signal、controller 和 renderer 身份才开放交互。WebGL 保留原行为。
切展与卸载不会提前释放不可取消的队列任务，迟到结果不能重启新场景。

这会推迟 ready 及 900ms 延后增强计时；新旧 ready 数值不可直接包装成提速收益。
队列完成仍不是浏览器实际呈现时刻。单测覆盖 pending、重复通知、失败重试、
隐藏唤醒、迟到选择和租约释放。45 项首帧／DDGI 聚焦测试通过；真实 DDGI singleton、
迟到 tick 和物理释放断言继续保留，旧夹具补齐真实初始化与队列契约。

后台生产浏览器真实三件顺序流程 passed=true、errors=[]，核对同一 WebGPU renderer、
单 Canvas、打字机 37.4%／真实拖动暂停、钢琴 44.4%、汽车 65% 双门＋43% 分离，
以及三种桌面尺寸、真实 MySQL 管理概览和六项已保存资产体检。
`workbench-load-failure-check.mjs` 复验同样通过：失败与重新显示舞台均零绘制，
重试后实际打字机恢复，Canvas／renderer 身份保持。证据位于
artifacts/system-integration/first-frame-fence-joint.log、browser/report.json、
first-frame-fence-browser.log 与 load-failure/report.json。

本轮完整 check 通过快照为 177 文件／1285 单测、136 个 Vue 文件均不超过 300 行，
分项工具 49＋23＋36＋14 通过，构建通过；该工作区快照包含尚未发布的编译实验。

新的同构建对照还验证逐对象构建无明显收益：普通 staged 的 GPU 前缀 ready 为
32424.8ms、最长任务 86ms；staged-objects 为 32125.1ms、最长任务 92ms。
两者都创建 25 次同步／1117 次异步原生管线，均无页面或控制台错误。
差值不足以构成可采用的提速结论，该分支不晋级。原始记录保存为
object-build-comparison-complete.json，位于前述忽略目录。
