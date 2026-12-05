/** Live Jev control probe. Run with node --use-env-proxy; credentials stay in the environment. */
import assert from 'node:assert/strict'
const key = process.env.TYPESAFE_API_KEY
if (!key) throw new Error('TYPESAFE_API_KEY is required for the live review probe.')
const question = instructions => ({ type: 'noul', instructions, criteria: { true: 'The supplied source supports the statement completely.', false: 'The source contradicts the statement or is insufficient to verify it.' } })
const response = await fetch('https://api.typesafe.ai/v1/systemone', {
  method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ model: 'jev-1.14.0', state: { source: '小蝌蚪长出两条后腿。' }, questions: { supported: question('The source says tadpoles grow hind legs.'), unsupported: question('The source says tadpoles buy pencils.') } }),
  signal: AbortSignal.timeout(120000),
})
assert.equal(response.status, 200, `Review HTTP ${response.status}; verify the HTTP proxy before changing models.`)
const result = await response.json()
assert.equal(result.model, 'jev-1.14.0')
assert.ok(result.answers.supported.noul >= 0.7 && result.answers.unsupported.noul <= 0.3)
console.log(JSON.stringify({ status: response.status, model: result.model, answers: result.answers, usage: result.usage }, null, 2))
