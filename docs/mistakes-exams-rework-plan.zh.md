---
description: "教材题目、练习册、试卷、答案和错题的当前关系归属。"
---

# 题目、作答和错题记录

[English](mistakes-exams-rework-plan.md) | 中文

## 摘要

Study 将可复用题目内容与试卷、练习章节、作答活动和答案证据分开保存。已确认错题关联一条经过核验的答案记录。本页描述当前记录关系；用户流程见[考试规格](exams-spec.zh.md)和[练习册规格](workbooks-spec.zh.md)。

## 目录

- [记录关系](#record-relationships)
- [试卷与作答行为](#paper-and-attempt-behavior)
- [迁移](#migration)
- [开发备注](#dev-note)

<a id="record-relationships"></a>
## 记录关系

```mermaid
erDiagram
    textbooks ||--o{ lessons : contains
    lessons ||--o{ lesson_knowledge_points : teaches
    knowledge_points ||--o{ lesson_knowledge_points : links
    questions ||--o{ question_knowledge_points : maps
    knowledge_points ||--o{ question_knowledge_points : assesses
    papers ||--o{ paper_questions : orders
    questions ||--o{ paper_questions : uses
    attempts ||--o{ answers : records
    questions ||--o{ answers : identifies
    answers ||--o| mistakes : supports
```

题库拥有可复用题目内容。试卷拥有有序题位和试卷专属评分规则。练习章节拥有练习组织关系。作答记录代表一次独立学习活动；答案行保存题位、回答、判定、分数和作答时观察到的题目修订。知识关联必须明确；无法可靠识别来源时可以保留待核对状态。

<a id="paper-and-attempt-behavior"></a>
## 试卷与作答行为

试卷保持可编辑。开始作答时会记录答案题位和满分。修改当前试卷不会替换已保存答案或改判历史。交卷前若题目修订或分值发生变化，Host 会要求家长核验，不会自动评分。每条确认错误或部分正确的答案都可以支持独立错题记录；同一道题的多次错误会保留为不同证据。

<a id="migration"></a>
## 迁移

Host 在一个 SQLite 立即事务中将受支持的 schema 2 至 5 迁移到 schema v6。提交前检查外键和数据库完整性。迁移失败会回滚且不推进 `user_version`；再次打开 v6 不会重复迁移。不支持的版本会被拒绝，原记录不变。

<a id="dev-note"></a>
## 开发备注

记录结构和迁移由 `src/student/records/` 与 `src/student/exams/` 负责。
