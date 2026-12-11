/** Parent-facing authorization copy, owned by the Student plugin. */
export const NS = 'studentOpenmaicSettings' as const
export const zh = {
  nav: 'Study',
  jevTitle: 'Jev 审核', jevBaseUrl: 'Jev Base URL', jevApiKey: 'Jev API Key', jevSave: '保存 Jev 配置',
  jevBaseUrlHint: '服务根地址，默认 https://api.typesafe.ai；自动追加 /v1/systemone',
  jevApiKeyHint: '留空保留原密钥；未配置时使用服务端 TYPESAFE_API_KEY',
  jevUrlInvalid: '填写完整的 HTTP 或 HTTPS 地址，不含账号、查询参数或片段',
  jevSaveFailed: 'Jev 配置未保存，请重试', writeOnly: '保存后隐藏', reset: '恢复默认',
  ttsTitle: '伴学数字人语音（TTS）', ttsMode: '语音合成模式', ttsModeHint: '自动模式优先本机离线语音，不可用时回退浏览器语音；只有选择外部模式才会上传文本到外部服务',
  ttsModeAuto: '自动（本机离线优先）', ttsModeBrowser: '仅浏览器语音', ttsModeLocal: '仅本机离线语音', ttsModeExternal: '外部语音接口（OpenAI 兼容）',
  ttsBaseUrl: '外部语音接口地址', ttsBaseUrlHint: 'HTTPS 或本机地址；标准接口自动追加 /audio/speech，小米 MiMo（如 https://api.xiaomimimo.com/v1）自动走 /chat/completions',
  ttsModel: '语音模型', ttsModelHint: '默认 tts-1；小米 MiMo 可填 mimo-v2.5-tts',
  ttsVoice: '默认音色（可选）', ttsVoiceHint: '留空自动按中英文匹配；本机可填 Tingting/Samantha，MiMo 可填 mimo_default/冰糖/茉莉/Mia，OpenAI 可填 alloy 等',
  ttsApiKey: '外部语音 API Key', ttsApiKeyHint: '留空保留原密钥；也可在 DSH 凭据配置 STUDY_TTS_API_KEY',
  ttsSave: '保存语音配置', ttsSaveFailed: '语音配置未保存，请重试',
  title: 'OpenMAIC 授权', description: '配置 Jev 审核、伴学语音与 OpenMAIC 课程授权',
  accessCode: 'accessCode', account: 'OpenMAIC 账号', password: 'OpenMAIC 密码',
  accessCodeHint: '用于课程生成授权，由 OpenMAIC 提供', accountHint: '用于登录和自动续期，填写已有课程所属的账号', passwordHint: '该账号的登录密码；accessCode 不能替代账号登录',
  storageHint: '保存在 DSH 凭据存储中，留空保留原值。保存后供后续请求使用，不会立即登录或生成课程',
  configured: '已配置', unconfigured: '未配置', save: '保存', saving: '正在保存', saved: 'Study 配置已保存',
  saveFailed: '部分配置未保存，请重试仍有内容的字段', loadFailed: '无法读取配置，请重试', readOnly: '当前凭据不可编辑', retry: '重试', loading: '正在读取配置',
}
export const en: Record<keyof typeof zh, string> = {
  nav: 'Study',
  jevTitle: 'Jev review', jevBaseUrl: 'Jev Base URL', jevApiKey: 'Jev API Key', jevSave: 'Save Jev settings',
  jevBaseUrlHint: 'Service root URL, default https://api.typesafe.ai; /v1/systemone is appended automatically',
  jevApiKeyHint: 'Leave blank to keep the saved key. Uses server TYPESAFE_API_KEY when no key is configured.',
  jevUrlInvalid: 'Enter an HTTP or HTTPS URL without credentials, query parameters or fragments',
  jevSaveFailed: 'Jev settings were not saved. Retry.', writeOnly: 'Hidden after saving', reset: 'Reset to default',
  ttsTitle: 'Companion voice (TTS)', ttsMode: 'Synthesis mode', ttsModeHint: 'Auto prefers local offline speech and falls back to browser speech; only External sends text to an external API',
  ttsModeAuto: 'Auto (local offline first)', ttsModeBrowser: 'Browser speech only', ttsModeLocal: 'Local offline only', ttsModeExternal: 'External speech API (OpenAI-compatible)',
  ttsBaseUrl: 'External speech Base URL', ttsBaseUrlHint: 'HTTPS or localhost URL; standard providers append /audio/speech, while MiMo (e.g. https://api.xiaomimimo.com/v1) uses /chat/completions',
  ttsModel: 'Speech model', ttsModelHint: 'Defaults to tts-1; use mimo-v2.5-tts for Xiaomi MiMo',
  ttsVoice: 'Voice (optional)', ttsVoiceHint: 'Leave blank to match Chinese/English automatically; e.g. Tingting/Samantha, mimo_default/Mia for MiMo, or alloy for OpenAI',
  ttsApiKey: 'External speech API Key', ttsApiKeyHint: 'Leave blank to keep the saved key; alternatively set STUDY_TTS_API_KEY in DSH credentials',
  ttsSave: 'Save voice settings', ttsSaveFailed: 'Voice settings were not saved. Retry.',
  title: 'OpenMAIC authorization', description: 'Configure Jev review, companion voice and OpenMAIC course access',
  accessCode: 'accessCode', account: 'OpenMAIC account', password: 'OpenMAIC password',
  accessCodeHint: 'Course generation access code supplied by OpenMAIC', accountHint: 'Used for login and renewal; use the account that owns your existing courses', passwordHint: 'The login password for this account; an accessCode does not replace account login',
  storageHint: 'Stored in DSH credentials. Leave blank to keep an existing value. Future requests use saved values; saving does not log in or generate a course.',
  configured: 'Configured', unconfigured: 'Not configured', save: 'Save', saving: 'Saving', saved: 'Study settings saved',
  saveFailed: 'Some values were not saved. Retry the fields that still contain text.', loadFailed: 'Could not load settings. Retry.', readOnly: 'These credentials cannot be edited', retry: 'Retry', loading: 'Loading settings',
}
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap { studentOpenmaicSettings: keyof typeof zh }
}
