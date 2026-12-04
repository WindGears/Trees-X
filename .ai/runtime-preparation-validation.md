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
