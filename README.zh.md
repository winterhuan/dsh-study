---
description: "从所选教材页生成互动课程并保存 OpenMAIC 官方学习结果。"
kind: "package-bundle"
---

# @winterhuan/dsh-study

[English](README.md) | 中文

## 概述

选择已校对教材页，生成 OpenMAIC 互动课程，并从课程列表重新打开原课堂。Student 将所选正文和页图作为附件上传，保存课堂原回答、反馈和官方评分。已有学习档案可选。已导入教材继续保留，首次使用会清除旧学习记录和学习备份。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与待办](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用此包

在仓库根目录构建后，将包安装到独立的 DSH `0.2.2-rc.5` profile：

```sh
pnpm run build
dsh plugin --profile student-preview add .
```

安装层添加 Student Host、学习模式、知识库和课程侧栏。重新构建后重启 profile 并刷新浏览器。本地改动不会更新使用已发布 Git 版本的日常 profile。

### 生成并学习课程

1. 打开知识库，选择课文或单元、勾选页码，点击「生成互动课程」。可补充教学目标、节奏或检验题数。
2. Student 先在本地保存请求和材料快照。Agent 按教材与学段设计能引起好奇、鼓励参与并呈现收获的活动，将课程 ID、设计和本次制课要求传给 `openmaic_generate`，学习会话先展示完整制课要求。选择「确认生成」后，Host 上传所选教材并提交这份要求。也可以填写修改意见，核对新版后再生成，或选择「暂不生成」保留草稿。OpenMAIC 根据这些要求与附件生成教学步骤、互动和呈现。
3. 在课程卡片查询生成进度、重试失败请求或打开已就绪课堂。以后仍打开同一课堂。附件失败或明确提交拒绝可沿原记录重试；提交结果未知时阻止重交，以免生成重复课堂。
4. 在课堂提交回答后，点击「查看学习结果」。Student 读取并保存原题、原回答、反馈和官方评分。「未评分」与「暂无学习结果」分别显示。重复读取保留已有回答，并更新可用的官方反馈。

无需 Student CLI、DSH 地址、草稿文件、手动同步或完成标记。Student 不独立判分或推算掌握度。

### 在对话中辅导

在学习会话中提出具体问题，例如“帮我理解《我是什么》里云是怎样形成的”或“这道题我选了 B，为什么不对”。Agent 按 `openmaic-teach` 围绕当前问题提问和提示，需要时展示教学卡片、互动工具或单页幻灯片。已有课程可作为教材和题目来源；辅导不要求先生成整堂课，也不是制课的前置步骤。

课程旁的「聊聊这课」和学习结果中每题的「讲讲这题」会把课程或题目、原回答及已有官方反馈追加到当前输入框，保留已有草稿和附件。编辑后点击发送才开始辅导。教学卡片、互动工具和幻灯片直接显示在助手回复下方，互动工具和幻灯片可以展开查看。

卡片内的点击和作答不会自动传回助手；在聊天里说出观察或答案后，助手才能据此继续。卡片中的练习反馈不会保存为 OpenMAIC 官方学习结果。请求完整课堂时，仍从教材库选课并确认制课要求。

### 配置 OpenMAIC

在「插件 → 内置插件配置 → Study → OpenMAIC 授权」保存账号、密码和 accessCode。留空保留已保存值，凭据不回显到对话。Student 默认使用官方服务；保留已有课堂所属账号。

凭据通过 profile 的 DSH provider 解析，默认引用 `OPEN_MAIC_USER`、`OPEN_MAIC_PASSWORD` 和 `OPEN_MAIC_ACCESS_CODE`。Host 自动续期并核对学习者身份。`openmaic.requestTimeoutMs` 默认 30,000，`openmaic.operationTimeoutMs` 默认 120,000。`openmaic.pollIntervalMs` 默认 60,000，生成工具的 `openmaic.maxWaitMs` 默认 600,000。取消本地等待或等待超时会保留远端任务；用原课程 ID 即可续查。Host 按 [OpenMAIC 制课流程](https://github.com/THU-MAIC/OpenMAIC/blob/main/skills/openmaic/references/generate-flow.md) 提交教学要求和材料 ID，课程结果保留媒体警告。

打开课堂使用已安装 Chrome 的独立 profile 和官方登录流程。遇到登录挑战时保留窗口供账号所有者处理。`openmaic.browserProfileRoot` 默认是 `$DSH_HOME/student-openmaic-browser`，未设置 DSH_HOME 时为 `~/.dsh/student-openmaic-browser`。

### 导入课本照片

在「学习知识库」选择「课本管理」，即可导入照片、校对 Markdown 正文与裁剪配图。Study 0.5.7 与 Phone 0.1.10 将上传原图和解析请求一起保存，电脑在手机断开后继续处理；每个工作区最多同时解析 3 页，一页失败不阻断其他页。重复上传或补发同一请求不会再次解析。先更新电脑，再覆盖安装手机新版；旧版已收图但未排队的页面可用「解析待处理页面」补排。原图长期保留，已有修订与新解析候选稿分开保存。「审核并生成 / 重建知识目录」依次解析未处理页、审核正文、生成候选、审核并发布知识目录。失败保留候选与记录。有效页须连续、全部校对，并填写总页数后才能确认整本。误拍重复页可排除。书中确有的相同页可明确标记对应原页，仍分别计数。

知识目录自动处理默认关闭，累计 Jev 预算 `textbooks.reviewBudgetUsd` 默认为 0；服务端需要 `TYPESAFE_API_KEY`。预算按工作区累计，保留不确定请求的费用预留；调整预算不会清空历史费用。生成模型费用另计。`textbooks.autoProcess: true` 允许齐页且解析完成后自动处理，并在已发布来源改变后重建；失败任务不会自动重试。未返回的请求需点击明确标注可能再次计费的重试。此链路已用确定性模型验收，真实 Jev 识别质量需另行验证。

手机接口默认关闭。为 `student` Host 配置 `textbooks: { host: "具体局域网IP", port: 3082, certFile: "证书绝对路径", keyFile: "私钥绝对路径" }` 后，由同一进程提供 `/student/textbooks/v1` HTTPS 接口。管理网页可继续监听 `127.0.0.1:3082`。保留其他 Student 配置；不要向手机提供管理端凭据。在已授权学习会话中生成十分钟一次性配对信息，设备凭证只允许访问此工作区的课本与错题，并可撤销。

文件位于 `.study/textbooks/<book>/pages/<page>/`：`page.json` 指向 `original.*`、已确认 Markdown 和 `assets/*.png`。模型不可用或断线不会删除原图与人工稿；重启扫描持久化任务。解析使用当前会话所选视觉模型，可能产生模型费用。课本管理显示各状态页数；新解析任务保留模型、开始时间和「查看解析会话」入口，目录生成显示最近处理页的会话。课本解析、目录生成和错题识别均在工作区会话列表显示名称与页序，模型输入和提交保存在 DSH 会话记录中。旧任务未保存关联时不提供会话链接，也不会自动重新识别。

开发验收：构建后运行 `node tests/student/textbook-native.e2e.mjs`，使用临时工作区、独立 profile、TLS 与确定性视觉模型验证权限、原生工具限制、同步冲突和修订保留。真实教材正文与目录由项目的 Jev 审核流程保留逐项判断、源摘要和请求记录；测试夹具不证明识别准确性。

### 录入与整理错题

电脑「知识库」依次提供「课本书架」「错题书架」「课本管理」三个同级标签；手机书架在课本之后展示错题书架。数学、语文、英语等科目各有一本错题本。点击封面查看本学科题目与待处理录入；手机新建录入沿用当前科目。

手机「书架 → 错题书架 → 对应科目错题本 → 录入错题」拍整卷或单题，也可从相册导入。照片先保存在本机；点击识别后，电脑 Host 使用配对学习会话所选视觉模型提取题干、孩子答案和批改标记。错题照片显示识别状态、失败信息和「查看解析会话」入口；原生 Agent 仅能提交待核对候选，不自动解题、判分或收录。可手工补题、框选原题范围，核对后确认进入错题本。

电脑在「知识库 → 错题书架 → 对应科目错题本」查看、核对和搜索；课本阅读页可反查相关错题。关联从当前已确认课页或已审核章节、知识点中选择，保存正文和目录摘要以检测来源变化；变化后提示重新确认。关联可稍后补充，不自动生成教学或学习成绩。

在「知识库 → 课本管理 → 配对 Phone」生成十分钟配对码，统一授权课本与错题同步。旧课本授权不自动开放错题，需重新配对。手机可离线确认；Host 接收前显示仅本机。并发修改保留当前本机编辑并要求核对，失败不覆盖已确认内容。

每题只保留最新确认内容、必要原图和课本关联。未结束录入保留一份当前候选；「结束本次录入」删除未确认题目和无引用照片。移除不可恢复，不建历史版本或回收站。手机 Room 保存当前缓存和一份待同步编辑；Host 在现有受保护的 `records.sqlite` 保存题目，原图位于 `.study/mistake-sources/<batch>/pages/<page>/original`。仅保留防重试、冲突及删除同步所需的编号和修订标记。备份时同时保留数据库与来源目录。DSH 解析会话另行保留输入图像、模型输出和候选提交，不随结束录入或移除错题删除；其清理由 DSH 会话管理负责。

识别使用受限的原生会话；DSH 框架仍管理发送图片的附件缓存，业务清理不删除可能被其他会话引用的共享附件。单次录入最多 40 张照片，每张 20 MB、60 百万像素；每题最多 20 个原图范围和 20 条课本关联。识别质量需人工核对，失败或中断需明确重试，可能再次产生模型费用。

<a id="textbook-sources"></a>

<a id="use-the-knowledge-map"></a>
### 浏览教材来源

知识库连接已审核目录、整课 Markdown、概念关系和原页图片。来源变化或未审核时仍可阅读，但制课需要有效审核目录和已校对选页。浏览概念不会形成学习结果。

-----

<a id="understand-the-implementation"></a>
## 理解实现

本仓库基于 [THU-MAIC/dsh-openmaic](https://github.com/THU-MAIC/dsh-openmaic) 的 `09c1693cfe83224db89fdd4abd245ac9174d3a05` fork。[配置补丁](cordis.patch.yml)只挂载一个 Study 包。[OpenMAIC 工具](src/index.ts)直接注册，[教材与记录模块](src/student/index.ts)共用 Host，[同一个客户端](src/client/index.tsx)组合教材界面与教学卡片。无需安装或拦截另一个 OpenMAIC 插件。

<details>
<summary>实现细节——点击展开</summary>

[课程操作](src/student/records/courses.ts)在联系 OpenMAIC 前保存稳定请求身份和所选材料。[生成传输](src/student/openmaic/generation.ts)上传材料 ID、保留已受理任务并在继续时轮询。页图转换为 2,000 × 2,000 像素以内的 WebP，教材库原图保持不变。

[结果读取](src/student/openmaic/feedback.ts)核对原账号、课堂和回答身份。原回答变化时拒绝覆盖；后续读取未返回评价时保留已存评分。服务暂不可用时返回已保存结果并提示未刷新；账号或身份错误不会被缓存结果掩盖。

[记录库](src/student/records/store.ts)位于 `$DSH_HOME/student-records/<workspace-hash>/records.sqlite`，默认 home 为 `~/.dsh`。正常写入要求数据库位于 Agent 可写目录之外；教材文件仍在工作区。[存储说明](docs/storage-v2.zh.md)定义切换与持久化。

从 `@winterhuan/dsh-student` 切换时，先移除旧包安装层，再将 Study 加入同一 profile；保留 `student` Host 配置与 preset ID。数据库路径、凭据键、课程和任务 ID 均不变，继续使用已有切换标记。首次使用尚未切换的数据时，一次性清理旧课程、回答、评价和 Student 学习备份，保留已导入教材、页图、Markdown 和目录。切换标记保证再次启动不会删除新课程或结果。Student 不提供备份或恢复操作。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [Study 技能](knowledge/skills/study/SKILL.md)——趣味课程设计、选材与生成重试。
- [存储说明](docs/storage-v2.zh.md)——教材保留和课程结果。

<a id="model-experience"></a>
## 模型体验

### 课程生成

#### 模型可见内容

Student 沿用官方 `openmaic_generate` 的说明、生成参数、提示词和文本结果，增加必填的 `blockId` 关联选定的 Student 课程。传输适配负责鉴权附件和任务持久化。生成后，Agent 直接交付课堂链接和媒体警告。用户要求检查时，Agent 用 `study_course review` 读取课堂原始 JSON，对照教材和已确认要求判断是否有错误。Study 的系统指引要求 Agent 加载 `study`，按教材与学段设计活动，并将具体设计写进 `requirement`；技能全文不会自动附加到远端请求中。用户明确的风格、节奏和题数优先，制课无需加载对话教学或展示技能。Agent 补充说明时，本次制课要求仍完整保留在发出的请求中；合并指令超过 8,000 个 UTF-16 单元会报错，不会截断。已受理课程继续使用原要求与设计，重试不会重新设计课堂。生成成功不代表已验证互动行为或孩子的学习体验。

#### Token 影响

原生首轮快照覆盖工具和系统提示词，包括对话辅导与教材制课的技能入口。`openmaic-teach` 和展示技能按需加载，教材制课附件另行上传。固定密度估算不代表提供方计费或整课成本。

#### KV Cache 影响

技能按需加载，工具使用普通 DSH 历史。Student 不重写已有消息，也不启动独立的课程复核模型上下文。教材选页消息会将用户要求写入模型可见正文。

## 已知限制与待办

<a id="known-limitations-and-deferred-work"></a>

- 每课最多 20 页、8 MiB Markdown 和 32 MiB 转换后页图，单张页图最多 5 MiB。超限时需减少选页。
- 教学质量和官方评分由 OpenMAIC 与所用模型决定。Student 保存返回结果，不独立认证其正确性。
- 课程列表显示当前工作区学习者最近 80 门课程。写入由单个 Host 负责，不支持独立离线编辑。
- 切换会删除旧学习记录和学习备份，不提供原位降级或将旧备份合并进新结果。
- 浏览器播放需要已安装 Chrome。自动测试不证明课堂教学效果或手机离线行为。

<a id="dev-note"></a>
### 开发备注

无。
