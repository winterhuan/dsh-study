import type { GraphCommand, BankCommand, StudentJsonValue, StudentSessionId } from '../../types.ts'
import { graphReplySchema } from '../../knowledge/graph-schema.ts'
import { bankReplySchema } from '../../bank/schema.ts'
import { requestKnowledgeLesson, requestKnowledgeSection, type LearningTarget } from '../knowledge-intent.ts'
import { KnowledgeGraph } from './graph.tsx'
import { Bank } from './bank.tsx'

export interface StudyActions {
  graph(session:StudentSessionId,command:GraphCommand):Promise<StudentJsonValue>
  bank(session:StudentSessionId,command:BankCommand):Promise<StudentJsonValue>
  workbookImage(session:StudentSessionId,pageId:string,photoId:string,signal:AbortSignal):Promise<{data:string;mediaType:string}>
  notify(message:string,success:boolean):void
  openExamVersion(session:StudentSessionId,versionId:string):void
}

/** Tie navigation to the active workspace. Each route validates its own reply in the on-demand module. */
export function StudyTools({sessionId,actions,section,zh,target}:{
  sessionId:StudentSessionId;actions:StudyActions;section:'graph'|'bank';zh:boolean;target:LearningTarget|undefined
}) {
  const onMistake=(mistakeId:string)=>requestKnowledgeSection('mistakes',{sessionId,mistakeId})
  return section==='graph' ? <KnowledgeGraph zh={zh} notify={actions.notify} pointId={target?.pointId} mistakeId={target?.mistakeId}
    request={async command=>graphReplySchema.parse(await actions.graph(sessionId,command))}
    onMistake={onMistake} onPractice={questionIds=>requestKnowledgeSection('bank',{sessionId,questionIds,practice:true})}
    onLesson={lesson=>requestKnowledgeLesson(sessionId,lesson.bookId,lesson.lessonId.slice(lesson.bookId.length+1))}/>
    : <Bank zh={zh} target={target} read={(pageId,photoId,signal)=>actions.workbookImage(sessionId,pageId,photoId,signal)} request={async command=>bankReplySchema.parse(await actions.bank(sessionId,command))}
      openVersion={id=>actions.openExamVersion(sessionId,id)} onMistake={onMistake}
      onPoint={pointId=>requestKnowledgeSection('graph',{sessionId,pointId})}/>
}
