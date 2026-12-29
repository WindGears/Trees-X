---
name: Trees X 三维商品展示与交互系统
description: 默认全幅展位、可扩展展品库与统一后台；沿用既有暗色视觉体系，历史规范保留在附录。
colors:
  museum-bg: '#111214'
  museum-panel: '#202124'
  museum-ink: '#f1efea'
  museum-muted: '#b5b3ad'
  museum-accent: '#d9be83'
  museum-line: '#ffffff24'
  museum-control-surface: '#202124f2'
  museum-progress-rest: '#ffffff3b'
  admin-nav: '#161719'
  admin-card: '#18191b'
  admin-line: '#ffffff20'
  admin-dialog-shade: '#0009'
  admin-attention: '#f1b7a1'
typography:
  museum-display:
    fontFamily: 'Manrope, Noto Sans SC, sans-serif'
    fontSize: '30px'
    fontWeight: 550
    lineHeight: 1.3
    letterSpacing: '-0.03em'
  museum-library-title:
    fontSize: '34px'
    fontWeight: 550
    letterSpacing: '-0.03em'
  museum-card-title:
    fontSize: '20px'
    fontWeight: 550
    lineHeight: 1.5
  museum-body:
    fontFamily: 'Manrope, Noto Sans SC, sans-serif'
    fontSize: '15px'
  museum-control:
    fontSize: '14px'
  museum-label:
    fontSize: '12px'
  museum-progress-label:
    fontSize: '12px'
    lineHeight: '18px'
  admin-heading:
    fontFamily: 'Manrope, Noto Sans SC Display, Microsoft YaHei, sans-serif'
    fontSize: '22px'
  admin-body:
    fontFamily: 'Manrope, Noto Sans SC Display, Microsoft YaHei, sans-serif'
    fontSize: '15px'
    lineHeight: 1.7
  admin-cover-fallback:
    fontSize: '13px'
  admin-metric:
    fontSize: '36px'
    lineHeight: 1.5
rounded:
  museum-progress-track: '2px'
  museum-progress-input: '6px'
  admin-image: '8px'
  museum-control: '10px'
  museum-card: '12px'
  museum-panel: '16px'
spacing:
  museum-card-gap: '24px'
  museum-panel-inset: '22px'
  admin-column-gap: '28px'
  admin-card-inset: '18px'
  museum-progress-gap: '16px'
  admin-overview-gap: '40px'
components:
  museum-progress-panel:
    backgroundColor: '{colors.museum-control-surface}'
    textColor: '{colors.museum-ink}'
    rounded: '{rounded.museum-panel}'
    padding: '10px 6px 6px'
  museum-progress-input:
    backgroundColor: 'transparent'
    textColor: '{colors.museum-accent}'
    rounded: '{rounded.museum-progress-input}'
    height: '28px'
    width: '100%'
  admin-health-item:
    textColor: '{colors.museum-ink}'
    rounded: '{rounded.museum-control}'
    padding: '14px'
  admin-field:
    backgroundColor: '{colors.museum-panel}'
    textColor: '{colors.museum-ink}'
    typography: '{typography.admin-body}'
    rounded: '{rounded.museum-control}'
    padding: '9px 12px'
  admin-global-nav:
    backgroundColor: '{colors.admin-nav}'
    width: '168px'
    padding: '28px 12px'
  admin-section-nav:
    width: '156px'
  admin-directory-card:
    backgroundColor: '{colors.admin-card}'
    textColor: '{colors.museum-ink}'
    rounded: '{rounded.museum-panel}'
    padding: '18px'
    width: '256px'
  admin-confirm:
    backgroundColor: '{colors.museum-panel}'
    textColor: '{colors.museum-ink}'
    rounded: '{rounded.museum-panel}'
    width: '460px'
    padding: '28px'
  museum-primary:
    backgroundColor: '{colors.museum-accent}'
    textColor: '#1c1912'
    rounded: '{rounded.museum-control}'
    padding: '0 20px'
    height: '44px'
  museum-ghost:
    backgroundColor: 'transparent'
    textColor: '{colors.museum-ink}'
    rounded: '{rounded.museum-control}'
    height: '40px'
---

# Design System: Trees X 三维商品展示与交互系统

## 三角钢琴的部件观察（2026-12-29）

桌面部件面板按总成和音名筛选，显示匹配数及总数。单件和传动共用金色选中态，查看单个音时保留本键附近的横档和导钉。点「试按本键」后可拖转和缩放。系统减弱动态时，同一位置改为「切换击弦位置」。控制右踏板时，按钮随当前姿态显示「踩下右踏板」或「松开右踏板」。

原琴壳的漆面与脚轮保留反射。新做的木杆、毡垫与金属轴用不同的表面粗糙度区分。剖切移开高音一侧的围板，侧面机位同时兼顾整琴的键面和剖切的机芯。平铺按功能并排，采用统一比例。

## Overview

**Creative North Star: "以展品为中心的可扩展机械探索馆"**

本段记录已落地的默认界面：全幅展位承托一个真实展品，目录以独立展品库展开，观察工具按需出现。石墨暗底、暖白文字与少量黄铜状态色使界面服务结构探索；品牌定位为「三维商品展示与交互系统」，视觉仍延续以展品为中心的机械探索馆。

现行入口为 `/` 和普通商品参数入口，`?gallery=next` 作为兼容别名进入后被规范化；静态原型仍为 `?galleryPrototype=1`。2026-12-06 至 2026-12-07 已落地五阶段收束：Stage 1 界面与交互修复（[.ai/stage1-validation.md](.ai/stage1-validation.md)）、Stage 2 差异化展品舞台与浮层组件（[.ai/stage2-validation.md](.ai/stage2-validation.md)）、Stage 3 中文解说与帮助「展示说明」收口/管理端分页与 `0.1%` 预览滑轨/平板（`<= 1024px`）及移动端（`<= 768px`）响应式布局（[.ai/stage3-validation.md](.ai/stage3-validation.md)），以及 Stage 4 `calloutOverlay.ts` 对 `.museum-mood-bar`/`.museum-paint-bar` 的引线避障、展示封面刷新与统一实测验收（[.ai/stage4-validation.md](.ai/stage4-validation.md)），阶段记录见 [.ai/system-completion-plan.md](.ai/system-completion-plan.md)。下方历史附录按各自日期阅读，旧侧栏布局不约束当前展厅。

统一后台 `/admin` 延续同一暗色体系，用实色表单、分组导航、明确的保存状态与静态目录效果承托维护工作。登录后先显示真实展品及探索概览，编辑页补充已保存版本的配置与资产体检。三维材质、房间、灯光和增强编译继续按各自既有规范与证据边界管理；本批没有重做场景或渲染管线。

**Key Characteristics:**

- 展品占据全幅舞台，目录不常驻侧栏。
- 搜索、分类与当前展位标记支撑目录扩展。
- 操作、结构状态与辅助工具在同一展位可见。
- 阶段里程碑与连续进度并列，动作进度和暂停原因来自真实会话。
- 动效可中断，减弱动态直接到达稳定状态。
- 后台以实色表单、草稿状态和静态目录效果服务维护。
- 统计及体检明确显示真实空状态、错误和证据不足。

## Colors

### Primary

黄铜色 `museum-accent` 用于开始互动、选中动作、当前展位和键盘焦点，不表示真实商品材质或商业身份。

### Neutral

石墨底色 `museum-bg` 区分展位外壳和展品库；`museum-panel` 承托操作条与条件面板。暖白 `museum-ink` 用于标题和操作，`museum-muted` 用于说明。细线 `museum-line` 提供边界，不用大面积阴影替代分组。

后台复用上述暖白、温灰和黄铜。`admin-nav` 区分全局管理导航，`admin-card` 承托静态目录效果，`admin-line` 沿用后台细边界；`admin-dialog-shade` 只遮罩异步确认的背景。表单字段使用实色 `museum-panel`。`museum-control-surface` 承托进度与里程碑，`museum-progress-rest` 表示滑轨尚未经过的部分；已完成滑轨与数值复用黄铜。`admin-attention` 只标记体检缺失或需要修正的状态，并同时保留文字。

**The 状态可读 Rule.** 选中同时提供文字或语义状态；舞台上的输入与动作状态使用暗色承托，避免直接叠在高光上。

## Typography

字体由 Manrope 与 Noto Sans SC 承担；展位标题、展品库标题、卡片标题、正文和辅助文字分别使用 frontmatter 中的尺度。面板标题为 21px，说明行高 1.75；操作区使用 14px，标题保持简短中文身份。卡片标题允许长名称换行，简介最多显示两行。

后台中文实际使用本地 `Noto Sans SC Display`，并保留 Microsoft YaHei 回退；不将访客原有 `Noto Sans SC` 命名替换为后台字体名。后台正文、分区／预览／确认标题及封面缺图说明分别使用 `admin-body`、`admin-heading`、`admin-cover-fallback`；目录名称复用 20px 卡片标题尺度。

连续进度标题与输出复用 `museum-progress-label`，百分比使用等宽数字；后台概览的大数值使用 `admin-metric`，同样启用等宽数字，标签保持 14px。商品事实以 12px、1.7 行高显示在名称与说明之后，能力标签可换行。

## Layout

桌面汽车展位将车漆色板置于左下，双进度区居中，观察工具靠右，三组控件各自保留点击区域。主引线按可见性和遮挡情况从 9 个候选中选取。部件面板首批展示 20 项，可按 6 组筛选或直接搜索全部 40 项，包括子层名称。筛选结果同时显示命中数和总数。隔离时隐藏整车引线，部件面板以两列按钮列出各层，悬停模型时显示命中层名称。点「完整总成」恢复本组，点「放回整车」显示其余模型。

当前默认界面为桌面优先的单展位，舞台铺满 `100dvh`；顶部导航高 64px，中央切展器与右侧管理后台、展品库入口分工。标题距左 32px、距顶 96px；底部动作条居中，观察工具靠右。没有常驻左目录。

检查面板仅按需出现，桌面端宽 304px（1360px 及以下为 280px），`<= 768px` 转为底部 `0.56dvh` 抽屉面板。展品库在独立全屏表面滚动，默认三列，1700px 起四列，平板 `<= 1024px` 两列、移动端 `<= 768px` 单列，卡片间距 24px，封面比例 4:3。`<= 1024px` 平板端将工具栏置于右下、氛围条置于左下并将控制面板与车漆条逐层抬高，兼容状态条移至右上，同时在 WebGL 浅背景同步深灰墨色标题。本次 Stage 3 已完成 1440、900 与 390 三视口实机布局验证（见 [.ai/stage3-validation.md](.ai/stage3-validation.md)）。

连续操作面板距底 28px，居中并限制在视口宽减 32px 内；最小宽取 420px 与该可用宽的较小值。进度区用 `repeat(auto-fit, minmax(160px, 1fr))` 和 `museum-progress-gap` 排列，汽车两项动作各有独立标签、滑轨和数值。状态、滑轨、阶段按钮在同一面板内分组，不新增常驻侧栏。汽车停靠点依次为整车、外板、灯组、轮组、动力和座舱。隔离多层总成后，同一行改为本组在整车动作中的区间和两个方向的播放按钮。

后台顶部保留 64px 区域，全局管理导航与编辑分区导航分开。大于 1360px 时编辑器为「分区导航／弹性表单／静态目录卡」三列，宽度取 frontmatter 的后台组件定义，列间距取 `admin-column-gap`。1360px 及以下隐藏右侧目录卡，在基本信息中显示原有行内封面；这是既有桌面收缩规则。

后台概览使用四列指标，列间距 24px，以细线而非嵌套卡片分隔；排行区按 1.35:1 分两列，间隔取 `admin-overview-gap`。资产体检位于编辑表单之后，顶端留 32px、内边距 28px 并以边线分组；六项检查按两列、12px 行距与 24px 列距排列，可展开查看依据。

后台三维预览固定在顶部 64px、左侧 168px 之外的剩余视口，外壳为纵向 flex。预览标题和取景栏保留自然高度，原工作台以 `flex: 1 1 0; height: auto; min-height: 0` 使用剩余高度，避免将原工作台整页高度叠加到头部下方。它替换编辑器，复用原 WorkbenchStage 的单 Canvas／renderer。

**The 展位优先 Rule.** 扩展目录数量通过展品库容纳，不重新挤入常驻侧栏；该规则只约束本候选表面。

## Elevation & Depth

界面以明暗表面和细边框分层，操作条与检查面板使用半透明暗底和 16px 背景模糊。标题上方渐隐遮罩帮助文字衔接真实场景。三维空间感来自实际模型与房间；不把本次 UI 记录当作墙面、地台或模型画质重新认可。

后台表单与目录效果使用不透明表面；确认框居中，背景遮罩使用 `admin-dialog-shade`。不把访客舞台的玻璃效果迁入后台字段。

## Shapes

控件、目录卡和浮层分别使用 10、12、16px 圆角。当前展位标记与辅助状态承托为 6px 圆角。部件外观色样为圆形；其形状只用于选择已有外观能力。

后台控件复用控件圆角，目录卡、采集栏和确认框复用面板圆角；目录缩略图单独使用 `admin-image`。

## Components

### Buttons

主按钮为黄铜底与深色字，最小高度 44px；普通工具最小高度 40px。键盘焦点为 2px 黄铜描边，偏移 4px；禁用态降低透明度并禁用操作。按压缩放至 0.98，90ms；颜色与普通状态反馈 140ms。

### Navigation

顶部快速切展使用可搜索浮层（封面态切换预览，互动态切换三维）；完整目录「展品库」采用 Option A 单击直入三维展示，进入加载时封面无缝垫底直至三维宿主挂载。库关闭回到触发入口焦点，当前展品以文字标记和边框共同提示。帮助使用独立对话框。右下角观察工具包含部件、外观、视角、「展台自转」及更多操作（遵循减弱动态）。

「管理后台」为顶栏的克制文字链接，后台提供「打开商品展厅」返回入口；两个入口沿用同一焦点与文字层级，不新增促销式主按钮。

### Cards / Containers

展品卡显示实机渲染截图、分类、名称和说明，缺图显示名称回退；悬停或键盘聚焦时图片缩放至 1.015，160ms。封面不是实物照片。检查面板按部件、外观、视角或更多操作切换；关闭工具保留展品状态。

### Inputs / Fields

搜索框与分类选择器高 44px，暗底、细边框及暖白输入文字。无结果可清除筛选，读取失败提供重试；没有数据不展示虚构展品。

### Admin Editing and Confirmation

后台顶部保留「预览当前配置」「保存修改」及更多操作。左侧七个编辑分区按商品资料、展示内容、高级设置组织，采用 `v-if` 按需挂载且热点列表每页 20 条分页并支持搜索、分组及引线筛选；选中项以黄铜文字、暗黄铜底和 `aria-current` 同时表达。预览面板新增 `0.1%` 步进连续进度滑轨；字段最小高度 42px、普通按钮最小高度 40px、主按钮最小高度 44px；输入失效、未保存和处理状态继续来自真实草稿与请求。`<= 1024px` 与 `<= 768px` 将后台侧栏与分区导航转为横向可滚条、表格包以横向滚动容器，并将概览与分类管理的所有破坏性或丢弃确认统一使用 Reka 确认框。

右侧目录效果为静态 DOM，读取当前草稿的封面、分类、名称、简介和上下架状态，封面保持 4:3；没有额外三维预览。缺图、加载失败与未填写文本使用明确回退。

离开编辑、重新读取与未应用 JSON 操作使用异步确认框。只有明确接受才执行丢弃；「保留编辑」或 Escape 取消并保留草稿，关闭后回到仍存在的触发控件。切出高级 JSON 时仅丢弃未应用的 JSON，已编辑表单继续保留。相机采集回填后回到镜头分区，并滚动、聚焦对应采集按钮；提示明确说明尚未保存到数据库。

后台按钮颜色反馈 140ms，按下缩放 0.98、90ms；减弱动态关闭过渡及缩放。已有表面切换仍由原 GSAP owner 管理，没有新增时钟或渲染器。

### Structure Controls and Motion

底部将里程碑与原生连续滑轨放在同一操作面板：打字机为整机／分层／平铺，钢琴为八章，汽车双门开合及部件分离各有独立滑轨。滑轨 0%–100%、步长 0.1%，输出固定一位小数，不通过 `aria-live` 逐帧播报；标签、原生键盘操作和 `aria-valuetext` 保留。输入高取 `museum-progress-input`，细轨高 3px、圆角取 `museum-progress-track`，圆形滑块为 12px；滑轨焦点为 2px 黄铜描边、偏移 2px，禁用透明度 0.4。

拖动前暂停当前播放，seek 直接送入原动作会话，以 `0.002` 容差匹配章节进度且不误触发暂停态；阶段按钮与汽车「观察座舱」分别定位具名状态或自动开门进入座舱。暂停／继续按钮空闲时折叠隐藏；显示进度与播放状态来自实际会话，只有真实播放被中断时才显示暂停提示及「继续」。身份区在选中部件、打开检查面板或展开结构时平滑收起为 `22px` 标题，引线标注自动避让全部 `.museum-*` HUD 区域。

GSAP 管理表面补间：展品库 260/180ms、位移 16px；检查面板 280/180ms、位移 24px；封面 180ms 淡入淡出；普通柔和浮层 220/160ms。取消旧补间后从当前状态续接，退出元素不可交互，卸载释放自有补间。减弱动态或文档隐藏时直接完成。以上是已实现参数，不表示完整计划中的所有动效均已验收。

### Facts, Overview and Asset Health

前台商品事实与能力作为身份区的辅助信息；缺少证据时显示暂不可用，不填入推断参数。后台概览以真实计数、排行及明确空状态组成，说明累计操作不等同独立访客。刷新、失败与重试沿用现有请求状态。

资产体检使用可展开的原生 `details`，默认展示名称与文字状态：已核验、缺失、需要修正、暂不可核验、证据不足。检查范围明确为已保存版本，有未保存修改时提示保存后重新检查。体检通过不能替代实际取景、运动或画质预览；资源体积注明清单大小，不表示显存占用。

### Loading Stages

加载遮罩保留全幅封面并展示读取配置、读取资源、解析模型与贴图、准备场景四段；加载卡片宽度为 `min(560px, calc(100vw - 32px))`，内部四列细轨占满 `100%` 卡片宽度、间距 12px，轨高 3px、圆角复用 `museum-progress-track`，标签 12px；当前段用黄铜及 `aria-current="step"`，已完成段用温灰。状态跟随实际加载事件，不制造总体百分比；读取与解析可能交叠，基础首帧阶段也不代替增强编译状态。

## Do's and Don'ts

### Do:

- **Do** 让真实展品、当前结构和可用操作成为主要信息。
- **Do** 使用实机渲染截图并明确区分目录夹具与实际上架数据。
- **Do** 保留加载、失败、无结果与键盘焦点反馈。
- **Do** 区分阶段工程通过、实机流程通过与用户画质认可。
- **Do** 保留后台草稿与显式丢弃确认，让取景回填回到对应字段。
- **Do** 让结构数值、暂停来源、统计和体检状态来自真实运行数据。

### Don't:

- **Don't** 把旧入口的左侧目录套用到当前全幅展厅。
- **Don't** 把默认入口转正、静态原型或历史桌面证据称为移动通过、画质通过或整套完成。
- **Don't** 将目录数量夹具、截图或首帧记录写成真实商品规模、显示帧率或画质分数。
- **Don't** 为后台概览、体检或静态目录卡创建三维 Canvas。
- **Don't** 把阶段指示写成虚构加载百分比，或将独立语义部件数写成制造零件数。

# 历史与既有入口附录

以下原有规范按各自日期、查询参数和入口阅读，保留渲染参数与曾经确认的视觉事实。这里的「当前」「默认」是相应阶段记录的用语；候选 `gallery=next` 的现状以上方规范为准，默认路由未因本次文档更新而改变。

---

## 汽车wrap方向与侧面补光（2026-11-02）

用户选择r17 wrap作为反射美术方向，原亮银#b7bcc3、metalness1、roughness0.19、
clearcoat0保持。r18 wrap-wide独立候选仅将fill宽度5.6延至7.4，中心z=2改1.1，
高度1、强度7.68不变，保留前端覆盖并补足后段。发光面积增加32.14%，非同能量
比较。普通入口不变，完整画质仍未通过；见.ai/reventon-wrap-wide-validation.md。

name: Trees X 三维商品工作台
description: 访客采用方案 C 毛玻璃漂浮工作台；实时 WebGPU 打字机增加明亮与暖夜原位切换、虚化酒吧背景与岩板地台，其他入口保留既有配色。
scope: 下列 colors/typography/rounded 是共享基础样式；visitorColors/visitorTypography/visitorRounded 仅覆盖 wb-floating。
visitorColors:
wb-bg: '#e7e9e5'
wb-foreground: '#29332e'
wb-panel: 'rgb(248 250 246 / 88%)'
wb-line: 'rgb(66 80 70 / 15%)'
wb-muted: '#5d675f'
wb-accent: '#3e5c4b'
wb-label: '#4e5d52'
wb-field: 'rgb(255 255 252 / 65%)'
wb-placeholder: '#727c74'
wb-focus: '#365a43'
wb-glass: 'rgb(248 250 246 / 76%)'
wb-glass-border: 'rgb(255 255 255 / 80%)'
stage-ground: '#d8dcd5'
selected-background: '#e1e9df'
selected-border: '#aabbab'
studioColors:
dark-background-middle-fog: '#241c17'
dark-sky-top: '#33261e'
dark-sky-bottom: '#191511'
dark-floor: '#241d17'
dark-pedestal: '#44392f'
dark-title: '#f1f3ee'
dark-description-label-line: '#c0c9c0'
dark-input-hint: '#c7cec4'
dark-anchor: '#d2dfcf'
dark-selected-line: '#edf4e8'
historicalGreenStudioColors:
dark-background-middle-fog: '#333f39'
dark-sky-top: '#505c55'
dark-sky-bottom: '#242e29'
dark-floor: '#2e3832'
dark-pedestal: '#3f4944'
dark-title: '#f1f3ee'
dark-description-label-line: '#c0c9c0'
dark-input-hint: '#c7cec4'
dark-anchor: '#d2dfcf'
dark-selected-line: '#edf4e8'
visitorTypography:
display-desktop: 'clamp(34px, 2.6vw, 44px) / 1.25 / 500'
display-mobile: '29px / 1.25 / 500'
brand-desktop: '22px'
brand-mobile: '21px'
panel-heading-desktop: '20px / 1.4 / 500'
panel-heading-mobile: '18px'
body: '14px / 1.8'
auxiliary: '12px'
visitorRounded:
rail-panel: '24px'
primary-dock: '18px'
camera-dock: '16px'
control: '12px'
field: '10px'
hotspot: '8px'
colors:
wb-accent: '#bed4ef'
wb-accent-hover: '#d1e2f5'
wb-accent-ink: '#101923'
wb-focus: '#d1e5ff'
wb-bg: '#101720'
wb-stage: '#151c25'
wb-stage-warm: '#f7f5ef'
wb-stage-warm-ink: '#31392f'
wb-stage-warm-muted: '#626b5e'
wb-panel: '#131d29'
wb-foreground: '#f0f4fa'
wb-muted: '#abbacb'
wb-line: '#304052'
wb-button: '#1d2b3c'
wb-button-hover: '#2b3d51'
wb-field: '#172330'
wb-label: '#bccce0'
wb-tool-line: '#405369'
wb-toolbar: '#111d2bea'
wb-search-line: '#52708f'
wb-placeholder: '#aebed0'
wb-scrollbar: '#526a85'
wb-swatch-line: '#7890ac'
wb-status: '#151c25f5'
wb-hotspot: '#111b28d9'
wb-hotspot-line: '#7990ac'
ad-error-text: '#ffd0c5'
ad-error-bg: '#302421'
ad-error-line: '#82635b'
ad-listed: '#bfdcce'
typography:
ad-heading:
fontFamily: 'Manrope, Noto Sans SC Display, sans-serif'
fontSize: '28px'
fontWeight: 500
lineHeight: 1.3
letterSpacing: '-0.02em'
ad-heading-mobile:
fontSize: '24px'
fontWeight: 500
lineHeight: 1.3
ad-code:
fontFamily: 'Consolas, Courier New, monospace'
fontSize: '13px'
lineHeight: 1.7
wb-display:
fontFamily: 'Manrope, Noto Sans SC Display, sans-serif'
fontSize: '36px'
fontWeight: 500
lineHeight: 1.3
letterSpacing: '-0.025em'
wb-display-mobile:
fontSize: '27px'
fontWeight: 500
lineHeight: 1.3
letterSpacing: '-0.025em'
wb-brand:
fontSize: '23px'
fontWeight: 600
letterSpacing: '-0.03em'
wb-brand-mobile:
fontSize: '20px'
fontWeight: 600
letterSpacing: '-0.03em'
wb-panel-heading:
fontSize: '22px'
fontWeight: 500
wb-panel-heading-mobile:
fontSize: '19px'
fontWeight: 500
wb-status-heading:
fontSize: '25px'
fontWeight: 500
wb-section-heading:
fontSize: '16px'
fontWeight: 500
lineHeight: 1.7
wb-catalog-title:
fontSize: '17px'
fontWeight: 500
wb-body:
fontFamily: 'Manrope, Noto Sans SC Display, sans-serif'
fontSize: '14px'
lineHeight: 1.85
wb-content-body:
fontSize: '15px'
lineHeight: 1.7
wb-catalog-body:
fontSize: '13px'
lineHeight: 1.75
wb-label:
fontSize: '12px'
rounded:
wb-flat: '0px'
wb-label: '3px'
wb-hotspot: '4px'
wb-field: '6px'
wb-control: '7px'
wb-toolbar: '10px'
wb-circle: '50%'
spacing:
wb-icon-gap: '8px'
wb-list-gap: '10px'
wb-copy-gap: '12px'
wb-section: '24px'
wb-panel-header-gap: '30px'
wb-header-edge: '32px'
components:
wb-button:
backgroundColor: '{colors.wb-button}'
textColor: '{colors.wb-foreground}'
rounded: '{rounded.wb-control}'
padding: '9px 13px'
wb-button-hover:
backgroundColor: '{colors.wb-button-hover}'
wb-button-selected:
backgroundColor: '{colors.wb-accent}'
textColor: '{colors.wb-accent-ink}'
rounded: '{rounded.wb-control}'
padding: '9px 13px'
wb-button-selected-hover:
backgroundColor: '{colors.wb-accent-hover}'
textColor: '{colors.wb-accent-ink}'
wb-button-ghost:
backgroundColor: 'transparent'
textColor: '{colors.wb-foreground}'
rounded: '{rounded.wb-control}'
padding: '9px 17px'
wb-field:
backgroundColor: '{colors.wb-field}'
textColor: '{colors.wb-foreground}'
rounded: '{rounded.wb-field}'
padding: '9px 10px'
wb-search:
backgroundColor: 'transparent'
textColor: '{colors.wb-foreground}'
padding: '9px 10px 9px 0'
wb-toolbar:
backgroundColor: '{colors.wb-toolbar}'
rounded: '{rounded.wb-toolbar}'
padding: '5px'
wb-panel:
backgroundColor: '{colors.wb-panel}'
textColor: '{colors.wb-foreground}'
padding: '26px 23px'
wb-catalog-row:
backgroundColor: 'transparent'
textColor: '{colors.wb-foreground}'
rounded: '{rounded.wb-flat}'
padding: '21px 10px'
wb-sample-label:
backgroundColor: 'transparent'
textColor: '{colors.wb-label}'
rounded: '{rounded.wb-label}'
padding: '4px 8px'
wb-hotspot:
backgroundColor: '{colors.wb-hotspot}'
textColor: '{colors.wb-foreground}'
rounded: '{rounded.wb-hotspot}'
padding: '5px 10px'
---

# Design System: Trees X 三维商品工作台

## WebGPU 答辩展位

汽车保留 R18 冷白棚与亮银基准。打字机和钢琴沿用弧形墙脚、平滑石墨墙、同一组石材和中性面光。打字机的矮台铺设同款石材并保留商品倒影。钢琴直接落地，降低环境镜面亮度以保留琴键、木色与透明剖切的区分。房间边界按展品尺度调整，俯视和平铺时让开视线。展厅内的工具继续使用浅色玻璃，浮在深色舞台上的标题和说明使用浅色文字。

## 亮银加宽补光样片 r17（2026-11-02）

`carStudioFinish=wrap`：fill为5.6×1，位置[5.65,3.05,2]、目标[1,0,2]，
强度/辐射7.68；相对r16保持面积×辐射，其他灯光与原亮银不变。
斜前侧板的反射更清楚，正侧下门板略暗；保留独立同尺寸环境和默认入口。
技术验证及局限见 `.ai/reventon-wrap-room-validation.md`，用户观感仍待确认。

## 亮银环境反射样片 r16（2026-11-02）

`carStudioFinish=bounce` 保留原亮银参数与 r14 房间，仅将 fill 调为斜向地面的
3.36×1 软箱，位置 [5.65,3.05,-0.2]、目标 [1,0,-0.2]、强度/辐射 12.8。
使用独立同尺寸 Cycles 环境，不增加实时反射预算。侧面高光更连续，默认斜前
视角仍偏暗；本版仅供对照，不修改正式入口。详见 `.ai/reventon-bounce-room-validation.md`。

## 汽车亮橙与亮银选择（2026-11-01）

亮橙为用户选定的精修主方向。冷白棚候选在外观面板提供“亮橙、亮银金属、
缎光金属灰、哑光灰”，亮银采用 #b7bcc3、metalness 1、roughness 0.19，
不叠加清漆；表现抛光装甲金属而非原厂颜色复刻。方案复用已有按钮、色样、
选中勾和键盘焦点，既有普通配色保留。“恢复初始外观”返回入口材质参数，
避免用原数据库灰银名称描述橙色候选。移动端操作面板高于场景调试覆盖层。

切换不移动镜头，不复原开门/分离，不增加动画、贴图或渲染pass。实际能力
确认前禁用；其他商品、普通入口及管理员保存配置不变。视觉总体仍待验收。

## 汽车漆面显式对照（2026-10-30）

冷白棚使用 `carStudioPaint=graphite|metallic|matte|orange` 进行同灯光、同曝光、
同相机材质研究。依次为旧深灰、缎光金属灰、原厂风格哑光灰、亮橙演绎；
不将艺术颜色标为原厂色卡，不把普通 Physical 参数近似宣称为实测珠光模型。
`carPaintStudies.ts` 是运行参数唯一来源，候选不改变普通入口、其他商品或UI。
默认仍待本人验收；画面与工程证据见 `.ai/reventon-paint-studies.md`。

## 主软箱反射构图候选（2026-10-29）

2026-10-30另增`carStudioFinish=rim`（r14）：rim后墙横灯3.5×0.88，位置
[-3.75,2.25,6.86]，保持r13总发光面积、各灯亮度、汽车及相机。匹配环境
独立烘焙。默认车顶高光改善，灯板与说明约45px间隔；仅候选，整体摄影棚
仍待验收。见`.ai/reventon-rim-room-validation.md`。

`carStudioFinish=balanced`选择r13，保留r12空间和全套材质，仅将主顶灯及灯板
从z=1.2移至z=-3。强度、尺寸、汽车玻璃参数不变，使用单独重烘焙的r13环境。
目标是避开默认观察区域的玻璃镜面覆盖；不是关闭玻璃反射。候选视觉尚待验收，
不替换默认入口，详细记录见`.ai/reventon-balanced-room-validation.md`。

## 紧凑冷白棚研究入口（2026-10-29）

`carStudioFinish=compact`使用12×14、顶高3.8的实体房间与独立r12离线反射。
顶灯下移并向车尾移动，竖灯置于侧墙，保留光滑深灰墙面和原地砖。
仅是可对照候选：空间边界更清楚，但前挡风玻璃泛白仍未解决，整体视觉未
晋级，不能据此替换默认。证据见[空间比例对照](.ai/reventon-compact-room-validation.md)。

## 摄影棚联动照明调试（2026-10-28）

冷白棚候选调试卡以“摄影棚照明”为主要滑条，范围25%—200%，默认100%，
松开后统一更新真实灯光、灯板及环境反射，提供复原。原灯板外观倍率保留于
“仅调整灯板外观”折叠区，明确不等同照明。沿用既有玻璃卡片样式，低高度
桌面避让左侧商品栏；不将调试卡扩展为普通访客控制台。

实机调光和尺寸切换通过，整体画质、座舱和320px主体取景仍待完善。
详情见[验收记录](.ai/reventon-lighting-control-validation.md)。

## 座舱皮革高光候选（2026-10-27）

冷白棚 `carCabinLight=local` 仅让四处已核验皮革使用局部面积光高光，房间
探针保留去灯板的反射背景，避免与 SSR 重复叠加。仪表台压印及高光过渡改善；
原底色/粗糙度/法线/曝光不改，不通过发光或颜色倍率提亮。车漆与玻璃保持原支路。
此项是独立候选，整体暗部、取景和摄影棚观感仍待验收，普通入口不切换。
见 [.ai/reventon-cabin-light-validation.md](.ai/reventon-cabin-light-validation.md)。

## 冷白棚 r11 候选（2026-10-26）

2026-10-27：独立 `carStudioTrim=satin` 候选提高干燥轮胎与深色轮毂的材质
区分。仅四轮组实际来源匹配的橡胶/漆面接受覆盖，门板同名漆面不变；
原纹理与动作保持。详见[轮胎与轮毂记录](.ai/reventon-trim-validation.md)。

2026-10-27：显式 `carAntialias=msaa` 在既有候选中对 beauty 使用 4× 多采样，
改善墙板缝、地砖缝和车身轮廓的点状边缘。保持 surface 单采样与最终 SMAA，
不扩大反射模糊。默认未切换；暗部和整体空间观感仍待验收，详见
[抗锯齿记录](.ai/reventon-showroom-antialias-validation.md)。

显式 `carStudioFinish=refined`：5.8×1.7 中性白顶灯、1.4×3 竖向侧灯、
平滑深灰墙 #48494b；石材 tint #999999，roughness 图乘数 1，微法线 0.1。
与该配置一致的 Cycles 房间源独立保存。`carStudioPaint=graphite` 将已核验
20159 车漆校准为 #484b4f、roughness 0.3、clearcoat 0.65、coat roughness 0.13。
这些是候选艺术参数，普通入口不替换；最终观感仍待收束，详见
[候选验收](.ai/reventon-refined-showroom-validation.md)。

## 汽车冷白实体摄影棚候选（2026-10-22）

2026-10-26 修正已核验汽车的旧配色绑定：外观操作作用于车漆20159的四组表面，黑色塑料15023保持原色与粗糙度，不再附加车身清漆。恢复仍采用原模型颜色；这项修复不代表概念图灰银色或摄影棚画质已通过。见[实机绑定验收](.ai/reventon-paint-binding-validation.md)。

`carShowroom=cold-studio` 采用真实深灰墙顶、弧形墙脚与石材地面，中性白软箱共享可见灯板与实际照明参数。revision 2 的墙色 `#4b4f55`、顶棚 `#303339`、地面 `#3a3d42`；保持石墨车漆，靠连续宽高光区分折线与座舱。石材数值微表面保持克制、倒影宽柔，不做湿地镜面。

现有毛玻璃布局、工具尺寸和交互保持，直接叠在暗场上的名称、介绍和提示使用浅灰白。建筑阻挡主相机时采用240ms避让，减弱动态直接切换；完整建筑保留在局部反射与间接光。普通入口不切换；节点二的车身世界空间光追尚未实现。工程与实机证据见[冷白棚记录](.ai/reventon-cold-showroom-validation.md)。

## 汽车主软箱动态遮挡（2026-10-22）

`carQuality=studio&carKeyShadow=1` 候选沿用10月21日冻结的材质、灯光、曝光及相机，只增加主软箱直接光可见性。轮拱、门板与座舱应随真实姿态产生遮挡，不能通过全图压暗、削弱反射或模糊细节伪装。两条面积采样＋最多八帧独立历史仍是近似；透明、镂空和环境不套此阴影。准备／失败状态由现有底部状态提示表达，不新增访客面板。默认不切换，实机证据见[自阴影记录](.ai/reventon-key-shadow-validation.md)。

## 汽车写实摄影棚候选（2026-10-21）

`carQuality=studio` 只调整已核验汽车在 WebGPU 下的材质数值与两块摄影棚软箱，保持背景、EXR、曝光、UI 和原相机。车身采用独立清漆高光、金属与软质座舱保留材质区分；玻璃试调反射强度，不用不透明度伪造透射。双射线与单射线对照必须使用相同灯光／材质，画质由实机观察确认，不以像素变化或工程 PASS 代替。主软箱自阴影尚未实现，原入口继续保留。见[样片记录](.ai/reventon-studio-quality-validation.md)。

## 汽车实时候选（2026-10-19）

显式汽车WebGPU入口保持现有摄影棚、EXR、取景和方案C浮动界面，不使用打字机暖夜与桌台。保留原2048²接触阴影、65tap过滤和0.8透明度；RT坐标转换必须让开门／分离阴影落在真实部件下。线性HDR统一输出与原WebGL的后映射透明阴影并非逐像素等价，背景、阴影浓淡、SSR颗粒需同取景实机对照；不以技术接通宣称画质通过。普通入口保持WebGL，候选与限制见 [.ai/reventon-webgpu-validation.md](.ai/reventon-webgpu-validation.md)。

## 黑漆与 WindGear 连笔铭牌样片（2026-10-16）

显式 `typewriterAsset=paint-study` 保持黑金风格和当前摄影棚，不改变界面。黑漆沿用原 UV1、0.04 场景单位纹理周期及原 Physical 标量；新 2048² OpenGL 微法线以受控周期高度生成，ORM G 均值约 0.93、清漆粗糙度 G 均值约 0.94。无锈蚀、厚污垢、夸张划痕或烘死的装配阴影。

`WindGear` 使用原创连笔路径字形，W／G 短回钩，`#d8b368`，1024×416 透明画幅；保留原铭牌位置、UV0、贴片与 alpha。SVG 与正向 PNG 保存于 `assets-source/typewriter-paint`，GLB PNG 按原约定翻转一次。整机、漆面、铭牌、键帽、分层与平铺的同输入对照见 [.ai/typewriter-paint-validation.md](.ai/typewriter-paint-validation.md)。默认资源仍由用户实机审阅决定。

## 实时管线反馈（2026-10-16）

当前回归打字机渲染修补，暖夜图像空间保留实验入口并暂停扩展。界面布局与毛玻璃样式不变；底部原实时状态提示区分准备空间增强、实际 DDGI 以及增强失败后的基础光照，不新增访客技术参数面板。普通默认 WebGL 保留，显式实时入口仍可比较 SSGI／DDGI。

地台倒影改为商品独立捕获与透明覆盖率合成，同表面 signed SSR 过滤保持文字／材质支路。六取景已作真实 WebGPU 工程对照，漆面颗粒仍未完全解决，不能将 DDGI 模块就绪或像素变化写作整体画质通过。证据见 [.ai/realtime-ddgi-validation.md](.ai/realtime-ddgi-validation.md)。

## 暖夜空间实验（2026-10-16）

保留当前 UI，只在显式实时打字机空间入口改变舞台：桌面 8.4×4.8，厚度 0.26、桌体高度 2.2，顶面保持原商品落地高度 -0.0192，底面 -2.4792。桌面覆盖真实 GLB 的 101 个结构采样范围；原部件坐标、轴心和动作不变。独立侧面 UV／材质保留石材厚度，反射与接触阴影同步扩展；实验反射合成权重为 0.28，普通实时仍为 0.5，这属于舞台校准而非物理 BRDF 等效。

`loungeSpatial=box` 使用有限深度房间；`depth` 使用原图对应的相对径向距离代理，地面统一拟合桌体底面，跨深度面剔除后用远盒补底。两者取消固定 LOD 3.5 模糊，并对图像经度接缝作窄带混合。图像有自己的光照，不再次完整打光。2026-10-16 按用户反馈，`box&loungeLayers=1` 只使用生成的 clean-room 无家具底图，不加载或创建椅桌／台灯卡片；实体厚桌台和其他材质光影保留。原家具素材与卡片实验记录留作历史，不再代表当前舞台。

先关闭景深检查。`loungeDof=1` 可选实际场景深度景深，当前商品与所有展开部件的深度范围保持清楚，背景按距离逐渐虚化。标签与 DOM UI 不参与。原暖夜、WebGL、hybrid、钢琴／汽车保持原实现，未经本人走查不替换默认。素材、范围、失败图和实机结果见 [空间验证](.ai/lounge-spatial-validation.md)。

## 当前明亮／暖夜舞台（2026-10-15）

仅显式实时 WebGPU 打字机提供两态切换。暖夜以暖琥珀酒吧全景包围可见背景，原生 LDR 图使用固定 LOD 3.5 虚化、接缝带混合与极点淡出保护；这些是采样近似，不是相机散景、真实 DOF、HDR 照明或源图无缝认证。`studioColors` 是加载前及边界过渡配色；实际背景来自图像，不能用单一色值代表整张全景。

实体地台形态保留；暖夜使用生成的单块岩板底色，底色 repeat 1，不宣称可平铺。粗糙度与微法线为独立的固定种子数值图，512²、repeat 8、NoColorSpace，微法线初始强度 0.28；不从底色亮度反推几何或制作扫描材质。原 Studio Small 05 HDR 保持，三个软箱向暖色和各自目标强度过渡；明亮恢复原舞台与软箱设置。

“明亮／暖夜”使用约 0.42 秒 `power2.inOut` GSAP 补间，只由既有舞台时钟推进，快速切换取消旧补间；减弱动态时直接到目标。首个暖夜异步加载四图，失败展示明确重试，基础模型继续可操作。切换保留相机完整姿态与投影、配色、结构和部件状态，不重建 Canvas／renderer。浅色玻璃工作台与已有文字／引线可读规则保持，环境控件以深暖色底和琥珀选中态呈现。

本批实机证据与画质判断由主代理更新于 [暖夜运行验收](.ai/amber-lounge-runtime-validation.md)；此处不预填通过、帧率或概念图等效结论。

## 深灰绿摄影棚试用（2026-10-15，历史）

按用户要求试验压暗环境，实时 WebGPU 打字机默认使用深灰绿天空盒与石墨地台；加 `studioMood=light` 恢复原亮色舞台作同输入对照。三块软箱、Studio Small 05 HDR、曝光 1、环境强度 0.35、原反射／接触阴影权重保持，不以整张画面降曝光代替布光。浅色毛玻璃工具和面板保留，仅将直接叠在暗场的标题、说明、输入提示与细引线改为上述浅色。

`studio/palette.ts` 是可见舞台配色源，`studioPreset` 同步背景雾色；捕获环境与 hybrid 保留原亮色。DOM `data-studio-mood` 依据实际后端和已注册打字机源设置，硬件回退、移动端、钢琴和汽车不套用暗场文字。没有新纹理、绘制通道、时钟或 renderer。明暗取景证据与检查范围见 [.ai/typewriter-dark-studio-validation.md](.ai/typewriter-dark-studio-validation.md)，画质取舍由用户本人判断。

## 当前实时画面接入（2026-10-15）

用户要求每项工程成功后落实到 WebGPU 实时入口，画质由本人肉眼判断。显式 `?product=typewriter-study&renderPipeline=realtime` 默认使用 v2 微表面与 WindGear 铭牌；`typewriterAsset=v1` 用于旧材质对照。普通 WebGL、其他商品、自定义资源包保持各自内容；方案 C、天空盒、地台形态、灯光、曝光与完整观察操作不改。

反射滤波仍为八个几何引导 tap，默认加入像素 IGN 与成功完整帧 golden-angle 旋转；`reflectionKernel=static` 保留旧固定核。没有扩大半径、增加采样或修改 Physical 清漆／各向异性，失败或取消不推进 phase。采用 Three MIT 核旋转思路，不以此宣称原创算法、点噪已解决或路径参考等效。本批 check、生产构建与 API 启动、真实 WebGPU 两核六取景及 v2 交互／生命周期／管理取景检查通过，见 [.ai/typewriter-webgpu-rollin-validation.md](.ai/typewriter-webgpu-rollin-validation.md)。

普通首页仍为增强 WebGL；DDGI／FidelityFX／BVH 尚未接入。整体画质与实际呈现预算继续明确待验收，不把用户授权接入误写成已经通过画质评估。以下 dated 渲染记录只描述当时批次，旧的入口与阶段门槛由本节当前约定覆盖。

## 打字机 v2 初始材质候选（2026-10-14，历史入口约定）

用户要求直接制作 v2；整体 SSR 画质尚未通过，默认 v1＋增强 WebGL 保持。方案 C、天空盒、地台、灯光、曝光和观察规则不改。候选通过 `?product=typewriter-study&typewriterAsset=v2` 进入，叠加 `&renderPipeline=realtime` 比较同一资源的 WebGPU 实验效果；本轮不以换材质掩盖反射命中噪声，也不宣称达到旧路径追踪图的整体完成度。

漆面、拉丝金属与铸铁各自使用共享 2048²微法线／粗糙度输入，拉丝增加方向图。微纹理按部件面积标定尺度，保留标准 Physical 清漆和各向异性；原字符、键帽、配色与结构仍沿用既有操作。仅机身 `decal-62` 铭牌按用户要求改为 WindGear：1024×416 透明底、金色 `#d8b368` 斜体字形，原位置、UV 与透明材质规则保持；其他字符图片不改。v1 仍是原铭牌与旧材质，不能把候选 URL 的表现写成默认已经更新。

七张 PNG 为线性数据，无部件间遮蔽或照明烘焙。表面方向、纹理密度、文字软边、近景清漆、展开与平铺状态以实际截图检查，程序种子或测试通过不代替审美验收。生产记录的 `qualityApproved=false` 明确表示候选尚未完成整体视觉晋级；来源、制作与验收边界见 [.ai/typewriter-v2-validation.md](.ai/typewriter-v2-validation.md)。下方 128²微纹理说明属于 v1 的历史实现，不描述候选 v2。

## 打字机实时基线记录（2026-10-13，历史）

沿用方案 C 的浅银灰毛玻璃工作台、黑金打字机与银灰绿无缝摄影棚。`?product=typewriter-study&renderPipeline=realtime` 连续呈现自由观察、敲键与结构变化，不出现等待静止采样、128 样本或 OIDN 融入的访客流程。只提供轻量“WebGPU · 实时光影”实际状态，兼容／错误时显示真实提示；不因算法切换重做工具、镜头或模型流程。

**整体渲染质量优先于技术清单与性能成绩。** 先保留已有黑金材质、宽高光、柔化地台反射和接触关系，再用同资产、同取景、同曝光判断新增信号是否改善画面。WebGPU 地台平面反射已恢复，继续由唯一 renderer 离屏绘制；Basic 反射层不参与 SSR 基础镜面替换，避免屏幕外反射缺失使舞台退步。不能凭像素差、算法名称或单张静帧宣布更高质量。

一个展示区域只有一个 TresCanvas／renderer；源几何与贴图保持。当前统一 resolve 每条射线的命中反射与未命中原生环境单次贡献，再通过同一个时域／空间过滤信号替换对应基础贡献；原生多次散射、清漆与未支持支路保留，过滤后的 ray-length alpha 不用来判断命中。前版消除了黑地台／异常宽亮带，但独立颜色与 coverage 在 radius 5 校准后仍有明显点噪，画质未通过，该支路已移除。当前统一版四项生产核心与六组公平对照契约通过，不能视为完整画质超过 WebGL。

normal／原生导数调整后 roughness 为 HalfFloat，SSR quality 1、thickness 0.035，仍须通过画面验证。SSGI 是含官方亮度 7 限制的经验间接光估计，不能视为照片级或物理真值。透明字符／铭牌贴片软边、金属细边、漆面和拆解中间状态仍须批量近景审查；打字机键帽本体不透明。

当前统一替换信号的过滤半径为 5；独立 coverage 和其 flickerSuppression=0 参数仅属历史。实时地台反射／接触阴影权重保留 0.5／0.68。WebGPU 实时叠层先在 HDR 合成再经 ACES，原 WebGL 在显示空间混合；这些权重只是舞台视觉校准，不是 BRDF 等效。旧 hybrid／WebGL 0.28／0.46 保持，当前新 resolve 生产截图已采集，完整画质结论未通过，不因机制或数值变化推断更高质量。

2026-10-14 修复：所有自有中间 RTT 显式 HalfFloat，避免在最终 ACES 前把 HDR 亮度及反射距离截入 RGBA8。UI、天空盒、地台形态、灯光、曝光和源材质保持；六个相同输入取景已核对，漆面颗粒减少但近景仍需精修，不据此切换默认。见 [.ai/typewriter-hdr-rtt-validation.md](.ai/typewriter-hdr-rtt-validation.md)。

后续有符号候选只过滤反射修正，不再过滤／相减原生环境。六取景保留文字、键帽和地台轮廓；metal 高光过渡点带未解决，左上开口附近颗粒更易辨。整体质感不晋级，默认仍 WebGL，不增加模糊或改光掩盖问题。见 [.ai/typewriter-signed-reflection-validation.md](.ai/typewriter-signed-reflection-validation.md)。

只读核查还确认实时全幅 ACES 包含天空盒，而原 WebGL 天空盒按 `toneMapped: false` 只做输出颜色转换。两种地台叠层／色调映射顺序非线性不等效；这尚不是白点或倒影缺失的完整根因结论。后续质量定位先以固定取景分别检查原始反射纹理与最终合成，不用加模糊或盲调强度替代证据，本轮代码保持冻结。

六附件存储 40 字节／像素、WebGPU 对齐成本 44 字节／采样点，宿主明确请求 64 字节支持；不支持时完整卸载实验宿主并显示兼容状态。当前核心、六组对照契约、管理预览与故障恢复通过；三个桌面尺寸、小屏兼容及减弱动态批次通过，1280／320 截图无 UI 阻断，实际 20 分钟操作资源无增长。这些不是画质验收：前罩高光／刻度仍有噪点、A／S与远排字符偏浅颗粒、地台倒影偏浅模糊且有白点，分层／平铺虽可读但无明确质感提升，画质未通过，默认保持 WebGL。JS 提交计时不代表实际呈现帧预算；当前 30 次真实重载及默认 WebGL 五项操作回归已通过；真实隐藏因本机环境未暴露 hidden 仍待验收，本人走查待完成，旧 coverage 版重载不替代当前链。DDGI／FFX／BVH 不扩展，证据见 [.ai/realtime-rendering-validation.md](.ai/realtime-rendering-validation.md)。后面的静止精修状态为 hybrid 历史入口。

## 历史访客规范：方案 C（2026-10-11）

**方向：安静的漂浮式工作台，商品始终占据主要观察区域。**

用户已选择方案 C：浅银灰背景、淡灰绿选中态与克制毛玻璃。默认机械打字机，左侧快速栏呈现打字机、钢琴与精细汽车的真实封面，右側一次只打开一个操作面板，探索入口和镜头工具位于底部。自由观察、部件聚焦、动作、结构与手动导览继续使用同一工作台契约，访客不常驻完整控制台或进度滑条。

实现真值为 `src/assets/styles/workbench-floating.css`、WorkbenchRoot/Rail/Tools/Stage/Scene、`interfaceMotion.ts` 与 `viewportFraming.ts`。选择代次、首帧开放操作、图文回退、动作接管和资源释放沿用既有实现。HTTP API、数据库及 v1/v2/v3 配置不变；管理端、整页管理预览和 legacy 本轮不改布局或主题。

### 颜色与玻璃

访客颜色以 frontmatter 的 visitorColors 为准，仅作用于 `.workbench.wb-floating`。背景为浅银灰，文字为深灰绿，辅助字保持可辨识；选中用淡绿底/边线与 `aria-pressed`，键盘焦点使用 2px 深绿实线、4px 外偏移。按钮最小高度 42px，字段 44px，中文正文 14px，辅助文字不小于 12px。

玻璃集中用于快速商品栏、面板、工具条与少量热点名称：快速栏/底部工具 blur 20px、面板 blur 24px、目录入口 blur 16px、标签 blur 10px。白色细边线、轻微内高光和低强度阴影提供层次，面板正文不再嵌套装饰卡片。缺少 backdrop-filter 时回退为实色 `#f3f6ef`；不依赖模糊才看清操作。

三维舞台只覆盖背景 `#e7e9e5` 与地面 `#d8dcd5`。正式模型、材质、照明参数、曝光与反射环境沿用原配置；没有新增地台、窗墙、天空或展厅 HDR。概念图用于确认界面方向，不作为当前模型品质或实机光照等效结论。

### 桌面布局

访客为全幅 100dvh 舞台，桌面最小高 600px。顶栏浮于顶部 24px、左右 32px，品牌 22px。左侧快速栏宽 108px、左 28px、竖向居中；每件真实封面高 64px，商品名 12px，完整目录通过“商品目录”或“全部商品”打开。

商品身份位于上 112px、左 170px，标题 `clamp(34px, 2.6vw, 44px)`，说明最多 36ch；聚焦部件时收起该介绍，顶栏仍保留身份。右操作面板宽 320px、右 28px、上 112px、下 144px；目录面板宽 300px、左 150px。两者均浮于全幅舞台，标题固定、正文独立滚动，滚轮不传给舞台。

底部居中两行工具：上行外观/细节/结构与动作/导览，下行命名视角/缩放/复位；距底 28px，间隔 8px，不以仅图标代替核心中文操作。高度不超过 800px 的桌面将标题/面板上移至 98px、工具距底 20px；较窄桌面缩小左右边距与快速栏。面板关闭不恢复镜头、配色或结构。

### 操作与动画

- 面板和商品介绍进入为 0.32 秒、`power3.out`、透明度与 12px 垂直偏移；退出为 0.18 秒、`power2.out`、8px 偏移。快速重开/切换先杀旧补间，不堆积动画；退出立即 inert，避免不可见控件仍可点击或 Tab 进入。
- 同一操作面板内切换工具立即呈现新内容，使用 0.22 秒进入补间；不以嵌套退出动画延迟操作结果。
- 探索工具的选中指示块由 GSAP 用 0.3 秒 `power3.out` 移动，语义状态始终由 `aria-pressed`/`aria-expanded` 提供；关闭面板后回到触发入口焦点，Escape 沿用关闭当前面板规则。
- 打开面板时以 0.32 秒调整现有相机 viewOffset 来横向重新构图，**不修改 camera.position、观察目标或因面板开关缩小商品**；zoom 只随视口尺寸适配。画面给面板留空间，当前自由观察姿态保持；尺寸变化直接更新投影，热点继续使用当前真实相机投影。
- 相机聚焦、结构、按键及汽车动作继续由各自既有控制器管理，UI 动画不改写节点姿态。鼠标/键盘观察立即接管导览与播放；无自动环绕或默认长演出。
- `prefers-reduced-motion` 下过渡和投影补间直接到目标；卸载取消补间与监听，页面隐藏按既有生命周期停钟。UI 未增加逐帧响应式场景状态或额外 renderer。

### 移动基础兼容与标签

760px 以下最小高 640px：快速栏改为顶部横向三件商品，右面板和目录改为底部单面板，最大高 45%，仍保留底部两行工具。标题 29px，品牌副说明/当前商品缩略名隐藏，面板打开时收起介绍正文及辅助资产标记；320px 进一步压缩图标/边距，保留中文核心操作。实际桌面尺寸为主验收，移动端只承诺基础可用性。

拆解引线标签沿用实际节点锚点、渐显和平滑避让；视觉调整为浅色小玻璃名称与灰绿细线，不增加候选密度，最多 12 个且优先选中项。目录、面板、快速栏、标题与工具都是布局避让依据，面板/介绍动态挂载后重新收集障碍。完整部件仍可在细节列表选择，淡出标签立即退出交互。

加载与错误覆盖继续显示真实阶段/重试，不显示虚假百分比，也不将封面替代模型首帧。无 WebGL 时保留真实图文、目录和可访问说明。检查证据与未完成范围见 [.ai/ui-c-validation.md](.ai/ui-c-validation.md)。

## 基础样式与历史访客规范

**以下深蓝灰、网格分栏和旧动效尺寸为 2026-10-10 及以前的访客记录，不适用于 `wb-floating`。管理端及管理预览继续使用其原有基础主题与布局；其中独立商品、动作、资源与事实表达规范仍有效，只有访客颜色、布局与 UI 过渡由上文覆盖。**

### 原 Overview

**Creative North Star: "先欣赏商品，再自然探索细节"**

Trees X 延续深蓝灰框架、中文身份与冷银状态重点。顶栏、工具和面板安静地承托三维对象，信息用清楚的字号、间距与细线组织；工具的亮色状态帮助访客确认自己正在观察和操作什么。机械打字机采用暖纸色舞台，承托黑色漆面与金属部件，保留同一套深色工作台工具。

当前系统以一致的操作和可读性服务商品观察。模型通过真实 Three 场景呈现，资产身份按配置明确显示“正式展品”或“流程样板”。默认机械打字机、钢琴及精细汽车均已接入真实 GLB；音箱已从访客目录下架，历史资源与 legacy 入口保留。颜色、标题和控件不作真实商品规格、工厂机械精度或可购款式承诺。

**Key Characteristics:**

- 模型主导，工具按需出现。
- 深蓝灰层次、冷银选中态与清晰焦点。
- 中文信息优先，图标始终服务操作。
- 正式资产与流程样板共享组件与状态语言。

本文件保留 2026-10-02 共同工作台与管理端已确认规范，并于 2026-10-09 合并打字机迁移后的舞台与交互记录。视觉真值为 src/assets/styles/workbench.css、workbench-parts.css、src/components/workbench/、typewriter-kimi-v1.json 与现有实机截图；默认首页为 typewriter-study。布局策略、模式和验收范围见 [workbench surface](.impeccable/surfaces/src-components-workbench-workbenchroot-vue.md)。旧 Reventón 摄影棚与固定导演流程、音箱影片、各商品独立舞台和旧完整控制台全部属于 **legacy-only**，已连同原侧车保存到 [2026-09 设计历史](.ai/history/2026-09-design.md)。旧汽车入口为 ?legacy=1&product=reventon；历史中的旧默认路由不再代表当前首页。

## Colors

以带蓝倾向的石板灰建立背景、工具和正文之间的层次。规范值以 frontmatter 为准；wb-* 是当前工作台命名空间，商品配色由展示配置提供，不扩充为界面主题色。

### Primary

- **冷银蓝**（wb-accent / wb-accent-hover）：表示已选配色、部件、动作或当前工具；配合深墨选中文字。文本选区和输入光标延续同一重点色。
- **冰蓝焦点**（wb-focus）：可聚焦控件采用实线焦点环，宽度（2px）、外偏移（4px），不只以背景色变化传达键盘位置。

### Neutral

- **深海底色与石板舞台**（wb-bg / wb-stage）：分别承托框架与三维视野。舞台明暗来自场景、地面与照明，不把 CSS 色值当作整张实机图的像素目标。
- **暖纸舞台与深色字**（wb-stage-warm / wb-stage-warm-ink / wb-stage-warm-muted）：打字机配置的背景与地面采用暖纸色；标题用深色主字，描述、资产身份与底部输入提示用低一级的深色辅助字。WorkbenchRoot 根据舞台背景为展示区域设置 --wb-stage-ink 与 --wb-stage-muted，深色舞台仍回到霜白与灰蓝；顶栏、工具、面板不切换为浅色主题。
- **蓝灰面板与工具表面**（wb-panel / wb-toolbar）：面板为实底，覆盖舞台的工具条保留轻微透明度；两者以细边线分界。
- **霜白正文与灰蓝辅助字**（wb-foreground / wb-muted）：主操作与商品名清楚，说明、分类与提示退后一级。样板标记与搜索占位字分别使用 wb-label 和 wb-placeholder。
- **控制与边界**（wb-button / wb-button-hover / wb-field / wb-line）：按钮、悬停、输入与分隔线各有固定层次。工具边线、搜索下划线、滚动条及色样边线使用各自已记录的细部色。
- **状态覆盖与部件标签**（wb-status / 舞台字色）：状态覆盖层保护错误说明的可读性；舞台引线标签沿用商品舞台底色、主字色与辅助字色，暖纸舞台使用深色字，深蓝灰舞台使用霜白字，细引线连接当前部件锚点。

**The 重点即状态 Rule.** 冷银蓝服务选中状态，焦点另有清晰描边；动作开关同时显示文字状态，配色选中同时显示勾选。

**The 舞台文字分域 Rule.** 舞台上的商品身份和输入提示跟随舞台明暗选择文字色；深色工具与面板继续使用工作台文字色，商品专属背景不扩展为全站主题。

## Typography

**Display Font:** Manrope，中文回落到现有 Noto Sans SC Display，随后为 sans-serif。
**Body Font:** 同一字体栈；不为工具引入另一套工程等宽字体。现有中文字体由本地文件加载。

商品标题、面板标题、正文和辅助信息分别使用 frontmatter 的 wb-display、wb-panel-heading、wb-body 与 wb-label。中文名称是主标题；品牌稍紧的字距、面板标题和目录名的中等字重区分层级。桌面与移动的标题、品牌及面板标题均有独立 token。

介绍行高为（1.8），面板正文沿用正文 token，状态说明最大宽度为（38ch）。目录说明使用紧凑正文层级，样板标记、输入提示与动作状态使用辅助字级。导览步数使用等宽数字与字距（0.08em），仍属普通界面文字。

**The 中文身份 Rule.** 商品名称和功能名称直接说明内容；英文品牌不替代中文身份，正式展品与流程样板标记是资产事实说明。

## Layout

工作台占据（100svh），最小高度（640px）。桌面顶栏高（76px），两侧内边距来自 wb-header-edge；下方为剩余高度的网格。无面板时场景使用整行；目录打开时左栏宽（310px），工具面板打开时右栏宽（340px）。宽度不超过（1100px）时分别收至（280px）和（300px）。面板独立纵向滚动，保持场景可观察。

商品身份位于场景左上，桌面偏移为上（32px）、左（38px），介绍宽度最多（330px）；较窄桌面的左偏移为（26px）。底部工具分两行、水平居中，上行为视角与缩放，下行为探索入口；整体距场景底部（66px）。独立输入提示距左（38px）、距底（28px）。

不超过（760px）时顶栏改为（66px），品牌副说明与当前商品缩略名隐藏。场景在上，已打开的目录或面板在下；网格行分别为 minmax(310px, 1fr) 与 minmax(220px, 38%)。下面板内边距（16px 20px），场景保留商品名与两行工具；介绍和样板标记在面板打开时隐藏，完整样板身份仍可从目录获取。工具距底（37px），输入提示距底（13px）。舞台引线标签在该断点继续显示，长名称可换行；空间不足时抑制次要标签，完整部件仍可由“细节”列表选择。

**The 单活动面板 Rule.** 目录与工具面板同一时间只出现一个；桌面通过网格分配空间，移动端移到场景下方。

## Elevation & Depth

当前工作台控件与面板不使用盒阴影或背景模糊。深度依靠轻微透明的工具底、实色面板、细分隔线与三维对象自身的照明建立，不把每组内容再包成卡片。

程序化样板舞台使用 RoomEnvironment 反射、主光与轮廓光、雾和接收阴影的地面。打字机采用配置中的暖纸背景与地面、专属环境反射、漆面及金属 shader，通过真实几何与照明呈现材质。单个 TresCanvas 使用按需渲染，当前 DPR 上限为（2），不能由此推断帧率或照片级画质。

**The 模型承载深度 Rule.** 界面保持平实，空间层次交给真实三维几何、光照与阴影；商品观察不追加装饰性光效。

## Shapes

形状以紧凑、轻微圆角的矩形控件为主。按钮、字段、工具条与样板标签分别采用 frontmatter 的独立圆角角色；舞台引线标签使用已有 wb-label 的小圆角。目录条目和面板保持平直。分组主要靠空白和（1px）细线。圆形只用于配色色样和引线端点的小圆点，不作额外的舞台装饰。

## Components

### 基础管理端（2026-10-08）

/admin继承深蓝灰、冷银选中态和同一中文字体。管理任务使用Operate布局：76px顶栏、220px左导航、40px内容内边距；760px以下导航变为横排，表单改单列，表格在自身容器滚动，不让页面横向溢出。1100px以下分类列表/编辑表单上下排列。桌面标题使用ad-heading，手机ad-heading-mobile；正文14px、说明13px、分区标题20px。配置JSON使用ad-code等宽字体，只用于可编辑代码。

字段与按钮42px起，间距24px；错误用ad-error语义色与文字说明，上架状态用ad-listed且明确显示“已上架”。未保存输入、请求中、校验错误、冲突和会话过期均有反馈。入口不播放演出，按钮颜色过渡150ms，减弱动态关闭。预览复用工作台组件，高680px，移动基础预览820px，退出卸载Canvas。

本轮截图审查采用桌面/移动同批检查及一次集中修正，结果见.ai/admin-validation.md。旧系统tokens与视觉方向保持；新增token仅记录管理端已经实现的标题、代码字段和语义状态。

阶段D2沿用该视觉世界，将常用配置改为七分区编辑。分区按钮使用aria-current与冷银选中态，选中悬停仍为浅底深字。保存/预览/上下架/重新读取位于分区导航下方，桌面保存条随页面滚动固定在顶部，移动改为普通文档流；校验摘要限高170px，可点击定位字段。多条配置用16px名称、12px稳定ID及底边线分组，不新增装饰卡片。坐标用details折叠，桌面三轴并排，移动单列。封面预览、颜色选择与十六进制输入共享已有字段样式。

导览引用使用原生下拉框，空结构状态明确显示“保持当前”；返回全景步骤禁用其他执行项并解释内容仍保留。整页预览顶部显示回填目标、采集按钮和鼠标操作说明，不增加Canvas覆盖控制台。桌面1280/1440/1920与390/320同批检查后集中修正选中悬停对比度、镜头字段间距及空结构状态，一次确认结束本轮视觉检查，见.ai/admin-usability-validation.md。

### Buttons

普通按钮是深蓝灰实底、细描边与霜白文字，最小高度（42px），图标间距采用 wb-icon-gap。悬停加亮，背景与文字过渡为（150ms）；禁用透明度（0.4），不可操作。选中采用冷银蓝底和深墨文字，aria-pressed 与可见状态保持一致。配色和动作列表行的最小高度为（50px）。

工具条内部按钮使用透明底，选中后沿用同一高亮语言；关闭按钮为透明无边框图标控件。当前没有独立的按下位移或弹跳规则。

### Chips

“流程样板”和“正式展品”为非交互事实标记，透明底与细描边，文字跟随所在舞台的辅助字色；桌面使用 frontmatter 对应内边距，手机收至（2px 6px）。它不是筛选按钮或装饰性的栏目标签。

### Cards / Containers

工作台没有独立商品卡片网格。目录采用纵向文本条目，商品名、描述、分类和样板身份形成一行组，以底边线分隔；当前商品沿用选中底色。其余分组由间距和线条组织。

面板标题与关闭按钮并排，正文和操作列表向下排列；统一“还原商品”区域通过上边线与更大间隔分开。它附有恢复范围说明，不与“复位视角”混称。

### Inputs / Fields

原生下拉框与输入框保持深色字段底、细描边与明确焦点。目录搜索使用透明输入和底部细线，保留可访问名称及搜索图标；分类为带文字标签的原生下拉框。目录有读取中、错误重试、空搜索结果三个文字状态。

打字机细节沿用原生搜索与部件组下拉，字段最小高度（44px），文字（14px），内边距（10px 12px），圆角（4px）；字段、正文、标签与占位字沿用 wb-field、wb-foreground、wb-label、wb-placeholder，焦点采用 wb-focus 的（2px）实线与（3px）外偏移。默认列表先展示八个重点部件；名称搜索、部件组或“查看全部”可以访问完整（572）个部件，按（40）条递增展示。单个字母按键按名称末尾字母精确匹配，输入 A 对应 A 键与 A 字杆；part- 开头的输入匹配稳定部件编号前缀，其他输入匹配名称。

### Navigation

顶栏保留品牌与“商品目录”，桌面右端显示当前商品名。底部相机工具包含命名视角、缩小、放大和“复位视角”；探索导航根据商品能力显示外观、细节、结构与动作、导览。经导航打开面板后关闭按钮获得焦点，关闭时恢复原入口焦点，Escape 可关闭当前面板。

面板进入由 GSAP 完成透明度过渡（240ms，power3.out）；当前没有离场滑动或持续浮动动画。窄屏工具缩小内边距，保留文字与图标，不改成仅图标导航。

### Hotspots and Stage States

舞台热点由部件端点、细引线（0.85px）与中文名称组成，标签沿用辅助字级（12px），最小高度（32px），局部圆角（3px）。标签使用当前舞台底色与主字色，引线使用舞台辅助字色；悬停增加下划线，选中增加字重与下划线并加深引线，键盘焦点保留明确描边。点击名称继续聚焦原部件，选中名称也可在细节列表及描述中确认。

整机默认隐藏舞台标签；分层、平铺、拆解或持续开门按实际结构姿态自动渐显，合拢时淡出，瞬时打字动作不展开整组标签。未展开时，细节面板未选中部件可显示配置重点标记，选中后显示当前部件；展开时选中标签优先，并可与其余重点标签共存。舞台最多保留（12）个候选标签，标记密度不随全部部件数量增加。

标签跟随当前世界锚点投影，避开可见介绍、工具、输入提示与其它标签；紧凑锚点群还预留中心观察区域。可容纳的名称平滑移动；可能穿过标签或障碍的路径先短暂淡出，再重定位并渐显。越界、视锥外或放不下的名称被抑制，完整部件继续在细节列表中可选；移动端沿用同一规则。减弱动态直接到合法位置，淡出的标签立即退出指针与键盘交互。本次三件商品与最终截图证据见 [.ai/callout-design-documentation.md](.ai/callout-design-documentation.md)。

加载和失败覆盖层保留同一舞台空间。加载显示“正在准备商品”，真实首帧完成才开放操作。失败显示“暂时无法展示”，提供重新加载和打开目录；错误与等待分别使用 alert / status 语义，不以静态样例假装加载完成。

### Observation and Guide

命名视角及部件聚焦使用（650ms，power3.out），状态切换和结构动作使用（550ms，power3.out），瞬时按键动作使用单程（180ms，power1.inOut）并返回。导览由开始、上一步、下一步、完成及退出组成，步骤文字主动更新，不自动推进。

### 打字机结构与主动导览（2026-10-09）

结构面板以“合拢整机”“分层展开”“平铺部件”三个具名按钮表达观察结果，选中态沿用冷银蓝；访客不常驻百分比滑条。统一进度程序的三个目标为（0 / 0.6 / 1），配置全程（4秒），仍支持暂停、继续和“复原动作”。结构变化保留当前观察视角；“展开全景”“平铺俯视”另列为镜头按钮，镜头和结构不互相代替。

当前打字机的五步手动导览为整机、一次按键的连接、分层、平铺、返回整机；A 键带动按键、键杠杆与字杆，是参考结构的联动演绎。返回全景合拢结构并保留已选外观；正式展品身份不表示工厂 CAD 或维修拆解顺序。实现与本轮证据见 [.ai/typewriter-migration-validation.md](.ai/typewriter-migration-validation.md)。

**The 主动观察 Rule.** 默认静止呈现商品；拖动或缩放立即接手镜头并退出导览，关闭面板保留观察状态。

减弱动态时 GSAP 面板、镜头和状态切换直接到达目标态，瞬时动作不循环；全局 CSS 将动画与过渡缩至（0.01ms）。页面隐藏暂停场景和补间。详细生命周期与状态契约由 [.ai/architecture.md](.ai/architecture.md) 和 [.ai/workbench-contract.md](.ai/workbench-contract.md) 维护。

## Do's and Don'ts

### 2026-10-10 汽车沿用共同舞台

Reventón 使用与前两件一致的暖白舞台、深蓝灰工具和单活动面板。汽车动作分“双门开合”和“部件分离”两组：两列具名开/合按钮、状态说明、暂停/继续，以及共同动作复原；访客无常驻百分比滑条。组间留 28px、上内边距 24px、按钮间隔 8px，使用一条细分隔线。整车、座舱和结构取景独立于动作。动作復原保留配色与相机；还原商品继续说明完整范围。

整车取景扩大主体，座舱从门后侧观察实际内部；结构取景给七组移动组件和细引线标签留空间。车身保留原材质、EXR 金属反射、薄玻璃处理、局部面光源和变化接触阴影。座舱及门板绒面使用干净的炭灰底色，保留原法线、粗糙度及 AO 细节；缝线与内饰装饰使用原透明贴图，以单次双面绘制、轻微深度偏移减少叠层接缝。默认静止，用户输入立即暂停动作。目录使用真实 renderer 封面，不带 DOM 控件。三个桌面与 390/320 截图按一轮集中修正检查；移动端仅作基础兼容，近景与小屏标签密度仍由观察角度和可用面积决定。

### Do:

- **Do** 让模型保持主要观察面积，沿用单活动面板与共享工具。
- **Do** 使用已记录的深蓝灰层次、冷银选中态和独立键盘焦点。
- **Do** 按资产事实标注正式展品或流程样板，并为操作状态、错误与空结果提供文字。
- **Do** 让暖色舞台上的商品身份与底部提示保持深色可读文字，工具和面板沿用既有深色体系。
- **Do** 区分复位视角、返回全景和还原商品，保留各自范围说明。
- **Do** 用真实场景和实机截图验证当前实现，扩展正式模型时复用现有界面。

### Don't:

- **Don't** 把 legacy 的影片、固定导演流程或常驻完整控制台规则带入当前工作台。
- **Don't** 用图片、影片或装饰光效代替真实三维操作与样板身份。
- **Don't** 让左目录和右面板同时占据工作台，或让手机面板盖住模型。
- **Don't** 把样板配色、分层关系或静态截图写成真实商品、维修顺序、帧率或照片级画质结论。

## 静止精修状态（2026-10-12）

实验工作台保留方案 C，画面精修反馈只占一条浅色毛玻璃状态条：桌面距左 24px、底 74px，14px 圆角、12px 文字、32px 按钮；小屏兼容提示距底 170px，避开商品快速栏、标题与底部工具。状态使用“画面精修中／正在整理光影／精细展示”，提供继续精修、仅实时展示和失败重试，不展示访客采样滑块。管理预览共用状态条，不改变管理表单主题。

128 样本完整降噪结果在同一 Canvas 内用 240ms 融入；操作即时返回实时画面。主动“继续精修”保留当前有效采样并显示正在累积的 1024 样本原图，不沿用旧降噪画面；操作立即取消并重回常规 128 样本目标。减弱动态直接呈现完整结果。首次真实光栅帧开放操作，精修准备不遮住商品也不阻止鼠标；失败说明仍可正常观察。默认入口继续 WebGL，当前只交付打字机混合入口供用户验收，钢琴和汽车另行规划。

## 打字机摄影棚样片（2026-10-11）

方案 C 界面保持。`typewriter-v1` 使用低矮圆角地台与银灰绿天空盒；先前侧窗框、背墙与可见软箱已按用户反馈移除。六面背景按统一方向连续着色，去除相机平移，不会在自由转动中露出布景边界；顶部 `#f0f3ef`、水平 `#e7e9e5`、下方 `#cbd4c8`。地面近处仍真实受光，远处在 14—30 场景单位平滑淡出。软箱仅存在于临时 PMREM 捕获场景，光源与反射沿用同一布局。其他商品继续原有舞台，管理预览的界面主题不改，但共用打字机摄影棚。

场景单位参数：地台宽 3.8、深 3、高 0.22、圆角 0.065，顶面跟随商品原 groundY；不改变原模型落点和拆解关系。地台为灰绿 Physical 表面（roughness 0.32、metalness 0.055、clearcoat 0.2），使用 5×5 高斯柔化的低强度平面反射和实时接触阴影，打字机不叠加方向光硬阴影。面积灯与环境软箱负责稳定的宽高光，无自动相机或持续装饰动画。

默认整机相机位置为 `[1.7248, 1.44152, 2.5604]`，观察目标仍为 `[0, 0.47, -0.15]`；沿原观察方向将距离乘 0.88，FOV 38 保持。`camera` 与 `perspective` 使用同一取景，展开全景、平铺俯视及细节视角不改。该变更写入初始配置和生成脚本，本机商品经管理 API 明确保存；不在渲染器中隐藏修改镜头，也不自动覆盖用户后续保存的配置。本次验收见 `.ai/typewriter-skybox-validation.md`。

打字机曝光 1、环境强度 0.9、环境底光 0.16。漆面采用非金属底色与清漆层，主要 enamel 粗糙度 0.26、清漆 0.76、清漆粗糙度 0.15；shellGloss 调整为 0.23/0.8/0.14。早期程序噪纹已撤除：UV 完整的 shellGloss/shellRim 和金属通过确定性 128² 标准法线/粗糙度贴图呈现细微表面，法线权重漆面 0.055、拉丝金属 0.09、铁 0.035，线性通道和 mipmap 减少远处闪烁。金属色彩与源金属度保留，弱各向异性不把所有金属变成镜面。enamel/steel 含无 UV 的源表面，本轮保持干净标准参数，未声称已补齐这些表面的精细贴图。键帽、丝带、贴花和三种外壳配色沿用原资源，不用高强度 Bloom 掩盖材质。

A 键仍通过具名动作触发。字杆摆角由过大的 1.15 rad 校准为有限 0.35 rad，按键、键杠杆与字杆保持联动。源几何、初始姿态与最终平铺端点保留，但分层两盖板路径和十个大件的平铺区间已经修正：盖板避开滚筒/字杆，平铺先腾出横向与转向空间再下降，仍允许任意进度停留和回退。接触阴影使用 1024² HalfFloat 深度与模糊目标，收紧过宽阴影、减轻高空部件的投影，并保持投影与接收面的世界尺寸一致。本轮未改变相机或摄影棚布局。

以上是标准材质与机构演绎的实现事实，CPU 测试不能替代画质或全模型碰撞验收。金属比较以 part-046 金色键缘为主；part-094 标尺边条画面不能单独代表完整金属近景，原 part-000 在合拢态被罩壳遮挡。part-095 大面 enamel 没有新增微表面贴图，不把路径采样颗粒称为漆面纹理。生产确认完成 10 组检查、35 张截图和零浏览器错误，包含全景、近景、分层/平铺、桌面与移动基础兼容；B0 七张历史实机图和摘要保持不变。

2026-10-12 管线比较完成（混合管线接入前）：独立共同场景的五取景 × WebGL2/WebGPU 光栅/静止路径追踪共 15 图通过，另补整机与金属各 1024 样本。正式交互保留增强 WebGL2；路径追踪在静止参考中改善互反射、暗部遮挡与软影，该次比较时尚未接入工作台连续交互，随后已完成打字机实验入口接入；当前状态见上文静止精修说明及混合管线验收。基础 WebGPU 光栅未见独立画质跃升，本轮未测试 SSGI/SSR。共同实验移除了生产平面反射、接触阴影和专属 PMREM，BRDF/过滤也存在差异，不能把实验图冒充当前生产管线或物理真值。本轮只精修打字机，未宣称三件等质。事实、原图与限制见 [.ai/typewriter-quality-validation.md](.ai/typewriter-quality-validation.md)、[.ai/render-pipeline-comparison.md](.ai/render-pipeline-comparison.md)。

## 2026-10-03：正式资产状态补充

2026-10-11 本机交付收尾：当前目录为打字机、钢琴和汽车三件正式 GLB，辅助提示改为“选择展品，自由观察外观、部件与结构。”；保留现有布局、字号、颜色和真实封面。生产目录截图等待三件商品及封面就绪，不使用读取中画面作为完成证据。以下为历史状态。

以下为当时的阶段记录；“三件流程样板”与音箱默认状态属于历史，当前以 Overview 和打字机组件记录为准。

工作台布局与视觉体系保持。加载覆盖层显示真实阶段（读取商品、核对资源、读取模型纹理、准备模型、准备材质光照、即将进入）；不显示估算百分比。失败保留重新加载和目录入口。首帧之前禁用模型操作与热点。

目录封面字段存在时显示实际资源封面，4:3、object-fit cover；未提供时保留原文字行，不生成假图。商品标记按 displayStatus 区分“流程样板/正式展品”，当前三件仍为流程样板。v2 专属舞台可配置背景、地面、曝光与灯光，不增加自动演出。

### 2026-10-08 键盘观察与兼容回退

展示区为可聚焦group，Tab进入后显示方向键、+/−、Home和Tab操作说明，并在舞台内侧显示2px焦点边框。方向键只改变相机，退出导览但不重置部件或配色；原生面板按键不被截获。说明在桌面右上，移动端移至工具条上方；未聚焦时视觉隐藏，保留可访问说明。

不支持WebGL2或渲染器启动失败时改为可滚动图文区，保留产品名、说明、真实样板封面和部件内容。使用36px/27px标题、15px产品说明/部件名称、14px解释正文；15px为本次明确增加的阅读字号。没有三维工具或伪首帧状态。无封面与接口错误分别处理，仍可打开目录；桌面与390/320截图和真实浏览器检查通过。

三件样板封面为960×720的纯Three.js场景截图，不包含DOM工具与热点，按实际API引用展示。来源/摘要见public/covers/workbench/manifest.json。当前为流程样板，不能作为正式GLB画质证据。

### 2026-10-08 可逆结构进度

此处百分比滑条与 2 秒行程记录对应原有轨道样板；当前打字机使用上文的具名结构按钮与独立镜头，不套用这段面板表达。

视觉体系和单面板布局保持。结构与动作面板新增具名原生range、0.0—100.0%输出及两列按钮，步长0.1%；输出使用tabular-nums，范围控件沿用冷银蓝accent-color与键盘焦点。滑条高度42px，按钮42px，间隔8px；进度组以22px上内边距和单条边线分隔，不添加嵌套卡片。状态说明为12px，明确显示播放中/初始状态/已停留。

进度动作全程2秒、线性补间，部分行程按剩余距离计算；这替代音箱分层和双门原先的离散550ms动作。旋钮、打字机联动、汽车分离及相机时长保持。2026-12-13 更新后，手动拖动、缩放、切换视角、选择部件或换漆时继续播放。汽车两条滑轨互不打断。「暂停」定格所有正在播放的动作，「继续」沿原方向播放。减弱动态自动操作直接定位，原生滑条仍工作。动作复原只复原该动作，统一还原商品入口继续显示恢复范围。

## 冷白摄影棚概念材质候选（2026-10-23）

`carShowroom=cold-studio` revision 6采用真实1.8米石砖、2毫米砖缝与连续弧墙；墙面保持低反差炭灰，顶棚降至5.2米，两块顶灯、侧墙竖灯与后墙横向补光共同构成中性白摄影棚。生成底色原生1254²，线性微法线与粗糙度1024²，不能描述成原生4K扫描材质。灯板、灯光和同场景环境捕获共用配置；普通入口与汽车材质保持。来源、失败对照与验证范围见 `.ai/reventon-studio-refinement.md`。仅为摄影棚候选，车身世界空间反射未扩展。

revision 7补充墙面空间尺度：6厘米厚喷涂墙板、1.8厘米真实开缝、8毫米倒角与12厘米金属收边；墙脚圆弧收紧为0.45米。墙面底色使用镜像边缘采样减少重复边界的亮度跳变，技术法线保持周期采样。结构通过真实轮廓与掠射光提供细节，不用新增背景光条或假阴影贴图装饰墙面；汽车与灯光参数保持。

revision 8修正墙脚发白环：建筑表面使用实际面积光的直接高光，间接镜面采用灯板置黑的房间捕获；汽车与地板沿用完整灯板环境。此分流不通过整体压暗或移除微表面掩盖问题，墙面暗部质感仍待进一步视觉确认。

revision 9以可信摄影棚空间为当前目标：房间14×18、高4.6场景单位，石砖1.2、墙板约2.4宽，0.45圆弧墙脚保持。顶棚增加20厘米宽、16厘米高的实体安装框架，与顶灯灯壳搭接；框架共用一个合并网格、喷涂深灰材质，进入原有捕获/避让/释放。地面底色乘中性#bfbfbf，框架与收边#3b3d40、roughness 0.45、metalness 0.1。灯具随建筑重新定位，曝光与辐射强度不变；未改变汽车材质、动作和镜头范围。这些是场景设计尺度，不是实测建筑或汽车尺寸。

## 冷白摄影棚 revision 10：光滑墙面与灯板柔光（2026-10-24）

- 墙面改为 `#343537`、roughness `0.48`、metalness `0` 的光滑深灰缎面。取消粗颗粒底色、法线和粗糙度图；真实板缝、倒角、弧形墙脚和顶架保持。地砖不改。
- 摄影棚 Bloom 使用 Three 原生节点：strength `0.06`、radius `0.1`、线性 HDR threshold `2.5`。输入为反射/间接光修正后的真实画面，在唯一 ACES/sRGB 输出之前加入，UI 不参与。明亮反射也可能达到阈值，这不是严格的灯板 ID 选择性 Bloom。
- 首轮 `0.18/0.35` 造成灯板周围泛灰，已经收敛为上述参数；首次截图保留为迭代证据，不作为最终画面。
- 不改变灯板辐射、原曝光、汽车材质或交互，不把镜头辉光烘进环境或作为间接光源。普通摄影棚和其他商品不创建该后效；效果没有新增动画。

## 冷白摄影棚亮度调试（2026-10-24）

显式冷白棚就绪后在左下工具区显示“灯板亮度 · 调试”：0—300%、步长5%、默认100%，支持键盘与“复原”。调节只改变可见灯板及其 Bloom，不改变面积灯、曝光、已捕获环境或 DDGI。UI 明示此边界；亮度不落数据库，重新加载/切换商品恢复100%。已有动态SSR若看到灯板会按实际可见亮度响应。

组件沿用现有浅色毛玻璃工具风格，具有明确数值、焦点样式及窄屏收束。滑条事件不传给场景 controls。运行时使用 scene-local bridge，只接受当前选择及准备完成状态；更新现有 cutaway 克隆的颜色，不改 trace 源或发起环境重拍，卸载移除桥接。参数不新增 renderer、时钟、纹理或逐帧响应式同步。

## 汽车地板静态反射候选（2026-10-24）

显式 carFloor=baked 使用固定冷白棚r10的离线保存HDR，地板停用SSR但保留原材质、环境反射、接触阴影及漫反射GI。此版本不含汽车倒影，不修改普通入口，也不宣称离线路径追踪或概念图等效。灯板亮度滑条仍仅调外观；固定烘焙灯光不随滑条变化。详细资源与检查见 .ai/reventon-baked-floor-validation.md。

## Cycles摄影棚对照（2026-10-25）

carFloor=cycles 使用同建筑、同灯位的离线路径追踪房间辐射；沿用冷白、原曝光与材质，不用调光差异冒充算法收益。仍无汽车静态倒影或地面lightmap，保留普通入口与旧baked对照，画质由实机检查判断。见 .ai/reventon-cycles-room-validation.md。

## 汽车动态地板倒影（2026-10-26）

显式 carFloorReflection=planar 在烘焙冷白棚中补充动态汽车倒影。保留石板接缝与原房间，透明覆盖过滤后作克制混合，避免整面镜子或固定汽车贴图。该项不代表整体摄影棚画质通过，验证及近似见 .ai/reventon-floor-reflection-validation.md。

# 亮银细边候选，2026-11-04

用户已确认采用细边校准。r18 wrap-wide 保留大面高光，单独压低窄倒角的
亮银反射颜色并调整局部粗糙度；仅当前亮银参数生效，baseline参数保留旧版对照。
此为局部材质美术校准，非原厂工艺或错误法线修复；窗框等非漆面高光仍保留。
完整约束与代价见 [.ai/reventon-silver-seams-validation.md](.ai/reventon-silver-seams-validation.md)。

## 既有默认入口：机械结构展厅桌面界面

默认封面取自打字机真实 WebGPU 舞台。展示钢琴和汽车时沿用各自的实机封面，每张图在同一展位承接对应模型。目录缩略图沿用主封面裁切，当前展品同时以轮廓、背景和文字颜色提示。

桌面展厅使用左侧实机截图目录和中央单展位。目录为石墨灰 `#161719`，主页面为 `#101113`，文本为暖白 `#f2efe8`，主要动作和当前展品使用 `#e6c77d`。标题随桌面宽度在 26–40px 之间。舞台下沿保留操作与章节状态，共用 84px 高度，封面、加载和实时画面由同一比例的展位承接。

舞台工具按压约 110ms。目标封面承接组件及资源准备，首帧开放操作时封面进入 180ms 淡出。整机初态突出轮廓，动作进行后优先显示本段的五个重点标注，选中部件时只突出当前标注。部件说明卡位于画面右上，章节与操作继续可读。减弱动态直接切换并显示静态加载提示。

管理端共享石墨灰和黄铜色。编辑页顶部保留展品、草稿状态、预览和保存，表单分为商品资料、展示内容和高级配置。上下架及重新读取从更多操作进入。预览收拢为目标选择、镜头调整和应用取景。

三件共用石墨色房间、石材和中性主光方向。打字机抬升灯板、补足墙面及矮台明度。钢琴抬升并收窄侧补光、压低石材镜面分量，保留姿态驱动的阴影。汽车沿用已认可的 R18 设置。
