import {core, diagnostic} from './core.ts'
import {advanced, project} from './advanced.ts'

export interface Entry {
  theory: boolean
  practice: boolean
  criteria: boolean[]
  answers: Record<number,number>
  notes: string
  links: {title:string;url:string}[]
  bookmark: boolean
}
export interface Progress {
  version: 1
  theme: 'light'|'dark'
  track: 'core'|'advanced'
  core: Record<string,Entry>
  advanced: Record<string,Entry>
  diagnostic: Record<number,number>
  interview: Record<string,{response:string;score:number|null}>
  project: boolean[]
  errors: string[]
}
const isObject = (value:unknown): value is Record<string,unknown> => !!value && typeof value==='object' && !Array.isArray(value)
const bounded = (value:unknown,max:number) => typeof value==='string'?value.slice(0,max):''
export function safeUrl(value:unknown){
  try { const url=new URL(String(value)); return ['http:','https:'].includes(url.protocol)?url.href:'' }
  catch { return '' }
}
export const createEntry = ():Entry => ({theory:false,practice:false,criteria:[false,false,false],answers:{},notes:'',links:[],bookmark:false})
export const newProgress = ():Progress => ({version:1,theme:'light',track:'core',core:{},advanced:{},diagnostic:{},interview:{},project:project.map(()=>false),errors:[]})
function normalizeAnswers(value:unknown,count:number){
  const answers:Record<number,number>={}
  if(isObject(value)) for(let i=0;i<count;i++){
    const answer=value[i]
    if(typeof answer==='number' && Number.isInteger(answer) && answer>=0 && answer<3) answers[i]=answer
  }
  return answers
}
export function normalize(value:unknown):Progress{
  if(!isObject(value)||value.version!==1) throw new Error('Файл прогресса должен быть в формате CS Academy версии 1.')
  const result=newProgress()
  result.theme=value.theme==='dark'?'dark':'light'
  result.track=value.track==='advanced'?'advanced':'core'
  for(const name of ['core','advanced'] as const){
    const group=value[name]
    if(!isObject(group)) continue
    for(const lesson of (name==='core'?core:advanced)){
      const imported=group[lesson.id]
      if(!isObject(imported)) continue
      const record=createEntry()
      record.theory=imported.theory===true
      record.practice=imported.practice===true
      const criteria=imported.criteria
      if(Array.isArray(criteria)) record.criteria=record.criteria.map((_,i)=>criteria[i]===true)
      record.answers=normalizeAnswers(imported.answers,'questions' in lesson?lesson.questions.length:1)
      record.notes=bounded(imported.notes,10000)
      record.bookmark=imported.bookmark===true
      if(Array.isArray(imported.links)) record.links=imported.links.slice(0,30).flatMap(link=>{
        if(!isObject(link)) return []
        const url=safeUrl(link.url)
        return url?[{title:bounded(link.title,100)||url,url}]:[]
      })
      result[name][lesson.id]=record
    }
  }
  result.diagnostic=normalizeAnswers(value.diagnostic,diagnostic.length)
  const interview=value.interview
  if(isObject(interview)) for(const lesson of core){
    const answer=interview[lesson.id]
    if(!isObject(answer)) continue
    const score=answer.score
    result.interview[lesson.id]={response:bounded(answer.response,10000),score:typeof score==='number'&&Number.isInteger(score)&&score>=0&&score<=10?score:null}
  }
  const stages=value.project
  if(Array.isArray(stages)) result.project=result.project.map((_,i)=>stages[i]===true)
  const errors=new Set([...core.flatMap(lesson=>lesson.questions.map((_,i)=>lesson.id+':'+i)),...diagnostic.map((_,i)=>'diag:'+i),...advanced.map(module=>'advanced:'+module.id)])
  if(Array.isArray(value.errors)) result.errors=[...new Set(value.errors.filter((error):error is string=>typeof error==='string'&&errors.has(error)))]
  return result
}
export const statuses=['Не изучено','Теория','Практика','Проверено']
export function skill(entry:Entry,correct:boolean){
  if(entry.theory&&entry.practice&&correct&&entry.criteria.every(Boolean)) return 3
  if(entry.practice) return 2
  return entry.theory?1:0
}
