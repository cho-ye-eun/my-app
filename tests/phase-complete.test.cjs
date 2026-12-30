const { test } = require('node:test')
const assert = require('node:assert/strict')
const { resolve, dirname } = require('node:path')

const api = import('../scripts/phase-complete.mjs')
const root = process.cwd()
const head = 'a'.repeat(40)

function scenario(options = {}) {
  const calls = []
  let staged = false
  const run = (program, rawArgs, cwd) => {
    assert.equal(program, 'git')
    assert.deepEqual(rawArgs.slice(0,3), ['--literal-pathspecs','-c','credential.interactive=never'])
    const args = rawArgs.slice(3)
    calls.push(args)
    const command = args.join(' ')
    let stdout = ''
    if (command === 'rev-parse --show-toplevel') stdout = root
    else if (command === 'symbolic-ref --quiet --short HEAD') stdout = 'main'
    else if (command === 'remote get-url origin') stdout = options.origin ?? 'https://github.com/cho-ye-eun/my-app.git'
    else if (command === 'remote get-url --push --all origin') stdout = options.pushUrl ?? 'https://github.com/cho-ye-eun/my-app.git'
    else if (command === 'rev-parse --abbrev-ref --symbolic-full-name @{upstream}') stdout = options.upstream ?? 'origin/main'
    else if (command === 'ls-files --unmerged -z') stdout = options.unmerged ?? ''
    else if (command === 'diff --cached --name-only -z') stdout = staged ? (options.staged ?? 'app/page.tsx\0') : (options.preStaged ?? '')
    else if (args[0] === 'fetch') {
      if (options.fetchError) throw new Error('network blocked')
    } else if (command === 'rev-list --left-right --count HEAD...FETCH_HEAD') stdout = options.counts ?? '0\t0'
    else if (command === 'log FETCH_HEAD..HEAD --format=%s') stdout = options.subjects ?? '[phase 2] completed'
    else if (args[0] === 'add') staged = true
    else if (command === 'diff --cached --check') { /* clean diff */ }
    else if (args[0] === 'commit') staged = false
    else if (args[0] === 'push') {
      if (options.pushError) throw new Error('push blocked')
    } else if (command === 'rev-parse HEAD') stdout = head
    else if (args[0] === 'ls-remote') stdout = `${options.remoteHead ?? head}\trefs/heads/main\n`
    else throw new Error(`Unexpected git command: ${command}`)
    return { status:0, stdout, stderr:'' }
  }
  const verify = () => { calls.push(['verify']); if (options.verifyError) throw new Error('tests failed') }
  return { calls, run, verify, cwd:root, log:()=>{} }
}
const args = ['--phase','2','--message','Complete calendar rules','--paths','app/page.tsx']

test('페이즈 인자와 경로 목록이 필수다', async () => {
  const {parseArgs}=await api
  assert.throws(()=>parseArgs([]),/phase/)
  assert.throws(()=>parseArgs(['--phase','2']),/paths/)
  assert.throws(()=>parseArgs(['--phase','2','--force']),/알 수 없는/)
  assert.throws(()=>parseArgs(['--phase','2','--push-only','--paths','app']),/제거/)
  assert.equal(parseArgs(['--phase','0-1','--paths','docs']).phase,'0-1')
})
test('전체 저장소·상위 폴더·Git 메타데이터는 자동 스테이징하지 않는다', async () => {
  const {scopedPaths}=await api
  for (const path of ['.','..',resolve(dirname(root),'outside'),'.git/config','.GIT/config','.aws/credentials']) {
    assert.throws(()=>scopedPaths(root,[path]))
  }
  assert.deepEqual(scopedPaths(root,['docs/개발 계획.md','docs/개발 계획.md']),['docs/개발 계획.md'])
})
test('dry-run은 검증·fetch·add·commit·push 없이 읽기만 한다', async () => {
  const {completePhase}=await api; const env=scenario()
  assert.equal(completePhase(['--dry-run',...args],env).dryRun,true)
  assert.ok(!env.calls.some(([command])=>['verify','fetch','add','commit','push'].includes(command)))
})
test('fetch URL 또는 별도 push URL이 다르면 업로드하지 않는다', async () => {
  const {completePhase}=await api
  for (const options of [{origin:'https://github.com/other/repo.git'},{pushUrl:'https://github.com/other/repo.git'},{pushUrl:'https://github.com/cho-ye-eun/my-app.git\nhttps://other.example/repo'}]) {
    const env=scenario(options); assert.throws(()=>completePhase(args,env))
    assert.ok(!env.calls.some(([command])=>['verify','fetch','add','commit','push'].includes(command)))
  }
})
test('사용자가 스테이징한 파일·병합 충돌·다른 upstream을 보존하고 중단한다', async () => {
  const {completePhase}=await api
  for (const options of [{preStaged:'personal.txt\0'},{unmerged:'conflict'},{upstream:'other/main'}]) {
    const env=scenario(options); assert.throws(()=>completePhase(args,env))
    assert.ok(!env.calls.some(([command])=>['fetch','add','commit','push','reset','restore'].includes(command)))
  }
})
test('검증 실패나 fetch 권한 오류에서는 스테이징하지 않는다', async () => {
  const {completePhase}=await api
  for (const options of [{verifyError:true},{fetchError:true}]) {
    const env=scenario(options); assert.throws(()=>completePhase(args,env))
    assert.ok(!env.calls.some(([command])=>['add','commit','push'].includes(command)))
  }
})
test('원격 변경 또는 미검토 로컬 커밋을 강제로 덮어쓰지 않는다', async () => {
  const {completePhase}=await api
  for (const counts of ['0\t1','1\t0','1\t1']) {
    const env=scenario({counts}); assert.throws(()=>completePhase(args,env))
    assert.ok(!env.calls.some(([command])=>['add','commit','push','merge','rebase','reset'].includes(command)))
  }
})
test('성공 경로는 검증 후 지정 파일만 커밋하고 원격 HEAD까지 비교한다', async () => {
  const {completePhase}=await api; const env=scenario()
  assert.deepEqual(completePhase(args,env),{committed:true,pushed:true,head})
  assert.deepEqual(env.calls.find(([command])=>command==='add'),['add','-A','--','app/page.tsx'])
  assert.deepEqual(env.calls.find(([command])=>command==='commit'),['commit','-m','[phase 2] Complete calendar rules'])
  assert.deepEqual(env.calls.find(([command])=>command==='push'),['push','origin','HEAD:refs/heads/main'])
  assert.ok(env.calls.findIndex(([command])=>command==='verify') < env.calls.findIndex(([command])=>command==='add'))
  assert.ok(env.calls.some(([command])=>command==='ls-remote'))
})
test('범위 밖 파일이 스테이징되면 커밋하지 않는다', async () => {
  const {completePhase}=await api; const env=scenario({staged:'app/page.tsx\0personal.txt\0'})
  assert.throws(()=>completePhase(args,env),/지정 범위 밖/)
  assert.ok(!env.calls.some(([command])=>['commit','push'].includes(command)))
})
test('공백과 한국어 파일명은 셸 코드가 아닌 단일 인자로 전달한다', async () => {
  const {completePhase}=await api; const filename='docs/개발 계획.md'
  const env=scenario({staged:`${filename}\0`})
  completePhase(['--phase','2','--paths',filename],env)
  assert.deepEqual(env.calls.find(([command])=>command==='add'),['add','-A','--',filename])
})
test('push 실패 시 새 커밋을 보존하고 같은 페이즈만 push-only로 재시도한다', async () => {
  const {completePhase}=await api
  const failed=scenario({pushError:true}); assert.throws(()=>completePhase(args,failed),/push blocked/)
  assert.ok(failed.calls.some(([command])=>command==='commit'))
  assert.ok(!failed.calls.some(([command])=>['reset','revert','restore'].includes(command)))
  const retry=scenario({counts:'1\t0'})
  assert.equal(completePhase(['--phase','2','--push-only'],retry).pushed,true)
  assert.ok(!retry.calls.some(([command])=>['add','commit'].includes(command)))
  const unrelated=scenario({counts:'1\t0',subjects:'Personal unpublished change'})
  assert.throws(()=>completePhase(['--phase','2','--push-only'],unrelated),/다른 작업/)
  assert.ok(!unrelated.calls.some(([command])=>command==='push'))
})
test('push 이후 서버 HEAD가 다르면 동기화 성공으로 기록하지 않는다', async () => {
  const {completePhase}=await api; const env=scenario({remoteHead:'b'.repeat(40)})
  assert.throws(()=>completePhase(args,env),/원격 HEAD/)
})
test('변경 파일도 미전송 커밋도 없으면 빈 커밋과 push를 생략한다', async () => {
  const {completePhase}=await api; const env=scenario({staged:''})
  assert.deepEqual(completePhase(args,env),{committed:false,pushed:false})
  assert.ok(!env.calls.some(([command])=>['commit','push'].includes(command)))
})
