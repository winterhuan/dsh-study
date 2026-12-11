import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveTtsConfig, ttsConfig } from '../../src/student/tts/config.ts'
import { clearTtsCache, detectSpeechLanguage, normalizeSpeechText, synthesizeCompanionSpeech } from '../../src/student/tts/service.ts'

beforeEach(() => { clearTtsCache() })

describe('companion host TTS service', () => {
  it('marks editable TTS fields as volatile and unwraps live Volatile handles', () => {
    const dict = ttsConfig.dict ?? {}
    for (const field of ['mode', 'voice', 'baseUrl', 'apiKeyRef', 'apiKey', 'model', 'rate']) {
      expect(dict[field]?.meta?.volatile).toBe(true)
    }
    expect(dict.apiKey?.meta?.role).toBe('secret')
    const resolved = resolveTtsConfig({
      mode: { get: () => 'external', watch: () => () => {} } as never,
      baseUrl: { get: () => 'https://api.xiaomimimo.com/v1', watch: () => () => {} } as never,
      model: { get: () => 'mimo-v2.5-tts', watch: () => () => {} } as never,
      apiKey: { get: () => 'mimo-secret', watch: () => () => {} } as never,
    })
    expect(resolved).toMatchObject({ mode: 'external', baseUrl: 'https://api.xiaomimimo.com/v1', model: 'mimo-v2.5-tts', apiKey: 'mimo-secret' })
  })

  it('strips markdown, code blocks and URLs while detecting primary script', () => {
    const cleaned = normalizeSpeechText('## 提示\n请看 `27 + 8` 和 [说明](https://example.com) ```js\nconst x = 1\n``` 试着凑整十！')
    expect(cleaned).toBe('提示 请看 27 + 8 和 说明 试着凑整十！')
    expect(detectSpeechLanguage(cleaned)).toBe('zh')
    expect(detectSpeechLanguage('Hello Lily, how are you today?')).toBe('en')
  })

  it('delegates directly to browser speech when mode is browser or auto on non-darwin platforms', async () => {
    const signal = new AbortController().signal
    const browserReply = await synthesizeCompanionSpeech({ config: ttsConfig({ mode: 'browser' }), request: { text: '你好' }, signal })
    expect(browserReply).toEqual({ mode: 'browser' })

    const linuxAuto = await synthesizeCompanionSpeech({ config: ttsConfig({ mode: 'auto' }), request: { text: 'Hello' }, signal, platform: 'linux' })
    expect(linuxAuto).toEqual({ mode: 'browser' })

    await expect(synthesizeCompanionSpeech({ config: ttsConfig({ mode: 'local' }), request: { text: 'Hello' }, signal, platform: 'linux' })).rejects.toThrow()
  })

  it('enforces HTTPS/localhost on external mode, uses credentials, and serves cached replays', async () => {
    const signal = new AbortController().signal
    await expect(synthesizeCompanionSpeech({
      config: ttsConfig({ mode: 'external', baseUrl: 'http://remote.example.com/v1', apiKey: 'secret' }),
      request: { text: 'Hello' },
      signal,
    })).rejects.toThrow(/HTTPS/)

    const fetcher = vi.fn(async () => new Response(new Uint8Array([1, 2, 3, 4]), { status: 200, headers: { 'content-type': 'audio/mpeg' } }))
    const first = await synthesizeCompanionSpeech({
      config: ttsConfig({ mode: 'external', baseUrl: 'https://speech.example.com/v1', model: 'tts-1', voice: 'nova' }),
      request: { text: 'Hello world', rate: 1.1 },
      signal,
      resolveApiKey: async () => 'token-123',
      fetcher: fetcher as never,
    })
    expect(first).toEqual({ mode: 'audio', mediaType: 'audio/mpeg', data: Buffer.from([1, 2, 3, 4]).toString('base64'), cached: false })
    expect(fetcher).toHaveBeenCalledOnce()

    const second = await synthesizeCompanionSpeech({
      config: ttsConfig({ mode: 'external', baseUrl: 'https://speech.example.com/v1', model: 'tts-1', voice: 'nova' }),
      request: { text: 'Hello world', rate: 1.1 },
      signal,
      resolveApiKey: async () => 'token-123',
      fetcher: fetcher as never,
    })
    expect(second).toEqual({ mode: 'audio', mediaType: 'audio/mpeg', data: Buffer.from([1, 2, 3, 4]).toString('base64'), cached: true })
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it('uses chat/completions audio protocol and assistant-role target text for Xiaomi MiMo v2.5 TTS', async () => {
    const signal = new AbortController().signal
    const wavB64 = Buffer.from('RIFFtest').toString('base64')
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({
      choices: [{ message: { audio: { data: wavB64 } } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } }))
    const reply = await synthesizeCompanionSpeech({
      config: { mode: 'external', baseUrl: 'https://api.xiaomimimo.com/v1', model: 'mimo-v2.5-tts', voice: '冰糖', apiKey: 'mimo-key' },
      request: { text: '这道题我们一起再想想！', rate: 1 },
      signal,
      fetcher: fetcher as never,
    })
    expect(reply).toEqual({ mode: 'audio', mediaType: 'audio/wav', data: wavB64, cached: false })
    expect(fetcher).toHaveBeenCalledOnce()
    const [calledUrl, calledInit] = fetcher.mock.calls[0]!
    expect(calledUrl).toBe('https://api.xiaomimimo.com/v1/chat/completions')
    const headers = calledInit?.headers as Record<string, string>
    expect(headers['api-key']).toBe('mimo-key')
    expect(headers.authorization).toBe('Bearer mimo-key')
    const body = JSON.parse(String(calledInit?.body))
    expect(body.model).toBe('mimo-v2.5-tts')
    expect(body.messages).toHaveLength(2)
    expect(body.messages[0].role).toBe('user')
    expect(body.messages[1]).toEqual({ role: 'assistant', content: '这道题我们一起再想想！' })
    expect(body.audio).toEqual({ format: 'wav', voice: '冰糖' })
  })
})
