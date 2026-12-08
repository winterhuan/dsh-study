/** Supported answer frames contain only Host templates; arbitrary widget JavaScript cannot submit answers. */
import { z } from 'zod'
import type { ActivityQuestion, ActivityCheckpoint } from '../learning/activity-schema.ts'
import type { Translate } from './locales.ts'
const escape = (s: string) => s.replace(/[&<>"']/gu, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const inert = (v: unknown) => JSON.stringify(v).replace(/</gu, '\\u003c')
export const frameAnswerSchema = z.object({ type: z.literal('student-answer'), version: z.literal(1), instance: z.string().max(160), nonce: z.string().max(160), questionId: z.string().max(160), revision: z.literal(1), requestId: z.string().min(1).max(160).regex(/^[a-zA-Z0-9_-]+$/u), action: z.enum(['draft', 'submit']), answer: z.union([z.string().max(12000), z.array(z.string().max(160)).max(12)]) }).strict()
/** Verify the actual browsing context as well as the exact registered question binding. */
export function frameAnswer(event: Pick<MessageEvent, 'source' | 'data'>, frame: Pick<HTMLIFrameElement, 'contentWindow'>, q: ActivityQuestion) {
  if (!frame.contentWindow || event.source !== frame.contentWindow || !q.accepting) return
  let bytes: number
  try { bytes = JSON.stringify(event.data).length } catch { return }
  if (bytes > 16384) return
  const result = frameAnswerSchema.safeParse(event.data)
  if (!result.success) return
  const m = result.data
  if (m.instance !== q.instance || m.nonce !== q.nonce || m.questionId !== q.id || m.revision !== q.revision) return
  if (q.type === 'text' ? typeof m.answer !== 'string' : !Array.isArray(m.answer) || new Set(m.answer).size !== m.answer.length || m.answer.some(id => !q.options.some(o => o.id === id)) || (q.type === 'single' && m.answer.length > 1)) return
  return m
}
/** Only escaped source text and bounded options enter the executable template. */
export function answerDocument(q: ActivityQuestion, draft: ActivityCheckpoint, t: Translate): string {
  const controls = q.type === 'text' ? `<label>${escape(t('learningAnswer'))}<textarea maxlength="12000" rows="4">${escape(draft.draft)}</textarea></label>` : q.options.map(o => `<label><input type="${q.type === 'single' ? 'radio' : 'checkbox'}" name="answer" value="${escape(o.id)}" ${draft.choices.includes(o.id) ? 'checked' : ''}>${escape(o.text)}</label>`).join('')
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light dark"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${q.nonce}'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"><style>body{font:14px/1.6 system-ui;margin:8px;color:CanvasText;background:Canvas}form{display:grid;gap:12px}label{display:block}textarea{box-sizing:border-box;width:100%;font:inherit;color:inherit;background:Field;border:1px solid GrayText;border-radius:6px;padding:8px}button{font:inherit;padding:6px 12px;justify-self:start;color:ButtonText;background:ButtonFace;border:1px solid GrayText;border-radius:6px}input{margin-right:8px}</style></head><body><form>${controls}<button type="button">${escape(t('learningSubmit'))}</button><p role="status"></p></form><script nonce="${q.nonce}">
const binding=${inert({ type: 'student-answer', version: 1, instance: q.instance, nonce: q.nonce, questionId: q.id, revision: q.revision })};
const form=document.querySelector('form'),button=document.querySelector('button'),status=document.querySelector('[role=status]');let requestId;
const newRequestId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
const answer=()=>form.querySelector('textarea')?.value??Array.from(form.querySelectorAll('input:checked'),e=>e.value);
form.addEventListener('input',()=>{requestId=undefined;parent.postMessage({...binding,action:'draft',requestId:newRequestId(),answer:answer()},'*')});
button.addEventListener('click',()=>{requestId??=newRequestId();button.disabled=true;status.textContent=${inert(t('learningSaving'))};parent.postMessage({...binding,action:'submit',requestId,answer:answer()},'*')});
addEventListener('message',event=>{const m=event.data;if(event.source!==parent||m?.type!=='student-answer-result'||m.instance!==binding.instance||m.nonce!==binding.nonce)return;button.disabled=!!m.saved;status.textContent=m.saved?${inert(t('learningSaved'))}:${inert(t('learningUnsaved'))}});
</script></body></html>`
}
