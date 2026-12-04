export const NOW = Date.parse('2026-10-05T09:00:00+08:00')
export const MINUTE = 60_000
export const DAY = 86_400_000
export const setup = {
  action: 'setup', profile: {
    nickname: '小禾', schoolAlias: '学校A课程', region: '上海市', grade: 2, term: 'first', schoolYear: '2026–2027', schoolSystem: 'five-four',
    parentConfirmation: '家长确认：使用上述学期档案。',
  },
} as const
