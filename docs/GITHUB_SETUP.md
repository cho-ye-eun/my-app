# GitHub 동기화와 권한 진단

확인일: 2026-12-30. 대상은 `https://github.com/cho-ye-eun/my-app.git`이다.

## 현재 확인 결과

- Git 저장소·작성자 정보·Credential Manager·origin 설정이 존재한다. 로컬 main은 origin/main을 추적한다.
- 현재 HEAD는 `fc8768b`(Complete phase 0 and 1 development)다. main과 로컬에 저장된 origin/main의 차이는 0/0이다. 이것만으로 현재 서버 상태를 조회했다고 판단하지 않는다.
- `.git/index.lock`은 없다. 단순한 잠금 파일 잔재가 원인은 아니다.
- `.git`에는 샌드박스 실행 계정에 대한 명시적 쓰기 거부 규칙이 있고, `git add -- docs/GITHUB_SETUP.md`가 index.lock 생성 권한 오류로 실패했다.
- `git ls-remote --exit-code origin refs/heads/main`은 GitHub 443 연결 거부로 실패했다.
- Credential Manager의 계정 조회도 Windows 자격 증명 저장소 접근 오류로 실패했다. GitHub 계정 자체의 비밀번호나 저장소 쓰기 권한이 잘못됐다고 확인된 것은 아니다.
- 제한된 읽기 전용 조회에 대해 승격 승인을 요청했으나, 호스트가 `sandbox_approval: false` 정책으로 요청 자체를 거절했다. 이 세션에서는 승인 창을 생성할 수 없다.

따라서 원인은 Git 저장소 손상이나 잘못된 origin이 아니라 현재 Codex 실행 권한이다. Windows ACL·보안 프로그램·샌드박스·TLS·Git hooks·인증 저장 방식은 변경하지 않았다. gh 설치, 관리자 셸, 잠금 삭제, 폴더 이동만으로 해결된 것으로 간주하지 않는다.

## 필요한 최소 승인

호스트에서 이 프로젝트의 Git 작업에 대해 다음 접근을 승인할 수 있는 실행 세션이 필요하다. 현재 세션 내부에서 이 권한을 직접 설정하거나 승인 정책을 변경하지 않는다.

| 범위 | 필요한 동작 | 용도 |
| --- | --- | --- |
| 이 프로젝트의 .git | index·객체·refs·FETCH_HEAD·잠금 파일 생성/갱신 | add, commit, fetch, push 상태 기록 |
| github.com HTTPS 443 | 승인된 cho-ye-eun/my-app 저장소 조회와 push | 원격 이력 확인·일반 push·서버 해시 비교 |
| Git의 기존 인증 | Credential Manager가 현재 사용자 인증 사용 | 기존 GitHub 로그인으로 원격 접근 |

샌드박스 전체 해제·관리자 권한 상시 실행·Everyone 권한 부여·Deny ACL 삭제·평문 토큰 저장은 필요 조건으로 제시하지 않는다. 프로젝트별 Git 명령에 한정한 승인으로 진행한다. 현재 제공된 도구에는 이 정책을 변경하거나 별도로 세션 권한을 부여하는 기능이 없다.

승인 후에도 인증 오류가 나면 사용자 터미널에서 기존 계정의 GitHub 기기 인증을 진행할 수 있다. 토큰이나 비밀번호를 채팅에 보내지 않는다.

```powershell
git credential-manager github login --device
```

## 앞으로의 페이즈 완료 절차

[AGENTS.md](../AGENTS.md)에 각 페이즈 완료 후 다음 명령을 실행하는 작업 지침을 추가했다. 파일 변경 감지 때마다 커밋하는 백그라운드 프로그램은 아니다. 개발과 검증을 마친 시점에 에이전트가 실행한다.

예를 들어 페이즈 2 작업이 아래 파일에만 해당할 경우:

```powershell
npm.cmd run phase:complete -- --phase 2 --message "Complete calendar editing" --paths components/zz/event-dialog.tsx docs/개발계획.md
```

실제 작업 파일 목록으로 바꿔 실행한다. 저장소 전체 `.`은 사용할 수 없다. 다른 사람의 변경이 섞인 폴더를 통째로 지정하지 않고 파일별 경로를 우선한다. 이름 변경은 삭제된 이전 경로와 새 경로를 모두 포함한다.

실제 실행 순서:

1. 저장소·현재 브랜치·upstream·fetch/push URL을 확인한다. 승인된 저장소 한 곳으로만 전송한다.
2. 기존 staged 변경이나 병합 충돌이 있으면 중단한다. 자동 unstage·reset·stash는 하지 않는다.
3. `npm test`, `npm run typecheck`, `npm run build`를 실행한다. 하나라도 실패하면 Git 변경을 진행하지 않는다.
4. 원격을 fetch하고 이력을 비교한다. 원격이 앞서 있으면 자동 병합·강제 push 없이 중단한다.
5. 지정한 파일만 literal pathspec으로 stage한다. 범위 밖 파일이 staged 상태가 되면 커밋하지 않는다.
6. `[phase N] 설명` 형식으로 커밋한다. 빈 커밋은 만들지 않고 Git hooks를 그대로 실행한다.
7. 일반 push를 수행하고 `ls-remote`로 서버 해시와 로컬 HEAD가 같은지 확인한다. 성공이 확인된 해시만 보고한다.

미리보기는 다음과 같다. 검증 실행·네트워크·스테이징·커밋·push는 하지 않는다.

```powershell
npm.cmd run phase:complete -- --phase 2 --dry-run --paths components/zz/event-dialog.tsx docs/개발계획.md
```

이전 단계에서 로컬 커밋까지 성공했으나 push만 실패했다면 접근 문제를 해결한 후 다음을 실행한다. 지정한 페이즈 표식의 미전송 커밋만 허용하고 다른 작업의 커밋이 섞이면 중단한다.

```powershell
npm.cmd run phase:complete -- --phase 2 --push-only
```

push-only도 검증과 원격 이력 확인을 다시 수행한다. 파일을 추가로 stage하거나 새 커밋을 만들지 않는다. 강제 push, 인증·TLS·보안 설정 변경은 하지 않는다.

## 이번 작업의 검증과 남은 제한

- 실제 저장소의 읽기 전용 미리보기 성공. index·커밋·원격은 변경하지 않았다.
- 기존 42개 검사와 자동화 13개 검사를 합한 `npm test` 55개 통과.
- 자동화 검사는 명령 실행기를 대체해 실패 시 변경 방지, staged 범위, 다른 origin/push URL 차단, 원격 선행·미검토 커밋 차단, push 재시도와 서버 해시 불일치 검출을 확인했다.
- 테스트의 push 성공 사례는 대체 실행기를 사용한 검사다. GitHub 실제 업로드 성공 증거가 아니다.
- 실제 add·commit·fetch·push와 기존 인증 접근은 호스트의 제한된 권한 승인이 해결된 후 검증해야 한다. 현재 자동 동기화는 준비 상태이며 활성화 완료로 보고하지 않는다.

`.env*`, node_modules, .next, .npm-cache, .test-build, TypeScript 캐시는 기존 .gitignore로 계속 제외한다. 저장소 URL이나 인증 방식을 자동으로 바꾸지 않는다.
