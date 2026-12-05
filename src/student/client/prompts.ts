import type { Translate } from './locales.ts'

/** Compose editable tutoring context from the selected course and its displayed official result. */
export function tutoringPrompt(t: Translate, course: { id: string; title: string }, answer?: { question: string; answer: string | string[]; grade: number | null; feedback: string }): string {
  return [
    t(answer ? 'tutorQuestionPrompt' : 'tutorCoursePrompt'),
    `${t('tutorCourse')}: ${course.title}`,
    `${t('tutorCourseId')}: ${course.id}`,
    ...(answer ? [
      `${t('tutorQuestion')}: ${answer.question}`,
      `${t('contentAnswer')}: ${Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer}`,
      `${t('contentScore')}: ${answer.grade ?? t('contentPending')}`,
      ...(answer.feedback ? [`${t('tutorFeedback')}: ${answer.feedback}`] : []),
    ] : []),
  ].join('\n')
}

/** Generate an interactive classroom from the current library selection in its native session. */
export function knowledgeGenerationPrompt() {
  return '请加载 study，使用 openmaic_generate 为教材库选中的课程制课，完整保留用户的教学要求。Host 上传教材附件并保存课堂；工具返回课堂地址后提供打开链接。'
}
