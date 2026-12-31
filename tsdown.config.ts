/** Build one Study package from the OpenMAIC fork and textbook modules. */
import { fileURLToPath } from 'node:url'
import { typertPlugin } from '@deepseek-ai/dsh-typert-generator/tsdown'
import { clientBundle } from './scripts/tsdown.client.ts'

const faces = clientBundle(import.meta.dirname, [], {
  hostPhase: true,
  lib: {
    entry: { study: 'lib/types/study.js', agent: 'lib/types/student/agent.js', openmaic: 'lib/types/student/openmaic/index.js' },
    plugins: [typertPlugin({ mode: 'package', faces: ['host'] })],
  },
})

function uniqueChunkName(chunk: { name: string; moduleIds: readonly string[] }): string {
  const base = chunk.name.replace(/[^A-Za-z0-9._-]/gu, '-')
  if (base !== 'schema' && base !== 'grade-band') return `client.${base}.js`
  const folder = chunk.moduleIds
    .map(id => /\/student\/([a-z0-9-]+)\/(?:schema|grade-band)\./u.exec(id.replaceAll('\\', '/'))?.[1])
    .find(Boolean)
  return folder ? `client.${folder}-${base}.js` : `client.${base}.js`
}

export default function build(inline: Parameters<typeof faces>[0]) {
  return faces(inline).map(config => config.platform === 'browser' ? {
    ...config,
    alias: { shiki: fileURLToPath(new URL('./src/client/shiki-stub.ts', import.meta.url)) },
    outputOptions: {
      ...(typeof config.outputOptions === 'object' && config.outputOptions ? config.outputOptions : {}),
      // Avoid Rolldown colliding on repeated `schema.ts` basenames (`client2.schema.js`) while keeping hash-free names for asyncChunkRequirePlugin.
      chunkFileNames: uniqueChunkName,
    },
  } : config)
}
