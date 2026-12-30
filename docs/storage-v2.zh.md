---
description: "每工作区受保护 SQLite 的归属、关系化学习记录与 schema v6 事务迁移。"
---

# Student 存储

[English](storage-v2.md) | 中文

## 摘要

Study 将结构化学习记录保存在每个规范化工作区独立的受保护 SQLite 数据库中。教材媒体和已确认课文内容仍保存在工作区；对话和教学卡片仍由 DSH 原生会话管理。数据库使用 schema 版本 6。

## 目录

- [存储归属](#ownership)
- [记录模型](#records)
- [迁移到 v6](#migration)
- [备份与降级](#backup)
- [延伸阅读](#further-exploration)

<a id="ownership"></a>
## 存储归属

[记录库](../src/student/records/store.ts)按规范化工作区打开 `$DSH_HOME/student-records/<workspace-hash>/records.sqlite`；默认 home 为 `~/.dsh`。普通 Agent 不能写入该路径。Host 核对工作区归属、沙箱策略和已观察的记录修订号。SQLite 启用外键、WAL 和完整同步提交。

教材元数据、已审核目录、课文、知识关系、页面正文和文件身份保存在 SQLite。原图、已确认 Markdown 和其他媒体仍位于 `.study/textbooks/`。教材替换日志用于恢复单文件编辑中断，不是数据库备份。

原生 DSH 会话负责对话消息、材料附件和教学卡片。Study 不把这些消息复制到学习数据表。

<a id="records"></a>
## 记录模型

Host 按事实归属和关系保存持久记录。教材音频引用共享文件记录；转写分句和逐词时间引用音频修订。互动课程引用所选教材页和音频，并保留外部任务身份与官方课堂结果。

题库、练习册和试卷共用题目记录。试卷和练习册按顺序保存题目引用。作答活动和答案保留活动身份、答案状态、作答时观察到的题目修订及满分。错题引用单次作答，因此同一题多次答错会保留为不同证据。改判历史、知识点关联和同步修订分别保存。

学习档案、课文与课堂进度、辅导评价、每日和周期勾选、阅读记录、积累本条目和奖励收据分别保存。掌握状态摘要、到期队列和工作台建议由证据计算，不另存重复统计。

<a id="migration"></a>
## 迁移到 v6

打开空数据库时初始化 schema v6。打开受支持的 schema 版本 2、3、4 或 5 时，Host 在一个 SQLite 立即事务中执行迁移。迁移保留受支持的教材、课堂、练习册、题目、作答、错题、档案和复习数据，并将其迁移为关系化记录。稳定试卷身份使旧作答和回执引用仍可解析。

Host 在设置 `user_version` 为 6 并提交前检查外键与 SQLite 完整性。若解码、校验或约束失败，事务回滚且数据库版本不变。再次打开 v6 数据库不会重复迁移。不支持的版本会被拒绝且原记录不变；不支持降级。

<a id="backup"></a>
## 备份与降级

Study 不提供应用内备份、恢复或降级流程。部署会执行迁移的版本前，请在应用外备份数据库及工作区内归属 Study 的教材文件。迁移成功后数据库前进到 v6，不要再用旧版本包打开。

<a id="further-exploration"></a>
## 延伸阅读

- [包说明](../README.zh.md)——安装、模型交互和包限制。
- [教材记录](../src/student/records/textbooks.ts)——教材文件元数据与内容归属。
- [学习档案](learning-profile-spec.zh.md)——证据推导状态与权限检查。
- [考试与测验](exams-spec.zh.md)——可编辑试卷、作答、Phone 回收和家长核验。

## 开发备注

schema 创建和迁移由 `src/student/records/` 及 `src/student/` 下的领域存储负责。
