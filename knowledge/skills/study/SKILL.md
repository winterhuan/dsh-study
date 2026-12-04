---
name: study
description: 从 Student 教材库选定的材料生成互动课程，或在生成中断后继续同一课程。
---

# 生成教材互动课程

从教材库的制课消息取得课程 ID 和用户要求。缺少选材信息时，用 `study_course action=list` 查找课程，再用 `action=read` 核对范围和原要求。

调用 `openmaic_generate`，将课程 ID 传入 `blockId`，完整教学要求传入 `requirement`。保留用户指定的目标、互动方式、节奏和题数；其余教学步骤交给 OpenMAIC 设计。仅在用户明确指定时传入语言、联网、图片、视频、语音或生成模式等可选参数。Host 自动附上已选教材的正文和页图，不用将原文粘贴进指令。

工具内部等待生成并保存课堂，成功后返回 Classroom ID 和 Classroom URL。将真实返回的课堂链接提供给用户。等待超时或中断后，沿用同一 `blockId` 和原参数调用，继续原任务；遇到提交结果未知等错误时说明原因，不创建替代课程。

制课无需加载 `openmaic-teach` 或展示技能；它们用于当前对话中的辅导与展示。课程打开、继续学习和结果回看由 Student 界面负责。
