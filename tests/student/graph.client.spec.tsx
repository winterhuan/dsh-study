// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { KnowledgeGraph } from '../../src/student/client/knowledge/graph.tsx'
import type { GraphCommand, GraphReply } from '../../src/student/knowledge/graph-schema.ts'

afterEach(cleanup)

const ids = ['A','B','C','D','E','F'].map(() => crypto.randomUUID())
const [a,b,c,d,e,f] = ids as [string,string,string,string,string,string]
const nodes: GraphReply['nodes'] = ids.map((id,i) => ({
  id, subject: 'math', name: ['Addition','Digits','Numbers','Operations','Counting','Sums'][i]!,
  aliases: [], questions: 1, correct: 0, partial: 0, wrong: id === c ? 1 : 0, retry: id === c ? 1 : 0,
}))
const edges: GraphReply['edges'] = [
  { from: a,to: b,type: 'requires' }, { from: b,to: c,type: 'requires' }, { from: e,to: a,type: 'requires' },
  { from: a,to: d,type: 'is_a' }, { from: f,to: a,type: 'is_a' }, { from: e,to: f,type: 'related' },
]
const lesson = { bookId: 'book',book: 'Book',unitId: 1,unit: 'Unit',lessonId: 'book:one',lesson: 'Lesson' }
function result(id: string): GraphReply {
  return { nodes,edges,mistakePointIds: [],focus: {
    id, definition: 'Definition',example: '',explanation: '',lessons: [lesson],offset: 0,
    questions: [{ id: 'question',stem: '1 + 1',type: 'fill',reference: '2',explanation: null,answers: [
      { id: 'answer',judgment: 'wrong',response: '3',source: 'practice',answeredAt: null,mistakeId: 'm' },
    ] }],
  } }
}

function actions() {
  const request = vi.fn(async (command: GraphCommand): Promise<GraphReply> => {
    if (command.action === 'mistake') return { nodes,edges,mistakePointIds: [],focus: null }
    return result(command.pointId ?? a)
  })
  return { request,pointId: a,notify: vi.fn(),onPractice: vi.fn(),onLesson: vi.fn(),onMistake: vi.fn(),zh: false }
}

it('explains how knowledge points appear when the graph is empty', async () => {
  const props = actions()
  props.request.mockResolvedValue({ nodes: [], edges: [], mistakePointIds: [], focus: null })
  render(<KnowledgeGraph {...props}/>)
  expect(await screen.findByText('No knowledge points in this profile')).toBeTruthy()
  expect(screen.getByText('Import a textbook and review its catalog to see knowledge points here')).toBeTruthy()
})

it('navigates both directions and recommends a deeper prerequisite only from its own confirmed evidence', async () => {
  const props = actions()
  render(<KnowledgeGraph {...props}/>)
  const graph = within(await screen.findByRole('region',{ name: 'Knowledge graph' }))
  expect(props.request).toHaveBeenCalledWith({ action: 'browse',pointId: a })
  expect(graph.queryByText('Numbers')).toBeNull()
  expect(screen.getByText('Numbers · 1 question')).toBeTruthy()
  expect(screen.queryByText(/Review this point/)).toBeNull()
  fireEvent.click(screen.getByText('Categories'))
  expect(graph.getByText('Parent category · 1')).toBeTruthy()
  expect(graph.getByText('Subtype · 1')).toBeTruthy()
  fireEvent.click(screen.getByText('Prerequisites'))
  expect(graph.getByText('Depends on this · 1')).toBeTruthy()
  expect(graph.getByText('Prerequisite · 2')).toBeTruthy()
  fireEvent.click(graph.getByText('Numbers'))
  await screen.findByRole('heading',{ name: 'Numbers' })
  expect(props.request).toHaveBeenLastCalledWith({ action: 'browse',pointId: c })
  expect(screen.getByText(/Review this point/)).toBeTruthy()
})

it('hands question, mistake and full lesson identities to the host and clears selection on navigation', async () => {
  const props = actions()
  const view = render(<KnowledgeGraph {...props}/>)
  fireEvent.click(await screen.findByText('Textbooks and lessons · 1'))
  fireEvent.click(screen.getByText('Book / Unit / Lesson'))
  expect(props.onLesson).toHaveBeenCalledWith(lesson)
  fireEvent.click(screen.getByText(/Confirmed answers · 1/))
  fireEvent.click(screen.getByText('Open mistake'))
  expect(props.onMistake).toHaveBeenCalledWith('m')
  fireEvent.click(screen.getByRole('checkbox',{ name: '1 + 1' }))
  fireEvent.click(screen.getByText('Targeted practice · 1'))
  expect(props.onPractice).toHaveBeenCalledWith(['question'])
  view.rerender(<KnowledgeGraph {...props} pointId={b}/>)
  await screen.findByText('Targeted practice · 0')
  view.rerender(<KnowledgeGraph {...props} pointId={undefined} mistakeId="unknown"/>)
  expect(await screen.findByText('This mistake has no linked knowledge points')).toBeTruthy()
  expect(screen.queryByRole('checkbox')).toBeNull()
})

it('keeps edits on failure and submits the selected incoming relation and alias only after confirmation', async () => {
  const props = actions()
  render(<KnowledgeGraph {...props}/>)
  fireEvent.click(await screen.findByText('Edit point'))
  fireEvent.change(screen.getByLabelText('Definition'),{ target: { value: 'Edited' } })
  props.request.mockRejectedValueOnce(new Error('Conflict'))
  fireEvent.click(screen.getByText('Save'))
  await waitFor(() => expect(props.notify).toHaveBeenCalledWith('Conflict',false))
  expect(screen.getByDisplayValue('Edited')).toBeTruthy()
  fireEvent.click(screen.getByText('Cancel'))
  fireEvent.click(screen.getByText(/Correct relationships/))
  fireEvent.change(screen.getByLabelText('Relationship'),{ target: { value: '1' } })
  fireEvent.change(screen.getByLabelText('Point in this subject'),{ target: { value: c } })
  fireEvent.click(screen.getByText('Add relationship'))
  await waitFor(() => expect(props.notify).toHaveBeenCalledWith('Graph updated',true))
  expect(props.request).toHaveBeenLastCalledWith({ action: 'relation',pointId: a,otherId: c,type: 'requires',incoming: true,add: true })
  fireEvent.click(screen.getByText('Merge as alias'))
  expect(props.request).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'merge' }))
  fireEvent.click(screen.getByText('Confirm merge'))
  await waitFor(() => expect(props.request).toHaveBeenLastCalledWith({ action: 'merge',pointId: a,aliasId: c }))
})
