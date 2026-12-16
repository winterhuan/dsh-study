---
description: "学习动作三层分流、对话去串行往返、本地确定性练习器、快慢模型路由与多步微题包规格。"
---

# 极速响应学习链路规格

[English](responsive-learning-spec.md) | 中文

## 摘要

学习交互按是否需要模型深度思考分为三层：纯本地确定性练习（零模型等待）、低串行往返的对话辅导与后台预取、以及按需升格的深度诊断。所有优化保持真实作答证据、先独立尝试再提示与不虚构掌握率的教学底线，降低等待的同时提升专注度与辅导精准度。

## 目录

- [质量红线与三层分流](#tiers)
- [对话链路去串行往返](#dialogue-latency)
- [本地确定性练习器与证据直写](#local-practice)
- [后台预取与快慢模型路由](#fast-model-prefetch)
- [多步微练习包](#practice-pack)
- [验收](#acceptance)
- [延伸阅读](#further-exploration)
- [开发备注](#dev-note)

<a id="tiers"></a>
## 质量红线与三层分流

任何提速方案均须坚守四条底线：

- 只有学习者实际提交的文字、算式、演算图或录音才能记为学习证据；仅录音未核对文字时结果固定为 `unknown`，绝不虚构发音分、书写分或掌握率。
- 坚持「独立尝试 → 最小提示 → 讲理补漏 → 迁移巩固」；凡使用提示后再答对的记录必须标记 `hint: 'assisted'`，未用提示独立答对才标记 `hint: 'independent'`。
- 开放诊断与深度追问不降级：手写演算图诊断、复杂数学应用题引导、错因深挖、写话与习作修改、阅读概括与角色对话仍由模型负责。
- 历史对话消息中的听读与朗读背诵卡片保持原样可读，所有新增存储和设置保持向后兼容。

十二类学习动作按以下三层执行：

- **A 类（零模型启动与逐句自查）**：`audio`（听读）与 `recitation`（语文／英语朗读与阶梯背诵）直接在工作台本地练习态打开并提交记录，不再为了显示卡片而触发主对话开场白；遇到难点可一键带当前句转入对话请老师讲解。
- **B 类（本地原生确定性练习器 + 按需升格 AI）**：英语生词（听音拼读、看义拼写）、语文字词（认读辨析、语境听写）、数学方法本（遮结论自测）以及单题／分组错题的首轮独立重做，直接在本地秒开、分级提示、确定性核对并直写学习证据。英语造句、语文造句仿用、数学辨析找错与情境套用，以及答错、附带演算草稿图或主动点击「请老师讲这题」的题目，自动携带精准上下文升格至主对话由模型接管。
- **C 类（低延迟模型引导）**：`passage`（课文伴学与针对练习）、`math-example`（例题步步推）、`math-variant`（变式一练）、`roleplay`（分角色对话）、`writing`（写话与写句仿写）继续使用主对话辅导，通过砍掉串行往返、按需附图、可选快模型与多步微练习包压缩等待时间。

<a id="dialogue-latency"></a>
## 对话链路去串行往返

1. **单步记录学习反馈**：`answerTutoring` 在提交作答消息时，由 Host 直接附带当前作答允许的 `concepts`、`targets`、`submittedTargetId` 与 `audioOnly` 结构化范围。模型在辅导回复后只需调用一次 `study_learning_feedback` 即可写入评估，省去先 inspect 再写入的额外一轮模型往返。工具执行侧仍保留全部合法性校验，并对旧消息保留仅传 `attemptId` 的检查模式。
2. **消除首轮双 Skill 空跑**：将核心教学原则、作答提交契约与一步反馈规则精简内置于 `student` preset 的系统提示词中，首轮辅导直接展开，不再强制连续调用两次 Skill 工具读取说明书；`openmaic-teach` 与 `openmaic-render` 技能文档继续保留，供复杂互动场景按需查阅。
3. **按需附带原图**：语文与英语纯文本课文默认仅发送已核对正文，不再默认附带最多八张整页高清原图；数学课文、例题、变式、角色对话插图、看图写话以及错题裁图继续保留原图支持。分组错题升格进对话时按需携带首道题目裁图，避免首轮多模态历史过载。

<a id="local-practice"></a>
## 本地确定性练习器与证据直写

Host 在 `studentRecords` SQLite 中新增 `practice_attempts` 表与受控 Remote 方法 `student.practice`，支持三类操作：

- `prepare`：校验所选教材、词本、错题或音频修订号，一次性返回前端练习器所需的题项、规范化答案规则、分级本地线索与音频／分句信息，不触发模型请求。
- `record`：接收幂等 `requestId` 与学习者真实作答，服务端复核来源修订号并在客观题型上执行确定性二次核验（复用 `exams/scoring.ts`、`exams/math-check.ts` 与字符差异比对），将仅录音作答固定为 `outcome: 'unknown'` 后持久化写入。
- `prefetch-variant`：在学习者本地重做原错题期间，允许后台通过隔离会话预生成一道同类变式题并缓存于内存，不提前写入正式记录；若学习者放弃或取消则立即中止并丢弃。

`practice_attempts` 的记录以 `source: 'practice'` 并入 `StudentProfile.evidence()`，自动驱动学习档案统计、薄弱点推荐、生词／字词／方法本／错题巩固状态以及成长探险册印记；学习档案筛选器新增「即时练习」来源标签。

客户端工作台新增本地练习态 `PracticeRunner`：

- 直接复用现有 `ListeningPractice` 与 `RecitationPractice` 组件承载听读与朗读背诵；
- 英语生词提供本地 TTS 朗读、隐藏拼写输入、三级递进线索（自然拼读组合 → 首尾字母 → 教材原句挖空）与逐字差异反馈；
- 语文字词提供教材原句语境播报、认读自查与听写比对，并保留「线上打字不等同手写」提醒；
- 数学方法本提供遮结论自测、算式等价核对与逐步提示；
- 错题重做展示已确认题干、按需裁图、竖式作答与草稿图工具；有确定性答案时答对秒切下一题或即时挑战预取好的同类变式题，答错、开放题或附带演算图一键带当前作答升格至主对话；整组结束后汇总错题，支持一键请老师集中补讲。

<a id="fast-model-prefetch"></a>
## 后台预取与快慢模型路由

「插件 → 内置插件配置 → Study」新增可选且热生效的「快速互动模型」配置（`fastModel.provider` 与 `fastModel.model`，均使用现有 DSH Provider 与凭据，不引入外部审核服务）。留空或仅填一项时自动回退当前学习会话的主模型，无需重启即可生效。

快模型仅用于低延迟轻量任务：错题后台同类变式题预取、以及练习器中的轻量即时提示与初审。手写演算图多模态诊断、复杂数学例题推导、看图写话与作文修改、整卷出题与纸面识别仍严格使用主会话所选强模型。

<a id="practice-pack"></a>
## 多步微练习包

为避免模型在多小题练习中每轮重复手写整段 HTML，OpenMAIC 工具集新增轻量声明式工具 `study_practice_pack`，专用于一次下发 1–5 道结构化小题（选择、填空、计算），每题附带题干、可选标准答案与判分规则、至多三级本地最小提示与可选 `MathDiagramSvg` 矢量图参数。

客户端以原生组件渲染微练习包，严禁提前展示后续题目：点击「提示」立即展开下一级本地提示并标记为 `assisted`；对于客观题，客户端只提交来源身份与学习者作答（不提供判题规则），由 Host 依据当前材料或同一会话中已成功的练习包结果重建题目和确定性判题规则，写入 `practice_attempts` 后返回核验结果；相同请求重试会先返回已存回执，不重读来源材料。核验答对后自动解锁下一题，连续答错或遇到开放题一键将题目与作答提交主对话由老师接管。需要十格阵、数轴、剪拼等动态交互演示时继续使用 `openmaic_render` 与 `openmaic_widget`。

<a id="acceptance"></a>
## 验收

- 对话模式下提交一次练习作答，确认消息内联了允许的 `concepts` 与 `targets`，模型单次调用 `study_learning_feedback` 即可写入记录，不再出现先检查再写入的两步往返；旧消息仅传 `attemptId` 的检查路径仍可用。
- 在工作台打开听读、朗读背诵、英语生词（拼写／听音）、语文字词（认读／听写）、数学方法本（遮结论自测）及错题重做，确认无需等待模型响应即可开始与切题，提交后在学习档案「即时练习」与成长探险册中出现对应真实证据；使用本地提示后答对准确记录 `hint: 'assisted'`，仅录音记录 `outcome: 'unknown'`。
- 在本地错题重做中答错或点击「请老师讲这题」，确认一键携带原题、当前错答与关联课页进入主对话；答对后预取命中的同类变式题可立即作答。
- 在 Study 设置页保存或清空 `fastModel` 配置，确认热生效且未配置时自动回退主模型。
- 渲染 `study_practice_pack` 多题卡片，确认逐题解锁不泄底、本地提示零等待、客观题秒判并留存证据。
- 在 `plugins/dsh-study` 运行 `pnpm run typecheck`、`pnpm run build`、`pnpm test`，并在父仓库运行 `pnpm run doc-sync` 与 `pnpm run hygiene`。

<a id="further-exploration"></a>
## 延伸阅读

- [对话辅导与练习规格](tutoring-spec.zh.md)——教具作答、最近学习与历史指导练习。
- [学习工作台与个人档案规格](learning-profile-spec.zh.md)——右侧工作台布局与真实证据聚合。
- [学习流引导、模式分层与轻量化听读规格](learning-flow-spec.zh.md)——冷启动起步引导与轻量化听读。
- [伴学数字人引导学习规格](learning-companion-spec.zh.md)——伴学语音与情境引导。

<a id="dev-note"></a>
## 开发备注

Host 侧实现位于 `src/student/practice/`、`src/student/fast-model/`、`src/student/remote-service.ts`、`src/student/profile/` 与 `src/practice-pack.ts`；Client 侧实现位于 `src/student/client/practice-runner.tsx`、`src/student/client/fast-model-settings.tsx`、`src/student/client/workbench.tsx` 与 `src/client/PracticePackCard.tsx`。
