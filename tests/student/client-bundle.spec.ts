import { mkdtemp, rm } from 'node:fs/promises'
import { isBuiltin } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'tsdown'
import { expect, it } from 'vitest'
import { CLIENT_CHUNK_FILE } from '../../scripts/modules/src/chunks.ts'
import studentBuild from '../../tsdown.config.ts'

it('builds the Student Client without Node modules unavailable in the browser loader', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'student-client-bundle-'))
  try {
    const [client] = studentBuild({ env: { DSH_BUILD_FACE: 'client' } })
    // Build current source through the production Client config, independently of earlier tsc outputs.
    const bundles = await build({ ...client, config: false, workspace: false,
      cwd: fileURLToPath(new URL('../..', import.meta.url)), entry: { client: 'src/client/index.tsx' },
      outDir, write: false, report: false, logLevel: 'silent' })
    try {
      const chunks = bundles.flatMap(bundle => bundle.chunks).filter(chunk => chunk.type === 'chunk')
      const entry = chunks.find(chunk => chunk.fileName === 'client.js')
      expect(entry).toBeDefined()
      // Lazy chunks keep Three.js and @openmaic/renderer out of the initial client entry.
      expect(chunks.some(chunk => chunk.fileName.includes('avatar-3d'))).toBe(true)
      // Every split chunk emitted beside client.js must satisfy DSH's client-modules chunk filename contract.
      expect(chunks.filter(chunk => chunk.fileName !== 'client.js' && !CLIENT_CHUNK_FILE.test(chunk.fileName)).map(chunk => chunk.fileName)).toEqual([])
      // Dynamic imports must be rewritten to require.async so the browser loader fetches lazy chunks on demand.
      expect(entry!.code).toMatch(/require\.async\((['"`])\.\/client\.avatar-3d\.js\1/u)
      expect(entry!.code).toMatch(/require\.async\((['"`])\.\/client\.practice-runner\.js\1/u)
      expect(entry!.code).toMatch(/require\.async\((['"`])\.\/client\.PracticePackCard\.js\1/u)
      expect(Buffer.byteLength(entry!.code, 'utf8')).toBeLessThan(1_500_000)
      expect(chunks.flatMap(chunk => [...chunk.imports, ...chunk.dynamicImports]).filter(isBuiltin)).toEqual([])
    } finally {
      await Promise.all(bundles.map(bundle => bundle[Symbol.asyncDispose]()))
    }
  } finally {
    await rm(outDir, { recursive: true, force: true })
  }
})
