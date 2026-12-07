import './styles.css'
import {core, diagnostic, interview, type Practice, type Question, type Resource} from './core.ts'
import {advanced, advancedQuestion, project, roadmap, type AdvancedModule} from './advanced.ts'
import {createEntry, newProgress, normalize, safeUrl, skill, statuses, type Entry} from './progress.ts'
import {simulations} from './sims.ts'
import {icon} from './icons.ts'
import {deepDives, type Detail} from './deep-dive.ts'
import {lessonVideos, videosFor, videoUrl, type Video} from './videos.ts'

const key='cs-academy-v1'
const root=document.querySelector<HTMLDivElement>('#app')!
let data=newProgress()
let notice=''
try {
  const saved=localStorage.getItem(key)
  if(saved) data=normalize(JSON.parse(saved))
} catch { notice='Не удалось загрузить сохранённый прогресс.' }
let menuOpen=false
let resourceLanguage:'ru'|'en'='ru'
let filters={priority:'',format:'',level:'',time:'',topic:''}
let cardIndex=0, flipped=false
let showNotes=false
let detailMode=true
let panel='theory'
let openRevealed=false
let simId='', step=0, simValue=0
let interviewIndex=0
let diagnosticIndex=0

const esc=(value:unknown)=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]!)
const hash=()=>location.hash.replace(/^#\/?/,'')
const current=()=>hash().split('?')[0]||'dashboard'
const minutes=(value:number)=>value<60?value+' мин':Math.floor(value/60)+' ч'+(value%60?' '+value%60+' мин':'')
const entry=(track:'core'|'advanced',id:string):Entry=>data[track][id]??createEntry()
const editable=(track:'core'|'advanced',id:string)=>data[track][id]??=createEntry()
const level=(track:'core'|'advanced',id:string)=>{
  const record=entry(track,id)
  const correct=track==='core'
    ? core.find(day=>day.id===id)!.questions.every((q,i)=>record.answers[i]===q.correct)
    : record.answers[0]===advancedQuestion(advanced.find(module=>module.id===id)!).correct
  return skill(record,correct)
}
const coreDone=()=>core.filter(day=>level('core',day.id)===3).length
const interviewDone=()=>core.filter(day=>data.interview[day.id]?.score!=null).length
const advancedDone=()=>advanced.filter(day=>level('advanced',day.id)===3).length
const corePercent=()=>Math.round((coreDone()+Number(interviewDone()===6))/7*100)
const diagnosticsDone=()=>Object.keys(data.diagnostic).length===diagnostic.length
const nextCore=()=>core.find(day=>level('core',day.id)!==3)
const nextAdvanced=()=>advanced.find(day=>level('advanced',day.id)!==3)
const trackErrors=()=>data.errors.filter(key=>key.startsWith('advanced:')===(data.track==='advanced'))
const lessonLink=(id:string)=>'#/learn/'+id
const moduleLink=(id:string)=>'#/advanced/'+id
const bar=(percent:number)=>'<div class="bar" role="progressbar" aria-valuenow="'+percent+'" aria-valuemin="0" aria-valuemax="100" aria-label="Прогресс"><span style="width:'+percent+'%"></span></div>'
const emblem=(name:string,color='violet',size=22)=>'<span class="emblem '+color+'">'+icon(name,size)+'</span>'
const action=(text:string,href:string,name='arrow',classes='primary')=>'<a class="button '+classes+'" href="'+href+'">'+esc(text)+icon(name,17)+'</a>'
const choose=(text:string,type:string,active=false)=>'<button type="button" class="tab'+(active?' selected':'')+'" data-panel="'+type+'" aria-pressed="'+active+'">'+esc(text)+'</button>'
const badge=(status:number)=>'<span class="status status-'+status+'"><i></i>'+statuses[status]+'</span>'
const save=()=>{
  try {localStorage.setItem(key,JSON.stringify(data))}
  catch {notice='Локальное сохранение недоступно. Экспортируйте прогресс в настройках.'}
}

const navItems=[
  ['layout','Обзор','dashboard'],['book','Core Bootcamp','bootcamp'],['layers','Advanced CS','advanced'],['map','Карта компетенций','skills'],
  ['cards','Повторение','review'],['target','Интервью','interview'],['folder','Библиотека','resources'],
]
const navActive=(route:string,page:string)=>page===route || (route==='bootcamp' && page.startsWith('learn/')) || (route==='advanced' && page.startsWith('advanced/'))
function shell(){
  const page=current()
  const advancedTrack=data.track==='advanced'
  const percent=advancedTrack?Math.round(advancedDone()/advanced.length*100):corePercent()
  const topLabel=navItems.find(([, ,route])=>navActive(route,page))?.[1]??(page==='diagnostic'?'Диагностика':'Настройки')
  return `<div class="shell">
    <aside class="sidebar ${menuOpen?'is-open':''}" aria-label="Боковая панель">
      <a href="#/dashboard" class="brand"><span class="brand-mark">${icon('logo',23)}</span><span>CS Academy<small>Учебная платформа</small></span></a>
      <nav class="navigation" aria-label="Главное меню">
        <p>ОБУЧЕНИЕ</p>
        ${navItems.slice(0,4).map(([name,label,route])=>navLink(name,label,route,page)).join('')}
        <p>ПРАКТИКА</p>
        ${navItems.slice(4).map(([name,label,route])=>navLink(name,label,route,page)).join('')}
      </nav>
      <div class="sidebar-bottom">
        <div class="mini-progress">
          <div class="mini-title">${icon('chart',17)}<b>Мой прогресс</b><strong>${percent}%</strong></div>
          ${bar(percent)}
          <small>${advancedTrack?advancedDone()+' из '+advanced.length+' модулей проверено':(coreDone()+Number(interviewDone()===6))+' из 7 дней пройдено'}</small>
        </div>
        ${navLink('settings','Настройки','settings',page)}
      </div>
    </aside>
    ${menuOpen?'<button type="button" class="scrim" data-action="menu" aria-label="Закрыть меню"></button>':''}
    <div class="page">
      <header class="topbar">
        <div class="breadcrumb"><button class="icon-button mobile-menu" type="button" data-action="menu" aria-label="Открыть меню" aria-expanded="${menuOpen}">${icon(menuOpen?'close':'menu')}</button><a href="#/dashboard" class="crumb-root">Академия</a>${icon('chevron',13)}<span>${topLabel}</span></div>
        <div class="top-actions"><span class="local-state"><i></i>Локальный прогресс</span><button class="icon-button theme-toggle" type="button" data-action="theme" aria-label="${data.theme==='dark'?'Светлая тема':'Тёмная тема'}" title="${data.theme==='dark'?'Светлая тема':'Тёмная тема'}">${icon(data.theme==='dark'?'sun':'moon',19)}</button></div>
      </header>
      <main id="content" class="main" tabindex="-1">${view(page)}${notice?'<p role="status" class="notice">'+esc(notice)+'</p>':''}</main>
      <footer class="footer"><span>CS Academy</span><span>Computer Science · Systems Engineering</span></footer>
    </div>
  </div>`
}
function navLink(name:string,label:string,route:string,page:string){
  const active=navActive(route,page)
  return `<a href="#/${route}" class="nav-link${active?' active':''}" ${active?'aria-current="page"':''}>${icon(name,18)}<span>${label}</span></a>`
}
function head(kicker:string,title:string,description:string,aside=''){
  return `<div class="page-head"><div>${kicker?'<p class="eyebrow">'+esc(kicker)+'</p>':''}<h1>${esc(title)}</h1><p class="subtitle">${esc(description)}</p></div>${aside}</div>`
}
function tabs(){
  return `<div class="track-tabs" role="group" aria-label="Учебный трек">
    <button class="${data.track==='core'?'active':''}" data-track="core" aria-pressed="${data.track==='core'}">${icon('book',17)} Core Bootcamp</button>
    <button class="${data.track==='advanced'?'active':''}" data-track="advanced" aria-pressed="${data.track==='advanced'}">${icon('layers',17)} Advanced CS</button>
  </div>`
}
function view(page:string){
  if(page==='dashboard') return dashboard()
  if(page==='bootcamp') return bootcamp()
  if(page==='advanced') return advancedPage()
  if(page.startsWith('learn/')){
    const lesson=core.find(item=>item.id===page.split('/')[1])
    if(lesson) return lessonView('core',lesson.id)
  }
  if(page.startsWith('advanced/')){
    const module=advanced.find(item=>item.id===page.split('/')[1])
    if(module) return lessonView('advanced',module.id)
  }
  if(page==='skills') return skillsPage()
  if(page==='review') return review()
  if(page==='diagnostic') return diagnosticPage()
  if(page==='interview') return interviewPage()
  if(page==='resources') return library()
  if(page==='settings') return settingsPage()
  return head('','Страница не найдена','Выберите раздел в меню.')+action('К обзору','#/dashboard','back')
}
function dashboard(){
  const isAdvanced=data.track==='advanced'
  const next=nextCore()
  const module=nextAdvanced()
  const nextLink=isAdvanced?(module?moduleLink(module.id):'#/advanced?project'):(next?lessonLink(next.id):'#/interview')
  return `
    <div class="dashboard-head">${head('','Обзор обучения','Твой маршрут от основ Computer Science до системной инженерии.')}${tabs()}</div>
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-content">
        <div class="hero-tag"><i></i>${isAdvanced?'ТРЕК 02 · ADVANCED CS':'ТРЕК 01 · CORE BOOTCAMP'}</div>
        <h2 id="hero-title">${isAdvanced?'Углубись в<br>системную инженерию':'Computer Science<br>для инженеров'}</h2>
        <p>${isAdvanced?'Архитектура, ОС, сети и распределённые системы. Университетские курсы и инженерный проект.':'Освой фундамент CS за 7 дней. От процессов и памяти до сетей, алгоритмов и баз данных.'}</p>
        <div class="hero-actions">${action(isAdvanced?(module?'Открыть модуль':'Открыть проект'):coreDone()?'Продолжить обучение':'Начать обучение',nextLink)}<span>${icon('clock',16)}${isAdvanced?'6–9 месяцев':'≈ 15 часов'}</span></div>
      </div>
      <div class="hero-art" aria-hidden="true"></div>
    </section>
    <div class="metrics">
      ${metric('book','violet',isAdvanced?advancedDone()+' / 11':(coreDone()+Number(interviewDone()===6))+' / 7',isAdvanced?'Модулей проверено':'Дней пройдено')}
      ${metric('target','teal',isAdvanced?Math.round(advancedDone()/advanced.length*100)+'%':corePercent()+'%','Общий прогресс')}
      ${metric('cards','amber',String(trackErrors().length),'В очереди повторения','#/review?errors')}
    </div>
    <div class="study-grid">
      <section>
        <div class="section-head"><div><h2>${isAdvanced?'Модули Advanced CS':'Программа Bootcamp'}</h2><p>${isAdvanced?'Системное ядро и специализации':'7 дней · теория, практика и самопроверка'}</p></div><a class="text-link" href="#/${isAdvanced?'advanced':'bootcamp'}">Вся программа ${icon('arrow',15)}</a></div>
        <div class="lesson-list">${isAdvanced?advanced.slice(0,4).map(moduleRow).join(''):core.map(dayRow).join('')+interviewRow()}</div>
      </section>
      <aside class="dashboard-aside">
        <div class="section-head"><div><h2>Следующий шаг</h2><p>Рекомендация по твоему прогрессу</p></div></div>
        <div class="next-card">
          ${emblem(!diagnosticsDone()&&!isAdvanced?'target':'flag','violet')}
          <h3>${!diagnosticsDone()&&!isAdvanced?'Входная диагностика':isAdvanced?esc(module?.title??'Инженерный проект'):esc(next?.title??'Итоговое интервью')}</h3>
          <p>${!diagnosticsDone()&&!isAdvanced?'4 коротких вопроса по алгоритмам и базам данных помогут определить, с чего начать.':isAdvanced?(module?'Открой следующий модуль и проверь понимание на практическом задании.':'Собери результаты модулей в одном инженерном проекте.'):(next?'Продолжи с ближайшего непроверенного раздела.':'Примени изученное в шести сценариях итогового интервью.')}</p>
          ${action(!diagnosticsDone()&&!isAdvanced?'Пройти диагностику':'Продолжить',!diagnosticsDone()&&!isAdvanced?'#/diagnostic':nextLink,'arrow','secondary')}
        </div>
        <div class="aside-card"><div class="aside-card-head">${icon('activity',18)}<h3>Слабые места</h3></div>${weakSpots()}</div>
      </aside>
    </div>`
}
function metric(name:string,color:string,value:string,label:string,href=''){
  const inside=`${emblem(name,color)}<div><strong>${esc(value)}</strong><span>${esc(label)}</span></div>${href?icon('chevron',16):''}`
  return href?`<a class="metric" href="${href}">${inside}</a>`:`<div class="metric">${inside}</div>`
}
function weakSpots(){
  const isAdvanced=data.track==='advanced'
  const ids=new Set(trackErrors().map(error=>{
    const [scope,id]=error.split(':')
    return scope==='diag'?diagnostic[Number(id)].id:scope==='advanced'?id:scope
  }))
  const items=(isAdvanced?advanced:core).filter(day=>ids.has(day.id))
  return items.length?`<ul class="flat-list">${items.map(day=>`<li><a href="${isAdvanced?moduleLink(day.id):lessonLink(day.id)}?quiz">${day.title}${icon('chevron',15)}</a></li>`).join('')}</ul>`:'<p>Появятся после первых ошибок в самопроверке.</p>'
}
function dayRow(day:typeof core[number],i:number){
  const state=level('core',day.id)
  return `<a class="lesson-row" href="${lessonLink(day.id)}">${emblem(day.icon,day.color)}<div class="row-copy"><span class="row-kicker">ДЕНЬ 0${i+1}</span><h3>${day.title}</h3><p>${day.description}</p></div><div class="row-side"><span>${icon('clock',14)} ${minutes(day.minutes)}</span>${state?badge(state):''}</div><span class="row-arrow">${icon('chevron',18)}</span></a>`
}
function interviewRow(){
  return `<a class="lesson-row" href="#/interview">${emblem('interview','violet')}<div class="row-copy"><span class="row-kicker">ДЕНЬ 07</span><h3>Итоговое интервью</h3><p>Шесть инженерных сценариев и самостоятельная оценка.</p></div><div class="row-side"><span>${icon('clock',14)} 2 ч</span>${interviewDone()===6?badge(3):''}</div><span class="row-arrow">${icon('chevron',18)}</span></a>`
}
function moduleRow(module:AdvancedModule){
  return `<a class="lesson-row" href="${moduleLink(module.id)}">${emblem(module.icon,module.color)}<div class="row-copy"><span class="row-kicker">МОДУЛЬ ${module.letter} · ${module.priority}</span><h3>${module.title}</h3><p>${module.description}</p></div><div class="row-side">${badge(level('advanced',module.id))}</div><span class="row-arrow">${icon('chevron',18)}</span></a>`
}
function bootcamp(){
  return head('ТРЕК 01','Core Bootcamp','7 дней · 15 часов · от процессов и памяти до итогового интервью.',action('Входная диагностика','#/diagnostic','target','secondary'))
    +`<div class="study-grid"><div class="lesson-list">${core.map(dayRow).join('')+interviewRow()}</div><aside class="aside-card"><h2>Как проходить</h2><p>Ориентир на день — 60% теории, 20% практики и 20% самопроверки. Сначала предскажи результат симуляции, затем проверь вывод и объясни компромисс.</p><div class="legend">${statuses.map((_,i)=>badge(i)).join('')}</div></aside></div>`
}
function advancedPage(){
  return head('ТРЕК 02','Advanced CS Track','6–9 месяцев по 6–8 часов в неделю на первый проход выбранных тем и проектов.',action('Каталог ресурсов','#/resources','folder','secondary'))
    +`<div class="lesson-toolbar" role="group" aria-label="Разделы трека">${choose('Модули','theory',panel==='theory')}${choose('Учебный маршрут','roadmap',panel==='roadmap')}${choose('Инженерный проект','project',panel==='project')}</div>
    ${panel==='roadmap'?roadmapPage():panel==='project'?projectPage():`<div class="module-grid">${advanced.map(module=>`<article class="module-card">${emblem(module.icon,module.color)}<div class="module-badges"><span class="tag">${module.priority}</span>${badge(level('advanced',module.id))}</div><h2><a href="${moduleLink(module.id)}">${module.title}</a></h2><p>${module.description}</p><a class="text-link" href="${moduleLink(module.id)}">Открыть модуль ${icon('arrow',16)}</a></article>`).join('')}</div>`}`
}
function roadmapPage(){
  return '<div class="content-stack">'+roadmap.map(([time,title,goal,ids])=>`<article class="content-card"><p class="eyebrow">${time}</p><h2>${title}</h2><p>${goal}</p><div class="chip-list">${ids?ids.split(',').map(id=>`<a class="tag" href="${moduleLink(id)}">${advanced.find(m=>m.id===id)!.title}</a>`).join(''):'<a class="tag" href="#/bootcamp">Core Bootcamp</a>'}</div></article>`).join('')+'</div>'
}
function projectPage(){
  return `<div class="content-stack"><article class="content-card"><h2>Система целиком</h2><p>Выбери один учебный сервис, например асинхронную обработку документов. Веди ADR и измеряй результаты на каждом этапе. Отмечай выполненные этапы вручную.</p></article>${project.map(([title,text],i)=>`<article class="content-card"><label class="check-line"><input type="checkbox" data-project="${i}" ${data.project[i]?'checked':''}><strong>${i+1}. ${title}</strong></label><p>${text}</p></article>`).join('')}</div>`
}
function lessonView(track:'core'|'advanced',id:string){
  const day=core.find(item=>item.id===id)
  const module=advanced.find(item=>item.id===id)
  const item=(day??module)!
  const record=entry(track,id)
  const related=day?day.related:core.filter(d=>d.related.includes(id)).map(d=>d.id)
  const languageSources=resourceLanguage==='ru'?(day?.sources??related.flatMap(id=>core.find(d=>d.id===id)?.sources??[])):(module?.sources??related.flatMap(id=>advanced.find(m=>m.id===id)?.sources??[]))
  const questions=day?.questions??[advancedQuestion(module!)]
  const open=day?.open??{
    prompt:module!.tradeoff,
    answer:`${module!.lesson[2]} Сравните два варианта в контексте «${module!.practice.title}». Укажите метрику, ограничение и условия, при которых решение изменится.`,
    criteria:['Корректно объяснил механизм из конспекта','Провёл упражнение и записал наблюдение','Обосновал компромисс, опираясь на измерение'],
  }
  let body=''
  if(panel==='theory'){
    const sections=day?.sections??module!.lesson.map((text,i)=>({title:['Механизм','Как он работает','Как диагностировать'][i],text}))
    body=`<article class="content-card prose"><div class="content-heading"><h2>Конспект</h2><button class="button subtle" data-action="detail">${detailMode?'Короткий режим':'Подробный режим'}</button></div>
      ${day?`<div class="diagram">${day.diagram.map((node,i)=>`<span>${i?icon('arrow',15):''}<b>${node}</b></span>`).join('')}</div>`:''}
      ${sections.map(({title,text})=>`<h3>${title}</h3><p>${esc(!detailMode?(text.split(/(?<=[.!?]) /).slice(0,day?2:1).join(' ')):text)}</p>`).join('')}
      ${day?`<div class="callout"><strong>Аналогия</strong><p>${day.analogy}</p></div><h3>В разработке</h3><p>${day.example}</p><h3>Типичная ошибка</h3><p>${day.mistake}</p>`:`<h3>Инженерный вопрос</h3><p>${module!.tradeoff}</p>`}
      <button class="button ${record.theory?'secondary':'primary'}" data-toggle-entry="theory">${icon('check',16)}${record.theory?'Теория отмечена':'Отметить теорию'}</button>
    </article>${detailMode?detailView(deepDives[id]):''}`
  } else if(panel==='videos'){
    body=videoSection(id)
  } else if(panel==='simulation'){
    body=simulationView(item.sims)
  } else if(panel==='practice'){
    body=practiceView(item.practice,record.practice)
  } else if(panel==='quiz'){
    body=`<div class="content-stack"><article class="content-card"><h2>Проверка понимания</h2><p>Выбери вариант и сравни объяснения. Чтобы подтвердить компетенцию, выполни практику и оцени развёрнутый ответ по критериям.</p></article>${questions.map((q,i)=>questionView(q,i,record.answers[i])).join('')}
    <article class="content-card prose"><p class="eyebrow">УРОВЕНЬ 3 · ДИАГНОСТИКА И КОМПРОМИССЫ</p><h2>${esc(open.prompt)}</h2><p>Сформулируй ответ вслух или запиши его в заметках.</p><button class="button secondary" data-action="reveal" aria-expanded="${openRevealed}">${openRevealed?'Скрыть эталон':'Показать эталон ответа'}</button>
    ${openRevealed?`<div class="callout"><p>${esc(open.answer)}</p></div><h3>Критерии самооценки</h3>${open.criteria.map((criterion,i)=>`<label class="check-line"><input type="checkbox" data-criterion="${i}" ${record.criteria[i]?'checked':''}>${esc(criterion)}</label>`).join('')}`:''}</article></div>`
  } else {
    body=`<article class="content-card"><div class="content-heading"><h2>Первоисточники</h2>${languageTabs()}</div>${languageSources.length?languageSources.map(resourceCard).join(''):'<p>Для этого модуля основные источники доступны на английском.</p>'}
      ${record.links.length?'<h3>Мои ссылки</h3>'+record.links.map((link,i)=>`<div class="link-line"><a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.title)} ${icon('external',15)}</a><button type="button" class="icon-button" data-remove-link="${i}" aria-label="Удалить ссылку">${icon('close',17)}</button></div>`).join(''):''}
      <form class="link-form" data-form="link"><label>Название<input name="title" maxlength="100" placeholder="Например, разбор эксперимента"></label><label>URL<input name="url" type="url" required placeholder="https://…"></label><button class="button secondary" type="submit">${icon('plus',17)} Добавить ссылку</button></form></article>`
  }
  const prerequisites=module?.prerequisites??(day&&core.indexOf(day)>0?[core[core.indexOf(day)-1].id]:[])
  return `<a class="text-link back-link" href="#/${track==='core'?'bootcamp':'advanced'}">${icon('back',17)} ${track==='core'?'Core Bootcamp':'Advanced CS Track'}</a>
  ${head(day?'ДЕНЬ 0'+(core.indexOf(day)+1)+' · '+minutes(day.minutes):'МОДУЛЬ '+module!.letter+' · '+module!.priority,item.title,item.description,
    `<button class="button secondary" data-toggle-entry="bookmark" aria-pressed="${record.bookmark}">${icon('bookmark',17)}${record.bookmark?'В закладках':'В закладки'}</button>`)}
  <div class="lesson-layout">
    <div><div class="lesson-toolbar" role="group" aria-label="Разделы урока">${choose('Теория','theory',panel==='theory')}${choose('Видео','videos',panel==='videos')}${item.sims.length?choose('Симуляции','simulation',panel==='simulation'):''}${choose('Практика','practice',panel==='practice')}${choose('Самопроверка','quiz',panel==='quiz')}${choose('Источники','sources',panel==='sources')}</div>
    ${body}</div>
    <aside class="lesson-aside">
      <article class="aside-card"><div class="aside-card-head">${icon('target',18)}<h3>Компетенция</h3></div>${badge(level(track,id))}<div class="chip-list">${(day?.tags??module!.concepts).map(tag=>'<span class="tag">'+esc(tag)+'</span>').join('')}</div>
      ${prerequisites.length?`<h4>Пререквизиты</h4>${prerequisites.map(id=>`<a class="aside-link" href="${track==='core'?lessonLink(id):moduleLink(id)}">${(track==='core'?core:advanced).find(item=>item.id===id)?.title}${icon('chevron',14)}</a>`).join('')}`:''}
      ${related.length?`<h4>${track==='core'?'В Advanced CS':'В Bootcamp'}</h4>${related.map(id=>`<a class="aside-link" href="${track==='core'?moduleLink(id):lessonLink(id)}">${(track==='core'?advanced:core).find(item=>item.id===id)?.title}${icon('chevron',14)}</a>`).join('')}`:''}</article>
      <article class="aside-card"><button class="notes-toggle" data-action="notes" aria-expanded="${showNotes}"><span>${icon('cards',17)} Мои заметки</span>${icon(showNotes?'close':'plus',17)}</button>${showNotes?`<label class="sr-only" for="notes">Заметки к уроку</label><textarea id="notes" data-notes maxlength="10000" rows="6" placeholder="Наблюдения, вопросы, результаты…">${esc(record.notes)}</textarea><small>Сохраняются автоматически</small>`:''}</article>
    </aside>
  </div>`
}
function detailView(details: Detail[]){
  return `<section class="content-card prose deep-dive" aria-label="Разбор механизма"><h2>Разбор механизма</h2>
    ${details.map(section=>`<section class="detail-block"><h3>${esc(section.title)}</h3>
      ${section.paragraphs.map(paragraph=>`<p>${esc(paragraph)}</p>`).join('')}
      ${section.code?`<pre><code>${esc(section.code)}</code></pre>`:''}
      ${section.observation?`<div class="callout"><strong>Проверь себя</strong><p>${esc(section.observation)}</p></div>`:''}
    </section>`).join('')}</section>`
}
function videoCard(video:Video){
  return `<article class="video-card">
    <div class="video-meta">${emblem('play','violet',18)}<span class="video-channel">${esc(video.author)}</span></div>
    <h4>${esc(video.title)}</h4><p>${esc(video.note)}</p>
    <p class="video-question"><strong>После просмотра</strong> ${esc(video.question)}</p>
    <a class="button secondary video-link" href="${videoUrl(video)}" target="_blank" rel="noopener noreferrer"
      aria-label="Смотреть на YouTube: ${esc(video.title)}">Смотреть на YouTube ${icon('external',15)}</a>
  </article>`
}
function videoSection(id:string){
  return `<section class="content-card"><h2>Видео к теме</h2><div class="video-grid">
    ${(['ru','en'] as const).map(lang=>`<section><h3 class="video-heading">${lang==='ru'?'На русском':'На английском'}</h3>
      <div class="content-stack">${videosFor(id).filter(video=>video.lang===lang).map(videoCard).join('')}</div></section>`).join('')}
    </div></section>`
}
function practiceView(practice:Practice,done:boolean){
  return `<article class="content-card prose"><p class="eyebrow">УРОВЕНЬ 2 · ПРИМЕНЕНИЕ</p><h2>${esc(practice.title)}</h2><p>${esc(practice.instructions)}</p>
    ${practice.code?'<pre><code>'+esc(practice.code)+'</code></pre>':''}
    <h3>Ожидаемое наблюдение</h3><p>${esc(practice.expected)}</p><details><summary>Подсказка</summary><p>${esc(practice.hint)}</p></details>
    <h3>Критерий результата</h3><p>${esc(practice.criteria)}</p><button class="button ${done?'secondary':'primary'}" data-toggle-entry="practice">${icon('check',17)} ${done?'Практика отмечена':'Отметить практику'}</button><p class="help">Отметь результат после выполнения. Команды запускаются в твоей локальной среде.</p></article>`
}
function simulationView(ids:string[]){
  if(!ids.includes(simId)){
    simId=ids[0]
    step=0
    simValue=simulations[simId].initial
  }
  const simulation=simulations[simId]
  const frame=simulation.frame(step,simValue)
  return `<article class="content-card simulator"><p class="eyebrow">ИНТЕРАКТИВНАЯ МОДЕЛЬ</p><h2>${simulation.title}</h2>
  <div class="sim-controls">${ids.length>1?`<label>Сценарий<select data-sim-id>${ids.map(id=>`<option value="${id}" ${id===simId?'selected':''}>${simulations[id].title}</option>`).join('')}</select></label>`:''}
  <label>${simulation.parameter}<select data-sim-value>${simulation.values.map(value=>`<option value="${value}" ${value===simValue?'selected':''}>${value}${simulation.unit??''}</option>`).join('')}</select></label></div>
  <div class="sim-stage" aria-label="Состояние модели">${frame.nodes.map((node,i)=>`<div class="sim-node ${i===frame.active?'on':''}">${esc(node)}</div>`).join('')}</div>
  <div aria-live="polite"><strong>Шаг ${step+1} / ${simulation.limit+1}</strong><p class="sim-text">${esc(frame.text)}</p></div>
  <div class="button-row"><button class="button secondary" data-action="sim-back" ${step===0?'disabled':''}>${icon('back',17)} Назад</button>
  <button class="button primary" data-action="sim-next" ${step===simulation.limit?'disabled':''}>Следующий шаг ${icon('arrow',17)}</button>
  <button class="button subtle" data-action="sim-reset">${icon('reset',17)} Сначала</button></div><p class="model-note"><strong>Упрощение модели.</strong> ${esc(simulation.model)}</p></article>`
}
function questionView(q:Question,index:number,selected:number|undefined,scope='lesson'){
  const answered=selected!==undefined
  return `<article class="content-card question" id="question-${index}"><p class="eyebrow">ВОПРОС ${index+1}</p><h2>${esc(q.prompt)}</h2>
  <div class="answers">${q.options.map((option,i)=>`<button type="button" class="answer ${answered&&i===q.correct?'correct':''} ${selected===i&&i!==q.correct?'incorrect':''}" data-question="${index}" data-option="${i}" data-scope="${scope}" aria-pressed="${selected===i}"><span>${'АБВ'[i]}</span>${esc(option)}${answered&&i===q.correct?icon('check',17):''}</button>`).join('')}</div>
  ${answered?`<div class="feedback" aria-live="polite"><strong>${selected===q.correct?'Верно':'Проверь объяснение'}</strong>${q.feedback.map((text,i)=>`<p><b>${'АБВ'[i]}.</b> ${esc(text)}</p>`).join('')}</div>`:''}</article>`
}
function diagnosticPage(){
  const score=diagnostic.filter(({question},i)=>data.diagnostic[i]===question.correct).length
  const i=diagnosticIndex
  return head('CORE BOOTCAMP','Входная диагностика','Четыре вопроса выявят пробелы в алгоритмах и базах данных.')
  +`<div class="content-stack compact-width"><div class="content-card"><div class="content-heading"><h2>${diagnosticsDone()?'Результат: '+score+' / '+diagnostic.length:'Вопрос '+(i+1)+' из '+diagnostic.length}</h2><span>${Object.keys(data.diagnostic).length} / ${diagnostic.length} отвечено</span></div>${bar(Object.keys(data.diagnostic).length/diagnostic.length*100)}
  ${diagnosticsDone()?'<div class="chip-list"><a class="tag" href="#/skills">Карта компетенций</a><a class="tag" href="#/review">Повторить ошибки</a></div>':''}</div>
  ${questionView(diagnostic[i].question,i,data.diagnostic[i],'diagnostic')}
  <div class="button-row"><button class="button secondary" data-action="diag-back" ${i===0?'disabled':''}>${icon('back',17)} Назад</button>
  ${i<diagnostic.length-1?`<button class="button primary" data-action="diag-next" ${data.diagnostic[i]===undefined?'disabled':''}>Дальше ${icon('arrow',17)}</button>`:action('К программе','#/bootcamp')}</div></div>`
}
function skillsPage(){
  const isAdvanced=data.track==='advanced'
  const items=isAdvanced?advanced:core
  return head('','Карта компетенций','Прогресс отражает объяснение механизма, результат практики и разбор компромиссов.')+tabs()
  +`<div class="legend map-legend">${statuses.map((_,i)=>badge(i)).join('')}</div><div class="module-grid">${items.map(item=>{
    const status=level(data.track,item.id)
    const prereq='prerequisites' in item?item.prerequisites:core.indexOf(item)>0?[core[core.indexOf(item)-1].id]:[]
    const href=isAdvanced?moduleLink(item.id):lessonLink(item.id)
    return `<article class="module-card">${emblem(item.icon,item.color)}<div class="module-badges">${badge(status)}</div><h2>${item.title}</h2><p>${item.description}</p>
    ${bar(Math.round(status/3*100))}<p class="prereqs">${prereq.length?'После: '+prereq.map(id=>items.find(m=>m.id===id)?.title).join(', '):'Начальный модуль'}</p><div class="button-row"><a class="text-link" href="${href}">Изучить ${icon('arrow',16)}</a><a class="text-link" href="${href}?quiz">Диагностика ${icon('target',15)}</a></div></article>`
  }).join('')}</div>`
}
function review(){
  const cards=reviewCards()
  const isAdvanced=data.track==='advanced'
  const card=cards[cardIndex%cards.length]
  return head('','Повторение','Закрепи механизмы с помощью карточек и вернись к вопросам, где ошибся.')
    +tabs()+`<div class="lesson-toolbar review-toolbar" role="group" aria-label="Режим повторения">${choose('Карточки','theory',panel==='theory')}${choose('Очередь ошибок · '+trackErrors().length,'errors',panel==='errors')}${choose('Закладки','bookmarks',panel==='bookmarks')}</div>
  ${panel==='errors'?errorQueue():panel==='bookmarks'?bookmarks():`<div class="content-stack compact-width"><article class="flash-card"><div class="content-heading"><span class="eyebrow">${esc(card.day.title)}</span><span>${cardIndex+1} / ${cards.length}</span></div><h2>${esc(card.question.prompt)}</h2>
  ${flipped?`<div class="flash-answer" aria-live="polite"><strong>${esc(card.question.options[card.question.correct])}</strong><p>${esc(card.question.feedback[card.question.correct])}</p></div>`:''}
  <button class="button secondary" data-action="flip">${icon('reset',16)} ${flipped?'Скрыть ответ':'Показать ответ'}</button></article>
  <div class="button-row"><button class="button secondary" data-action="card-back" ${cardIndex===0?'disabled':''}>${icon('back',16)} Назад</button><button class="button primary" data-action="card-next">Следующая карточка ${icon('arrow',16)}</button><a class="text-link" href="${isAdvanced?moduleLink(card.day.id):lessonLink(card.day.id)}">К уроку ${icon('chevron',15)}</a></div></div>`}`
}
function reviewCards(){
  return data.track==='advanced'
    ? advanced.map(day=>({day,question:advancedQuestion(day)}))
    : core.flatMap(day=>day.questions.map(question=>({day,question})))
}
function errorQuestion(key:string){
  const [scope,id]=key.split(':')
  if(scope==='diag') return {question:diagnostic[Number(id)].question,title:'Входная диагностика'}
  if(scope==='advanced'){
    const module=advanced.find(module=>module.id===id)!
    return {question:advancedQuestion(module),title:module.title}
  }
  const day=core.find(day=>day.id===scope)!
  return {question:day.questions[Number(id)],title:day.label}
}
function errorQueue(){
  const errors=trackErrors()
  if(!errors.length) return '<div class="content-card"><h2>Очередь пуста</h2><p>Ошибки этого трека появятся здесь. Верный повтор убирает вопрос из очереди.</p></div>'
  return '<div class="content-stack compact-width">'+errors.map(key=>{
    const {question,title}=errorQuestion(key)
    return `<article class="content-card"><p class="eyebrow">${esc(title)}</p><h2>${esc(question.prompt)}</h2><div class="answers">${question.options.map((option,i)=>`<button class="answer" data-retry="${key}" data-option="${i}"><span>${'АБВ'[i]}</span>${esc(option)}</button>`).join('')}</div></article>`
  }).join('')+'</div>'
}
function bookmarks(){
  const items=[...core.filter(day=>entry('core',day.id).bookmark).map(day=>[day.title,lessonLink(day.id)]),...advanced.filter(module=>entry('advanced',module.id).bookmark).map(module=>[module.title,moduleLink(module.id)])]
  return `<article class="content-card"><h2>Сохранённые уроки</h2>${items.length?items.map(([title,url])=>`<a class="aside-link" href="${url}">${esc(title)}${icon('chevron',16)}</a>`).join(''):'<p>Добавь нужные уроки в закладки, чтобы быстро вернуться к ним.</p>'}</article>`
}
function interviewPage(){
  const section=interview[interviewIndex]
  const day=core[interviewIndex]
  const results=core.map(item=>data.interview[item.id]?.score??null)
  const scored=results.filter(score=>score!==null)
  const average=scored.length?(scored.reduce((sum,n)=>sum+n,0)/scored.length).toLocaleString('ru',{maximumFractionDigits:1}):'—'
  const state=data.interview[day.id]??{response:'',score:null}
  return head('ДЕНЬ 07 · 2 Ч','Итоговое интервью','Шесть инженерных кейсов. Оцени ответы самостоятельно по критериям.')
  +`<div class="lesson-toolbar" role="group" aria-label="Разделы интервью">${choose('Кейсы','theory',panel==='theory')}${choose('Как отвечать','guide',panel==='guide')}${choose('Видео','videos',panel==='videos')}</div>`
  +(panel==='videos'?videoSection('interview'):panel==='guide'?detailView(deepDives.interview):
  `<div class="lesson-layout"><div class="content-stack"><article class="content-card prose"><p class="eyebrow">КЕЙС ${interviewIndex+1} ИЗ 6 · ${day.label}</p><h2>${esc(section.prompt)}</h2><label>Мой ответ<textarea data-interview-answer maxlength="10000" rows="6" placeholder="Что произошло, как проверю гипотезу, какие есть компромиссы…">${esc(state.response)}</textarea></label>
  <button class="button secondary" type="button" data-action="reveal" aria-expanded="${openRevealed}">${openRevealed?'Скрыть критерии':'Показать критерии'}</button>
  ${openRevealed?`<div class="callout"><strong>Опорные пункты ответа</strong><p>${section.evidence}</p></div><p>0–3: назвал отдельные термины. 4–6: объяснил механизм. 7–9: добавил диагностику и компромисс. 10: уверенно применил механизм и объяснил границы решения.</p>`:''}
  <label class="rating-label">Самооценка<select data-interview-score><option value="">Не оценено</option>${Array.from({length:11},(_,n)=>`<option value="${n}" ${state.score===n?'selected':''}>${n} / 10</option>`).join('')}</select></label></article>
  <div class="button-row"><button class="button secondary" data-action="interview-back" ${interviewIndex===0?'disabled':''}>${icon('back',17)} Назад</button>
  ${interviewIndex<5?'<button class="button primary" data-action="interview-next">Следующий кейс '+icon('arrow',17)+'</button>':action('К карте компетенций','#/skills','arrow')}</div></div>
  <aside class="aside-card"><div class="aside-card-head">${icon('chart',18)}<h3>Оценка интервью</h3></div><p><strong class="rating-total">${average}</strong> / 10 · ${scored.length} из 6 оценено</p><p>10/10 означает уверенное владение темами программы.</p>
  ${core.map((item,i)=>`<button class="interview-section ${i===interviewIndex?'selected':''}" data-interview-index="${i}" aria-pressed="${i===interviewIndex}"><span>${item.label}</span><b>${results[i]??'—'}</b></button>`).join('')}</aside></div>`)
}
const languageTabs=()=>`<div class="language-tabs" role="group" aria-label="Язык ресурсов"><button data-lang="ru" class="${resourceLanguage==='ru'?'active':''}" aria-pressed="${resourceLanguage==='ru'}">RU</button><button data-lang="en" class="${resourceLanguage==='en'?'active':''}" aria-pressed="${resourceLanguage==='en'}">EN</button></div>`
function resourceCard(resource:Resource){
  return `<div class="resource-item"><div class="chip-list"><span class="tag">${resource.priority}</span><span class="tag">${resource.format}</span><span class="tag">${resource.level}</span><span class="tag">${minutes(resource.minutes)}</span></div>
  <h3><a href="${esc(resource.url)}" target="_blank" rel="noopener noreferrer">${esc(resource.title)} ${icon('external',16)}</a></h3><p>${esc(resource.author)} · ${esc(resource.sections)}</p><p class="help">Пререквизиты: ${esc(resource.prereq)}${resource.access?' · '+esc(resource.access):''}</p></div>`
}
function filterInput(name:keyof typeof filters,label:string,values:[string,string][]){
  return `<label>${label}<select data-filter="${name}"><option value="">Все</option>${values.map(([value,text])=>`<option value="${esc(value)}" ${filters[name]===value?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`
}
function library(){
  const heading=head('','Библиотека','Видео, лекции и первоисточники по темам курса.',languageTabs())
    +`<div class="lesson-toolbar" role="group" aria-label="Разделы библиотеки">${choose('Материалы','theory',panel==='theory')}${choose('Видео','videos',panel==='videos')}</div>`
  if(panel==='videos') return heading+videoLibrary()
  const groups=resourceLanguage==='ru'?core:advanced
  const options=(values:string[]):[string,string][]=>[...new Set(values)].map(value=>[value,value])
  const resources=groups.flatMap(group=>group.sources.map(resource=>({group,resource})))
  const filtered=resources.filter(({group,resource})=>(!filters.topic||group.id===filters.topic)
    &&(!filters.priority||resource.priority===filters.priority)&&(!filters.level||resource.level===filters.level)
    &&(!filters.format||resource.format===filters.format)&&(!filters.time|| (filters.time==='short'?resource.minutes<=120:resource.minutes>120)))
  return heading+`<article class="content-card"><div class="filter-grid">${filterInput('topic','Тема',groups.map(group=>[group.id,group.title]))}${filterInput('priority','Приоритет',options(resources.map(item=>item.resource.priority)))}${filterInput('level','Сложность',options(resources.map(item=>item.resource.level)))}${filterInput('format','Формат',options(resources.map(item=>item.resource.format)))}${filterInput('time','Время',[['short','До 2 часов'],['long','Больше 2 часов']])}</div>
  <div class="content-heading resource-count"><strong>Найдено: ${filtered.length}</strong><button class="button subtle" data-action="filters-reset">Сбросить фильтры</button></div>
  ${filtered.length?filtered.map(({group,resource})=>`<div class="library-result"><a class="text-link" href="${resourceLanguage==='ru'?lessonLink(group.id):moduleLink(group.id)}">${group.title} ${icon('chevron',14)}</a>${resourceCard(resource)}</div>`).join(''):'<p>Нет материалов с такими фильтрами.</p>'}</article>`
}
function videoLibrary(){
  const topics=[...core,{id:'interview',title:'Итоговое интервью'},...advanced]
  const candidates=filters.topic?videosFor(filters.topic):Object.values(lessonVideos).flat()
  const entries=new Map(candidates.filter(video=>video.lang===resourceLanguage).map(video=>[video.id,video]))
  return `<section class="content-card"><div class="content-heading video-filter">
    ${filterInput('topic','Тема',topics.map(topic=>[topic.id,topic.title]))}
    <span>Видео: ${entries.size}</span></div>
    <div class="video-grid">${[...entries.values()].map(videoCard).join('')}</div></section>`
}
function settingsPage(){
  return head('','Настройки','Управление темой и локальными данными обучения.')
  +`<div class="content-stack compact-width"><article class="content-card"><h2>Оформление</h2><p>Текущая тема: ${data.theme==='light'?'светлая':'тёмная'}.</p><button class="button secondary" data-action="theme">${icon(data.theme==='light'?'moon':'sun',18)} ${data.theme==='light'?'Включить тёмную тему':'Включить светлую тему'}</button></article>
  <article class="content-card"><h2>Резервная копия</h2><p>Экспорт сохраняет прогресс обоих треков, заметки и самооценки. Импорт заменяет данные этого браузера.</p>
  <div class="button-row"><button class="button primary" data-action="export">${icon('download',17)} Экспорт JSON</button><button class="button secondary" data-action="import">${icon('upload',17)} Импорт JSON</button><input id="import-file" class="sr-only" type="file" accept=".json,application/json" tabindex="-1" aria-label="Файл прогресса"></div></article>
  <article class="content-card"><h2>Сбросить прогресс</h2><p>Удаляет учебные результаты, заметки, закладки и ссылки. Перед сбросом появится подтверждение.</p><button class="button danger" data-action="reset">${icon('reset',17)} Сбросить прогресс</button></article></div>`
}
function activeLesson(){
  const [route,id]=current().split('/')
  if(route==='learn'&&core.some(day=>day.id===id)) return {track:'core' as const,id}
  if(route==='advanced'&&advanced.some(item=>item.id===id)) return {track:'advanced' as const,id}
}
function setAnswer(scope:string,index:number,choice:number){
  const lesson=activeLesson()
  if(scope==='diagnostic'){
    const question=diagnostic[index]?.question
    if(!question) return
    data.diagnostic[index]=choice
    recordError('diag:'+index,choice!==question.correct)
  } else if(lesson) {
    editable(lesson.track,lesson.id).answers[index]=choice
    if(lesson.track==='core'){
      const question=core.find(day=>day.id===lesson.id)?.questions[index]
      if(question) recordError(lesson.id+':'+index,choice!==question.correct)
    } else {
      recordError('advanced:'+lesson.id,choice!==advancedQuestion(advanced.find(module=>module.id===lesson.id)!).correct)
    }
  }
  save()
}
function recordError(key:string,wrong:boolean){
  if(wrong && !data.errors.includes(key)) data.errors.push(key)
  if(!wrong) data.errors=data.errors.filter(error=>error!==key)
}
function render(focus?:HTMLElement){
  document.documentElement.dataset.theme=data.theme
  const focusAttributes=focus?[...focus.attributes].filter(attr=>attr.name.startsWith('data-')):[]
  root.innerHTML=shell()
  if(focusAttributes.length){
    const selector=focusAttributes.map(attr=>'['+attr.name+'="'+CSS.escape(attr.value)+'"]').join('')
    const replacement=root.querySelector<HTMLElement>(selector)
    if(replacement&&!replacement.matches(':disabled')) replacement.focus({preventScroll:true})
    else if(focusAttributes.some(attr=>attr.name==='data-action'&&attr.value.startsWith('sim-'))) {
      root.querySelector<HTMLElement>('[data-action="sim-back"]:not(:disabled)')?.focus({preventScroll:true})
    }
  }
}
function routeChanged(focus=true){
  if(hash()==='content') return
  const route=current()
  const query=hash().split('?')[1]
  panel=query==='quiz'?'quiz':query==='project'?'project':query==='roadmap'?'roadmap':query==='errors'?'errors':query==='videos'?'videos':'theory'
  if(route==='bootcamp'||route.startsWith('learn/')){
    data.track='core';resourceLanguage='ru'
  }
  if(route==='advanced'||route.startsWith('advanced/')){
    data.track='advanced';resourceLanguage='en'
  }
  if(route==='resources'){
    resourceLanguage=data.track==='advanced'?'en':'ru'
    filters={priority:'',format:'',level:'',time:'',topic:''}
  }
  if(route==='diagnostic'){
    const missing=diagnostic.findIndex((_,i)=>data.diagnostic[i]===undefined)
    diagnosticIndex=missing<0?0:missing
  }
  if(route==='interview'){
    const missing=core.findIndex(day=>data.interview[day.id]?.score==null)
    interviewIndex=missing<0?0:missing
  }
  menuOpen=false; showNotes=false; openRevealed=false; simId=''; cardIndex=0; flipped=false
  if(focus) notice=''
  save();render()
  if(focus){
    window.scrollTo(0,0)
    root.querySelector<HTMLElement>('#content')?.focus({preventScroll:true})
  }
}
function showNotice(message:string){
  notice=message
  const existing=root.querySelector('.notice')
  if(existing) existing.textContent=message
  else{
    const status=document.createElement('p')
    status.className='notice'
    status.setAttribute('role','status')
    status.textContent=message
    root.querySelector('.main')?.append(status)
  }
}
root.addEventListener('click',event=>{
  const target=(event.target as HTMLElement).closest<HTMLElement>('button, a')
  if(!target) return
  const d=target.dataset
  const action=d.action
  if(target.matches('a')){
    if(menuOpen&&target.getAttribute('href')==='#/'+current()){menuOpen=false;render()}
    return
  }
  notice=''
  if(d.track){
    data.track=d.track==='advanced'?'advanced':'core';cardIndex=0;flipped=false;save()
  } else if(d.panel){
    panel=d.panel;openRevealed=false
    if(panel==='sources') resourceLanguage=data.track==='core'?'ru':'en'
    if(current()==='resources') filters={priority:'',format:'',level:'',time:'',topic:''}
  } else if(d.lang){
    resourceLanguage=d.lang==='en'?'en':'ru'
    if(panel!=='videos') filters={priority:'',format:'',level:'',time:'',topic:''}
  } else if(d.question!==undefined){
    setAnswer(d.scope??'',Number(d.question),Number(d.option))
  } else if(d.retry){
    const [scope,id]=d.retry.split(':')
    const index=Number(id)
    const choice=Number(d.option)
    const {question}=errorQuestion(d.retry)
    if(scope==='diag') data.diagnostic[index]=choice
    else if(scope==='advanced') editable('advanced',id).answers[0]=choice
    else editable('core',scope).answers[index]=choice
    const wrong=choice!==question.correct
    recordError(d.retry,wrong)
    notice=(wrong?'Попробуй ещё раз. ':'Верно. ')+question.feedback[choice]
    save()
  } else if(d.toggleEntry){
    const lesson=activeLesson()
    if(lesson){
      const record=editable(lesson.track,lesson.id)
      const field=d.toggleEntry as 'theory'|'practice'|'bookmark'
      record[field]=!record[field];save()
    }
  } else if(d.removeLink!==undefined){
    const lesson=activeLesson()
    if(lesson) {editable(lesson.track,lesson.id).links.splice(Number(d.removeLink),1);save()}
  } else if(d.interviewIndex!==undefined){
    interviewIndex=Number(d.interviewIndex);openRevealed=false
  } else if(action==='menu') menuOpen=!menuOpen
  else if(action==='theme'){data.theme=data.theme==='light'?'dark':'light';save()}
  else if(action==='detail') detailMode=!detailMode
  else if(action==='notes') showNotes=!showNotes
  else if(action==='reveal') openRevealed=!openRevealed
  else if(action==='sim-back') step=Math.max(0,step-1)
  else if(action==='sim-next') step=Math.min(simulations[simId].limit,step+1)
  else if(action==='sim-reset') step=0
  else if(action==='diag-back') diagnosticIndex=Math.max(0,diagnosticIndex-1)
  else if(action==='diag-next') diagnosticIndex=Math.min(diagnostic.length-1,diagnosticIndex+1)
  else if(action==='interview-back'){interviewIndex=Math.max(0,interviewIndex-1);openRevealed=false}
  else if(action==='interview-next'){interviewIndex=Math.min(5,interviewIndex+1);openRevealed=false}
  else if(action==='flip') flipped=!flipped
  else if(action==='card-back'){cardIndex=Math.max(0,cardIndex-1);flipped=false}
  else if(action==='card-next'){cardIndex=(cardIndex+1)%reviewCards().length;flipped=false}
  else if(action==='filters-reset') filters={priority:'',format:'',level:'',time:'',topic:''}
  else if(action==='export'){
    const objectUrl=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    const link=document.createElement('a')
    link.href=objectUrl;link.download='cs-academy-progress.json';link.click()
    window.setTimeout(()=>URL.revokeObjectURL(objectUrl),1000)
    notice='Резервная копия подготовлена.'
  } else if(action==='import'){root.querySelector<HTMLInputElement>('#import-file')?.click();return}
  else if(action==='reset'){
    if(!window.confirm('Сбросить прогресс обоих треков, заметки и закладки?')) return
    const theme=data.theme
    data=newProgress();data.theme=theme;save();notice='Прогресс сброшен.'
  } else return
  render(target)
  if(action==='menu'&&menuOpen) root.querySelector<HTMLElement>('.navigation a')?.focus()
})
root.addEventListener('change',async event=>{
  const target=event.target as HTMLInputElement|HTMLSelectElement
  const d=target.dataset
  const lesson=activeLesson()
  if(d.criterion!==undefined&&lesson){
    editable(lesson.track,lesson.id).criteria[Number(d.criterion)]=(target as HTMLInputElement).checked;save()
  } else if(d.project!==undefined){data.project[Number(d.project)]=(target as HTMLInputElement).checked;save()}
  else if(d.simId!==undefined){simId=target.value;simValue=simulations[simId].initial;step=0}
  else if(d.simValue!==undefined){simValue=Number(target.value);step=0}
  else if(d.filter!==undefined) filters[d.filter as keyof typeof filters]=target.value
  else if(d.interviewScore!==undefined){
    const id=core[interviewIndex].id
    const answer=data.interview[id]??={response:'',score:null}
    answer.score=target.value===''?null:Number(target.value);save()
  } else if(target.id==='import-file'){
    const file=(target as HTMLInputElement).files?.[0]
    if(!file) return
    try {
      if(file.size>5_000_000) throw new Error('Файл превышает 5 МБ.')
      const imported=normalize(JSON.parse(await file.text()))
      if(!window.confirm('Заменить текущий прогресс данными из файла?')){target.value='';return}
      data=imported;save();notice='Прогресс импортирован.'
    } catch(error) {
      notice=error instanceof SyntaxError?'В файле нет корректного JSON.':error instanceof Error?error.message:'Не удалось импортировать файл.'
    }
  } else return
  render(target)
})
root.addEventListener('input',event=>{
  const field=event.target as HTMLTextAreaElement
  if(field.dataset.notes!==undefined){
    const lesson=activeLesson()
    if(lesson){editable(lesson.track,lesson.id).notes=field.value;save()}
  }
  if(field.dataset.interviewAnswer!==undefined){
    const id=core[interviewIndex].id
    const answer=data.interview[id]??={response:'',score:null}
    answer.response=field.value;save()
  }
})
root.addEventListener('submit',event=>{
  const form=event.target as HTMLFormElement
  if(form.dataset.form!=='link') return
  event.preventDefault()
  const lesson=activeLesson()
  if(!lesson) return
  const values=new FormData(form)
  const url=safeUrl(values.get('url'))
  if(!url){showNotice('Введите ссылку с протоколом https:// или http://.');return}
  const record=editable(lesson.track,lesson.id)
  if(record.links.length>=30){showNotice('В этом уроке уже сохранено 30 ссылок.');return}
  record.links.push({title:String(values.get('title')??'').trim()||url,url});save()
  notice='Ссылка добавлена.'
  render()
  root.querySelector<HTMLInputElement>('.link-form input')?.focus()
})
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&menuOpen){menuOpen=false;render();root.querySelector<HTMLElement>('.mobile-menu')?.focus()}
})
document.querySelector('.skip-link')?.addEventListener('click',event=>{
  event.preventDefault();root.querySelector<HTMLElement>('#content')?.focus()
})
window.addEventListener('hashchange',()=>routeChanged())
routeChanged(false)
