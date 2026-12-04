/** Parent-facing authorization copy, owned by the Student plugin. */
export const NS = 'studentOpenmaicSettings' as const
export const zh = {
  nav: 'Study',
  title: 'OpenMAIC 授权', description: '配置课程生成授权和账号自动续登',
  accessCode: 'accessCode', account: 'OpenMAIC 账号', password: 'OpenMAIC 密码',
  accessCodeHint: '用于课程生成授权，由 OpenMAIC 提供', accountHint: '用于登录和自动续期，填写已有课程所属的账号', passwordHint: '该账号的登录密码；accessCode 不能替代账号登录',
  storageHint: '保存在 DSH 凭据存储中，留空保留原值。保存后供后续请求使用，不会立即登录或生成课程',
  configured: '已配置', unconfigured: '未配置', save: '保存', saving: '正在保存', saved: 'OpenMAIC 配置已保存',
  saveFailed: '部分配置未保存，请重试仍有内容的字段', loadFailed: '无法读取配置，请重试', readOnly: '当前凭据不可编辑', retry: '重试', loading: '正在读取配置',
}
export const en: Record<keyof typeof zh, string> = {
  nav: 'Study',
  title: 'OpenMAIC authorization', description: 'Configure course access and automatic account renewal',
  accessCode: 'accessCode', account: 'OpenMAIC account', password: 'OpenMAIC password',
  accessCodeHint: 'Course generation access code supplied by OpenMAIC', accountHint: 'Used for login and renewal; use the account that owns your existing courses', passwordHint: 'The login password for this account; an accessCode does not replace account login',
  storageHint: 'Stored in DSH credentials. Leave blank to keep an existing value. Future requests use saved values; saving does not log in or generate a course.',
  configured: 'Configured', unconfigured: 'Not configured', save: 'Save', saving: 'Saving', saved: 'OpenMAIC settings saved',
  saveFailed: 'Some values were not saved. Retry the fields that still contain text.', loadFailed: 'Could not load settings. Retry.', readOnly: 'These credentials cannot be edited', retry: 'Retry', loading: 'Loading settings',
}
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap { studentOpenmaicSettings: keyof typeof zh }
}
