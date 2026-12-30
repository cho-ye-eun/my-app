import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const EXPECTED_REPOSITORY = '/cho-ye-eun/my-app'

export function parseArgs(args) {
  const options = { phase: '', message: '', paths: [], dryRun: false, pushOnly: false }
  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--phase': options.phase = args[++i] ?? ''; break
      case '--message': options.message = args[++i] ?? ''; break
      case '--dry-run': options.dryRun = true; break
      case '--push-only': options.pushOnly = true; break
      case '--paths': options.paths = args.slice(i + 1); i = args.length; break
      default: throw new Error(`알 수 없는 인자: ${args[i]}`)
    }
  }
  if (!/^\d+(?:-\d+)?$/.test(options.phase)) throw new Error('--phase에 페이즈 번호를 지정해 주세요.')
  if (!options.pushOnly && !options.paths.length) throw new Error('--paths 뒤에 이번 작업의 파일을 명시해 주세요.')
  if (options.pushOnly && options.paths.length) throw new Error('--push-only에서는 파일을 스테이징하지 않습니다. --paths를 제거해 주세요.')
  options.message ||= `Complete phase ${options.phase}`
  return options
}

export function scopedPaths(root, inputs) {
  return [...new Set(inputs.map((input) => {
    const path = relative(root, resolve(root, input))
    if (!path || path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path)) {
      throw new Error('저장소 전체 또는 저장소 밖 경로는 자동 스테이징할 수 없어요. 파일 범위를 지정해 주세요.')
    }
    const normalized = path.split(sep).join('/')
    if (normalized.split('/').some((part) => ['.git', '.aws', '.codex'].includes(part.toLowerCase()))) {
      throw new Error('Git 메타데이터와 개인 실행 설정은 페이즈 커밋 대상이 아닙니다.')
    }
    return normalized
  }))]
}

function checkRemote(value) {
  let url
  try { url = new URL(value) } catch { throw new Error('승인된 HTTPS origin 주소인지 확인해 주세요.') }
  const repository = url.pathname.replace(/\/$/, '').replace(/\.git$/, '').toLowerCase()
  if (url.protocol !== 'https:' || url.host !== 'github.com' || repository !== EXPECTED_REPOSITORY || url.username || url.password || url.search || url.hash) {
    throw new Error('origin이 승인된 github.com/cho-ye-eun/my-app 저장소와 다릅니다. 자동 업로드를 중단합니다.')
  }
}

function redact(value) {
  return value.replace(/https:\/\/[^\s/@]+:[^\s/@]+@/g, 'https://[redacted]@')
}

export function execute(program, args, cwd, allowed = [0]) {
  const result = spawnSync(program, args, {
    cwd, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024,
    // Automated execution uses existing credentials and never leaves a hidden sign-in prompt waiting.
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' },
  })
  if (result.error) throw result.error
  if (!allowed.includes(result.status)) {
    throw new Error(redact((result.stderr || result.stdout || `${program}: exit ${result.status}`).trim()))
  }
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }
}

export function verifyProject(cwd, run = execute, log = console.log) {
  const candidates = [process.env.npm_execpath, resolve(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js')]
  const npm = candidates.find((candidate) => candidate && existsSync(candidate) && /npm-cli\.js$/.test(candidate))
  if (!npm) throw new Error('npm CLI를 찾지 못했습니다. npm run phase:complete 명령으로 실행해 주세요.')
  for (const script of ['test', 'typecheck', 'build']) {
    log(`검증: npm run ${script}`)
    const result = run(process.execPath, [npm, 'run', script], cwd)
    log(result.stdout)
    if (result.stderr) log(result.stderr)
  }
}

export function completePhase(args, { cwd = process.cwd(), run = execute, verify = verifyProject, log = console.log } = {}) {
  const options = parseArgs(args)
  const git = (args, allowed) => run('git', ['--literal-pathspecs', '-c', 'credential.interactive=never', ...args], cwd, allowed)
  const root = git(['rev-parse', '--show-toplevel']).stdout.trim()
  cwd = root
  const paths = scopedPaths(root, options.paths)
  const branch = git(['symbolic-ref', '--quiet', '--short', 'HEAD']).stdout.trim()
  checkRemote(git(['remote', 'get-url', 'origin']).stdout.trim())
  // A pushurl can point elsewhere even when the fetch URL looks correct.
  const pushUrls = git(['remote', 'get-url', '--push', '--all', 'origin']).stdout.trim().split(/\r?\n/)
  if (pushUrls.length !== 1) throw new Error('push 대상은 승인된 저장소 한 곳이어야 합니다.')
  checkRemote(pushUrls[0])
  const upstream = git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']).stdout.trim()
  if (upstream !== `origin/${branch}`) throw new Error('현재 브랜치의 upstream이 같은 origin 브랜치가 아닙니다. 먼저 확인해 주세요.')
  if (git(['ls-files', '--unmerged', '-z']).stdout) throw new Error('해결되지 않은 병합 충돌이 있어 자동 동기화를 중단합니다.')
  if (git(['diff', '--cached', '--name-only', '-z']).stdout) throw new Error('기존 스테이징 변경이 있습니다. 사용자 변경과 섞이지 않도록 중단합니다.')

  log(`대상: cho-ye-eun/my-app, ${branch}, phase ${options.phase}`)
  log(options.pushOnly ? '기존 페이즈 커밋 push 재시도' : `검토할 경로: ${paths.join(', ')}`)
  if (options.dryRun) {
    log('미리보기 완료: 검증 실행·fetch·스테이징·커밋·push를 하지 않았습니다.')
    return { dryRun: true, paths, branch }
  }

  verify(cwd, run, log)
  git(['fetch', '--no-tags', 'origin', branch])
  const counts = git(['rev-list', '--left-right', '--count', 'HEAD...FETCH_HEAD']).stdout.trim()
  if (!/^\d+\s+\d+$/.test(counts)) throw new Error('로컬과 원격 이력 차이를 확인하지 못했습니다.')
  const [ahead, behind] = counts.split(/\s+/).map(Number)
  if (behind) throw new Error('원격에 먼저 반영할 변경이 있습니다. 강제 push나 자동 병합 없이 중단합니다.')
  if (ahead) {
    if (!options.pushOnly) throw new Error('미전송 로컬 커밋이 있습니다. 내용을 검토한 뒤 같은 페이즈의 --push-only로 재시도해 주세요.')
    const subjects = git(['log', 'FETCH_HEAD..HEAD', '--format=%s']).stdout.trim().split(/\r?\n/)
    if (!subjects.every((subject) => subject.startsWith(`[phase ${options.phase}] `))) {
      throw new Error('다른 작업의 미전송 커밋이 섞여 있어 자동 push를 중단합니다.')
    }
  }
  let committed = false
  if (!options.pushOnly) {
    // Pass literal paths as an argument array; never interpolate filenames into shell commands.
    git(['add', '-A', '--', ...paths])
    const staged = git(['diff', '--cached', '--name-only', '-z']).stdout.split('\0').filter(Boolean)
    if (staged.some((file) => !paths.some((path) => file === path || file.startsWith(`${path}/`)))) {
      throw new Error('지정 범위 밖의 스테이징 변경이 발견됐습니다. 커밋하지 않고 중단합니다.')
    }
    git(['diff', '--cached', '--check'])
    if (staged.length) {
      git(['commit', '-m', `[phase ${options.phase}] ${options.message}`])
      committed = true
    }
  }
  if (committed || ahead) {
    try {
      git(['push', 'origin', `HEAD:refs/heads/${branch}`])
    } catch (error) {
      log(`로컬 커밋은 보존했습니다. 권한/인증을 해결한 뒤 npm run phase:complete -- --phase ${options.phase} --push-only 로 재시도하세요.`)
      throw error
    }
    // Verify against the server, not only a potentially stale origin tracking ref.
    const local = git(['rev-parse', 'HEAD']).stdout.trim()
    const remote = git(['ls-remote', '--exit-code', 'origin', `refs/heads/${branch}`]).stdout.trim().split(/\s+/)[0]
    if (local !== remote) throw new Error('push 이후 원격 HEAD가 로컬과 다릅니다. 성공으로 기록하지 않고 확인을 요청합니다.')
    log(`동기화 확인 완료: ${local}`)
    return { committed, pushed: true, head: local }
  }
  log('새 커밋과 전송할 커밋이 없습니다. 원격 이력과 일치합니다.')
  return { committed: false, pushed: false }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try { completePhase(process.argv.slice(2)) } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
