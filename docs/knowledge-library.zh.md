---
description: "一级知识库导航、SQLite 索引约定与 Jev 审核流程。"
---

# 融合知识库

[English](knowledge-library.md) | 中文

## 摘要

从 `student-knowledge` 一级主面板浏览已导入课本、整课正文、知识地图与学科错题书架，并在「课本管理」完成课本录入、校对、手机配对和 Jev 审核。互动课程进度保留在学习侧栏查看。

当前关系见[题目、作答和错题记录](mistakes-exams-rework-plan.zh.md#record-relationships)。知识图谱连接题目、课文和学习者知识点，支持从错题查看相关学习内容。

## 目录

- [一级知识库导航](#navigation)
- [索引约定](#index-contract)
- [Jev 接入](#jev-integration)
- [验收](#acceptance)
- [延伸阅读](#further-exploration)
- [开发备注](#dev-note)

<a id="navigation"></a>
## 一级知识库导航

主入口 `student-knowledge` 复用原生 main slot、Session 授权与 resource 生命周期。DSH 一级菜单「知识库」保留「课本书架」「错题书架」「课本管理」三个同级标签。

课本书架采用 B 方案：搜索、学科筛选与刷新在同一工具栏，桌面使用两列课本卡片，窄窗口折为单列。搜索范围跟随学科筛选，支持课本、单元、课文和知识点。卡片显示目录状态与正文校对进度：已确认且有正文的页数除以预计总页数与已录入有效页数的较大值，不表示目录审核进度或学习掌握度。点击课本后继续进入目录、整课阅读和知识地图。「错题书架」负责按学科整理和核对错题；「课本管理」负责录入、校对、手机配对和工作区设置。

<a id="index-contract"></a>
## 索引约定

已审核目录 `.study/textbooks/<bookId>/knowledge.json` 定义教材页、课文和概念。Host 会依据当前页内容校验目录。SQLite 保存关系化教材记录、学习者知识点、来源映射和已核对关联；它不会取代作为已审核目录的文件。

- `pages`：全部有效源页的 ID、原图 SHA-256、正文 SHA-256、正文路径和原书顺序。
- `lessons`：稳定 ID、单元、标题、连续有序的 `pageIds` 和 `supplemental` 标记。每个源页恰好归属一次。
- `concepts`：稳定 ID、名称、定义、例子、理解基础、相关知识点 ID，以及有效的课文／源页引用。
- `review`：Jev 模型、审核时间、精确请求摘要、最低得分与阈值（至少 0.7）。`candidateSha256` 是 `JSON.stringify({ bookId, pages, lessons, concepts })` 的 SHA-256。

Host 校验结构、候选摘要和当前源内容。缺失、未通过、过期与损坏分别展示；这些状态不启用课文分组和知识关系，原页保留可读。原图读取还校验实际字节摘要。摘要用于检测内容漂移，不是对可写本机文件的密码学签名；工作区文件仍是信任边界。

目录枚举只读取记录路径，不展开处理与审核记录；打开具体记录时仍校验其内容。图片与正文按准确版本单独读取，整本目录不携带图片。配图逐步加载，失败保留已显示正文和配图，提供重试。取消后丢弃迟到响应；切换工作区重新建立选中状态。路径由现有 textbook store 和原生文件系统约束，子会话不能使用主会话的读取入口。

重建时，正文未变的页面必须保留已审核的知识点，可通过已知别名或来源和释义相同的唯一对应关系识别。系统合并同课内名称与定义一致的知识点，数学另按明确的同义表跨课归并。归并后保留来源页、重定向相关知识点，再审核最终目录。漏项会阻止发布。

教材更新、练习页和已确认错题的关联调整在同一笔事务中完成。课文按来源页双向唯一匹配，知识点还需在相同课文和页面上名称等价或释义、示例和基础均相同。仅改名或调整顺序时可沿用原 ID。无法确定的引用留待核对。仅修改关联不会增加作答次数。

课文和[同步练习题](workbooks-spec.zh.md#skills)共用 `knowledge_points`。`textbook_knowledge_points` 将教材中的描述关联到学习者和学期内的知识点，`textbook_concept_sources` 标明课文和页码。审核摘要用于检查内容变化，原图缺失不影响已确认的关联。

<a id="jev-integration"></a>
## Jev 接入

Student 在课本管理中提供整本处理入口，手机可离线排队请求。任务、逐页生成检查点和审核报告保存在课本目录；工作区累计费用与成功响应保存在 `.study/textbooks/.review/ledger.json`。服务端先以 CAS 预留整次请求预算，再发送 Jev 请求；相同成功请求复用结果，中断或无效响应不静默重发。旧项目脚本位于父仓库 `phone/scripts/textbooks/`，使用独立的项目账本，不能与运行时预算混算。密钥仅保存在插件密钥配置或服务端环境变量（`TYPESAFE_API_KEY`）中。

Agent 每次读取一页及相邻上下文，提交章节标签和知识点候选；连续相同标签合并为整课。Jev 先通过支持／无关对照，再审核正文、标题、边界、知识覆盖、概念依据与关系。全部已确认来源及原审核凭据有效时，复用未变的正文和章节判断。低于 0.7 的项目须经独立复核并留存证据；原分不改写。同义性不成立时保留独立条目，不成立的关联单独移除。每个教学章节须有知识点，全部页面恰好归属一次，发布前重新检查来源。每页正文上限 24000 字符，超限停在待校对；任务替换、源变更、未返回请求和预算不足分别保留状态。候选不修改学生掌握度。

整本处理要求配置 Jev 密钥（`textbooks.jevApiKey` 或 `TYPESAFE_API_KEY`）和正数 `textbooks.reviewBudgetUsd`（默认 `1`）；`textbooks.autoProcess` 默认为 `true`。启用后，齐页且解析完成的书自动处理，已发布来源改变后可重建。失败任务只接受明确重试；新任务重新生成候选，成功审核缓存继续复用。运行时 Jev 预算与生成模型费用分别计算；只读浏览不调用模型。确定性流程测试不证明真实教材识别准确率。

教材与练习册审核优先使用 `textbooks.jevProxyUrl`，其次使用 `TYPESAFE_PROXY_URL`。代理应为不含凭据的 HTTP(S) 根地址。未指定专用代理时，官方端点读取 `HTTPS_PROXY`、`NO_PROXY`（小写优先）。代理失败不会自动直连重试。

<a id="acceptance"></a>
## 验收

运行 `pnpm run typecheck`、`pnpm run build:client` 和 `pnpm test`。后端测试覆盖索引缺失、审核不足、源文变化、候选篡改、页序、原图替换、路径越界、排除页及冷会话；客户端测试覆盖整课、出处、搜索、无关联、过期索引、配图失败重试和迟到响应。

真实 DSH 验收使用 `STUDENT_TEST_PORT=13092 STUDENT_TEST_TEXTBOOKS=<workspace>/.study/textbooks node tests/student/textbook-web.mjs`。此命令将课本复制到独立临时 profile，采用确定性模型；启动日志打印临时根目录，其 `server.log` 包含认证入口。检查桌面、窄屏和浅色／深色主题，不要替换日常 profile 的远程安装包。

<a id="further-exploration"></a>
## 延伸阅读

- [包说明](../README.zh.md)——课本导入、Jev 配置与错题录入。
- [存储说明](storage-v2.zh.md)——记录库与 `.study/textbooks/` 文件归属。

<a id="dev-note"></a>
## 开发备注

无。
