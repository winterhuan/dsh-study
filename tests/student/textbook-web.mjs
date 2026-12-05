/** Isolated browser acceptance server; never reads daily profiles or real learner files. */
import { execFile, spawn } from 'node:child_process'
import { mkdtemp, mkdir, writeFile, realpath, cp } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
const exec = promisify(execFile)
const root = await mkdtemp(join(homedir(), '.student-textbook-web-'))
const cwd = join(root, 'workspace')
await mkdir(cwd)
const port = Number(process.env.STUDENT_TEST_PORT ?? 0)
if (!Number.isSafeInteger(port) || port !== 0 && (port < 1024 || port > 65534)) throw new Error('Invalid preview port')
if (process.env.STUDENT_TEST_TEXTBOOKS) {
  await mkdir(join(cwd, '.study'))
  await cp(await realpath(process.env.STUDENT_TEST_TEXTBOOKS), join(cwd, '.study/textbooks'), { recursive: true, errorOnExist: true, force: false })
}
const dshBin = await realpath(process.env.STUDENT_TEST_DSH_BIN ?? (process.platform === 'win32' ? join(dirname(process.execPath), 'node_modules/@deepseek-ai/dsh/lib/bin.js') : (await exec('which', ['dsh'])).stdout.trim()))
const env = { ...process.env, DSH_HOME: join(root, 'home'), DSH_AGENTS_HOME: join(root, 'agents'), DSH_TELEMETRY_DISABLED: '1', STUDENT_TEST_DSH_BIN: dshBin, TYPESAFE_API_KEY: 'textbook-fixture-only' }
const dsh = (...args) => exec(process.execPath, [dshBin, ...args], { cwd, env, timeout: 120000, maxBuffer: 16 * 1024 * 1024 })
await dsh('--profile', 'textbook-web', '--from-default-profile', 'web', '--dump-config')
const npm = process.platform === 'win32' ? [process.execPath, [join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js')]] : ['npm', []]
const packed = JSON.parse((await exec(npm[0], [...npm[1], 'pack', '--ignore-scripts', '--json', '--pack-destination', root], { cwd: fileURLToPath(new URL('../..', import.meta.url)) })).stdout)[0]
await dsh('plugin', '--profile', 'textbook-web', 'add', join(root, packed.filename))
const cert = join(root, 'cert.pem'), key = join(root, 'key.pem'), patch = join(root, 'web.patch.json')
await exec('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'])
await writeFile(patch, JSON.stringify([
  { id: 'workspace-controller', config: { documentsDirectory: cwd } },
  { id: 'student', config: { textbooks: { host: port ? '127.0.0.1' : '', port: port ? port + 1 : 3082, certFile: cert, keyFile: key, reviewBudgetUsd: 1, autoProcess: true, pollIntervalMs: 1000 } } },
  { id: 'agent-default-model', config: { provider: 'textbook-fixture', model: 'textbook-fixture' } },
  { id: 'agent-preset-registry', config: { default: 'student' } },
  { id: 'session-title-llm', disabled: true }, { id: 'session-telemetry-otel', disabled: true },
  { insert: [{ id: 'textbook-test-fixture', name: fileURLToPath(new URL(process.env.STUDENT_TEST_TUTORING ? './tutoring-native-fixture.mjs' : './textbook-native-fixture.mjs', import.meta.url)), config: { ui: true, review: true } }] },
]))
const child = spawn(process.execPath, [dshBin, '--profile', 'textbook-web', '--patch', patch, '--host', '127.0.0.1', '--port', String(port), '--no-open'], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
let log = ''
for (const stream of [child.stdout, child.stderr]) stream.on('data', value => { log += value; process.stdout.write(value); void writeFile(join(root, 'server.log'), log) })
console.log(JSON.stringify({ root, cwd, url: `http://127.0.0.1:${port}` }))
process.on('SIGINT', () => child.kill('SIGINT'))
process.on('SIGTERM', () => child.kill('SIGTERM'))
child.on('exit', code => { process.exitCode = code ?? 1 })
