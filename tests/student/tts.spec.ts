import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ttsConfig } from '../../src/student/tts/config.ts'
import { clearTtsCache, detectSpeechLanguage, normalizeSpeechText, synthesizeCompanionSpeech } from '../../src/student/tts/service.ts'

beforeEach(() => { clearTtsCache() })

describe('companion host TTS service', () => {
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
})
