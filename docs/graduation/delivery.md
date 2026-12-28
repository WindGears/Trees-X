# Trees X 桌面交付与恢复

后续装配复核见[打字机](front-strike.md)和[汽车](car-assembly.md)。本地检查工程、分件表和逐视图截图按各页命令另行生成。打字机逐件对照见 `artifacts/graduation/mechanics/typewriter/index.html`，401 帧复查工程见 `artifacts/graduation/models/typewriter/front-strike-2.blend`。汽车单件图册入口为 `artifacts/graduation/mechanics/car-v2/index.html`，与本机 `acceptance/car-parts-webgpu` 和 `acceptance/car-parts-webgl` 一起使用。

## 文件导航

| 用途       | 仓库中可查                                                                     | 本机材料（相对于 artifacts/graduation）                       |
| ---------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| 论文与答辩 | [技术稿](thesis.md)、[六分钟讲稿](defense.md)                                  | delivery/index.html、delivery/thesis.pdf                      |
| 资产来源   | [建模档案](models/README.md)、[实物参考](references.md)                        | models/archive.csv、models/comparisons/index.html             |
| 机械解释   | [结构校准](mechanics.md)                                                       | mechanics/index.html、components.csv、strokes.csv、layers.csv |
| 测试复核   | [桌面实测](validation.md)                                                      | acceptance/summary.json、timing.csv、motions.csv              |
| 部署与管理 | [演示操作](../../.ai/demo-operations.md)、[服务端说明](../../server/README.md) | 正式库备份另存 artifacts/demo/backups，含敏感数据             |

论文技术稿按研究问题、系统与数据库、建模、可逆算法、渲染、实验和局限组织，可用于撰写正文章节。学校封面、声明、指导信息、引用样式和最终装订以学院模板为准。技术稿未纳入未经实施的用户调查。讲稿采用六分钟假设。

## 演示机预检

1. Windows 安装项目支持的 Node、npm、Java 17、MySQL 8 与 Git LFS，保留系统 .NET Framework 4.x。原生 Maven 可用项目缓存或将 MAVEN_HOME 指向已解压的 Maven 3.8.8。首次安装先拉取获准的 LFS 文件，在工程根目录用 CMD 执行 `npm ci`。首次构建应在联网环境完成。
2. 对照 [根目录说明](../../README.md) 和 [数据库说明](../../server/README.md) 检查本地环境配置与 MySQL 服务。已有数据库先备份。新环境需迁移并接入三件正式展品，不能用首次样例代替已经维护的配置。管理员账号和密码不放入讲稿或版本库。
3. 核对原始资源、运行模型、贴图、运动数据、灯光环境和解码器。用 `npm run demo:doctor` 检查依赖，保留完整的本机派生资源。缺少来源受限文件时，先从授权的本机归档恢复。Git 同步和 SQL 恢复都不会补齐这些文件。
4. 在根目录运行 `一键启动.cmd --check`，确认[商品接口](http://127.0.0.1:8089/api/v1/products)列出三件商品。再双击[一键启动.cmd](../../一键启动.cmd)，打开[展厅](http://127.0.0.1:5181/)与[管理页](http://127.0.0.1:5181/admin)。两个页面共用前端端口，重复启动会复用已登记服务。停止用 `一键启动.cmd --stop`，保留 MySQL。
5. 核查汽车无标识版、键盘开口与钢琴章节。演示前先加载汽车，关闭额外的三维标签页。投影仪或显卡切换后再次验证。不要在现场临时重装依赖或覆盖数据库。

## 备份和隔离恢复

先在 CMD 运行 `npm run demo:backup`，记录工具实际输出的备份目录。将 database.sql、metadata.json 和 resources.json 成组保管。SQL 含管理员密码散列及业务记录。资源摘要只能校验文件，须另行保管获准的 public 资源、模型母版和本机证据。源码与数据应记录为同一次交付的两个版本。

以下命令中的目录名需要替换为本机工具实际生成的名称。仅在确认目标为隔离空库 trees_x_restore_test 时执行首次恢复。

```bat
set "BACKUP=artifacts/demo/backups/实际备份目录名"
npm run demo:restore-check -- "%BACKUP%"
```

若已恢复过且保留原数据，只做只读复核。

```bat
npm run demo:verify-restored -- "%BACKUP%"
```

核对表、列、结构、行摘要和迁移记录。隔离管理测试会修改版本号，即使还原显示内容也可能造成摘要变化。保留差异记录，另选空白隔离环境重演。上述命令只演练恢复，不覆盖正式库。实际故障时先保全现库和日志，在独立实例核验后再据现场情况安排切换。

## 现场故障处理

| 现象               | 先做什么                                     | 仍未恢复时                                                                                             |
| ------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 启动失败           | 查看控制台与 artifacts/demo 对应运行目录日志 | 确认 5181、8089 的占用者及 MySQL 状态。仅停止本项目登记的服务                                          |
| 汽车等待较久       | 查看配置、下载、解析和场景准备阶段           | 检查 GLB 与贴图是否齐全，使用本地对照图继续说明                                                        |
| 图形设备丢失       | 等待恢复，确认选择与进度                     | 尝试 [WebGL2 展示](http://127.0.0.1:5181/?product=reventon&renderPipeline=webgl)，失败则打开本机图文稿 |
| 管理端提示版本冲突 | 保留草稿副本，重新读取最新版                 | 核对差异再编辑，不重置管理员或数据库                                                                   |
| 缺失模型或来源证明 | 对照清单确认版本和摘要                       | 只使用已获授权的本机素材，暂停对外分发不明资产                                                         |

## 交付边界

受测工作区含本机未提交的渲染调整。公开代码仓库、已安装数据库、受限资产和本机证据应分别保管。技术稿中的去标处理仅描述外观修改，未取得新增公开分发授权。正式公开前须逐项复核模型、贴图、参考图、截图和派生工程的许可。
