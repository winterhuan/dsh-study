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

export default function build(inline: Parameters<typeof faces>[0]) {
  return faces(inline).map(config => config.platform === 'browser' ? {
    ...config,
    alias: { shiki: fileURLToPath(new URL('./src/client/shiki-stub.ts', import.meta.url)) },
    outputOptions: { ...config.outputOptions, inlineDynamicImports: true },
  } : config)
}
