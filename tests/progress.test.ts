import test from 'node:test'
import assert from 'node:assert/strict'
import {advanced, project} from '../src/advanced.ts'
import {core, diagnostic, interview} from '../src/core.ts'
import {createEntry, newProgress, normalize, safeUrl, skill} from '../src/progress.ts'
import {simulations} from '../src/sims.ts'

test('course content links to existing modules and demonstrations', () => {
  assert.equal(core.length + 1, 7)
  assert.equal(core.reduce((sum, lesson) => sum + lesson.minutes, 120), 900)
  assert.equal(advanced.length, 11)
  assert.equal(advanced.flatMap(module => module.sources).length, 28)
  assert.equal(interview.length, core.length)
  assert.equal(diagnostic.length, 4)
  const ids = new Set(advanced.map(module => module.id))
  for (const lesson of [...core, ...advanced]) {
    const links = 'related' in lesson ? lesson.related : lesson.prerequisites
    assert.ok(links.every(id => ids.has(id)))
    assert.ok(lesson.sims.every(id => id in simulations))
    assert.ok(lesson.sources.every(resource => safeUrl(resource.url)))
  }
})

test('verified competence requires theory, practice, correct answers and all evidence', () => {
  const entry = createEntry()
  assert.equal(skill(entry, false), 0)
  entry.theory = true
  assert.equal(skill(entry, false), 1)
  entry.practice = true
  assert.equal(skill(entry, true), 2)
  entry.criteria = [true, true, true]
  assert.equal(skill(entry, false), 2)
  assert.equal(skill(entry, true), 3)
})

test('progress round-trips both tracks, interviews, project, notes and errors', () => {
  const progress = newProgress()
  progress.core.os = {...createEntry(), theory:true, notes:'Наблюдение', links:[{title:'Reference',url:'https://example.com/'}]}
  progress.advanced.linux = {...createEntry(), practice:true, bookmark:true}
  progress.interview.os = {response:'Черновик',score:0}
  progress.diagnostic[1] = 0
  progress.project[project.length - 1] = true
  progress.errors = ['os:0', 'diag:1', 'advanced:linux']
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(progress))), progress)
})

test('import validates the version, answer ranges and safe note links', () => {
  assert.throws(() => normalize({version:2}))
  const progress = normalize({
    version:1,
    core:{os:{notes:'<b>literal</b>',answers:{0:7,1:0},links:[{url:'javascript:alert(1)'},{title:'Link',url:'https://example.org'}]}},
    errors:['os:0','os:0','invalid:8'],
    interview:{os:{score:99}},
  })
  assert.deepEqual(progress.core.os.answers,{1:0})
  assert.equal(progress.core.os.links.length,1)
  assert.equal(progress.core.os.notes,'<b>literal</b>')
  assert.deepEqual(progress.errors,['os:0'])
  assert.equal(progress.interview.os.score,null)
})

test('all simulation scenarios render a valid frame at every allowed input', () => {
  for (const simulation of Object.values(simulations)) {
    assert.ok(simulation.values.includes(simulation.initial))
    for (const value of simulation.values) for (let step=0;step<=simulation.limit;step++){
      const frame=simulation.frame(step,value)
      assert.ok(frame.nodes.length && frame.text)
      assert.ok(frame.active>=-1 && frame.active<frame.nodes.length)
    }
  }
})

test('comparison scenarios show distinct observed effects', () => {
  assert.match(simulations.scheduler.frame(1,8).text,/ожидают 92/)
  assert.match(simulations.search.frame(4,17).text,/найдено/)
  assert.match(simulations.search.frame(4,30).text,/отсутствует/)
  assert.match(simulations.tcp.frame(7,2).text,/retransmission сегмента 2/)
  assert.match(simulations.tls.frame(5,0).text,/не передаёт/)
  assert.match(simulations.mvcc.frame(4,1).text,/100/)
  assert.match(simulations.mvcc.frame(4,0).text,/120/)
  assert.match(simulations.raft.frame(4,2).text,/не подтверждена/)
  assert.match(simulations.raft.frame(4,3).text,/фиксирует/)
})
