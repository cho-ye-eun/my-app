# GitHub 연동

## 현재 상태

프로젝트 폴더에 Git 저장소를 만들고 기본 브랜치를 `main`으로 설정했다. 최초 커밋은 아직 없다. Git Credential Manager가 설치되어 있어 GitHub CLI(`gh`) 없이 Git 명령으로 인증하고 동기화할 수 있다.

`node_modules`, `.next`, `.npm-cache`, `.env*`, TypeScript 빌드 캐시는 `.gitignore`로 제외한다. 기획서 등 `docs` 문서는 저장소에 포함되므로 개인 프로젝트는 비공개 저장소 사용을 권장한다.

자동 실행 환경에서는 GitHub HTTPS 연결과 Windows 자격 증명 저장소 접근이 제한되어 인증을 완료하지 못했다. `.git/index.lock` 생성도 거부되어 파일 스테이징과 최초 커밋을 완료하지 못했다. 아래 절차는 사용자 PC의 일반 PowerShell에서 진행한다. 비밀번호나 토큰을 채팅 또는 원격 주소에 넣지 않는다.

## 인증과 최초 업로드

프로젝트 폴더에서 실행한다.

```powershell
git credential-manager github login --device
```

안내된 GitHub 인증 페이지에서 코드를 입력해 로그인한다. 별도 GitHub CLI를 설치할 필요는 없다.

최초 파일 목록과 변경 내용을 확인한 후 첫 커밋을 만든다.

```powershell
git status --short
git add --all
git diff --cached --stat
git commit -m "chore: initialize project repository"
```

GitHub에서 연결할 저장소를 준비한다. 새 저장소라면 로컬 이력과 충돌하지 않도록 README, 라이선스, .gitignore를 자동 생성하지 않은 빈 저장소로 만든다. 저장소의 실제 HTTPS 주소를 아래 명령에 넣는다.

```powershell
git remote add origin https://github.com/OWNER/REPOSITORY.git
git remote -v
git ls-remote origin
```

기존 원격 저장소에 커밋이 있다면 즉시 push하지 않는다. 먼저 `git fetch origin`과 `git log --oneline --graph --all`로 이력을 확인하고 병합 방식을 결정한다. 강제 push로 원격 이력을 덮어쓰지 않는다.

빈 저장소인 것을 확인한 경우:

```powershell
git push -u origin main
git status -sb
```

이미 `origin`이 있다면 `git remote -v`로 확인하고, 주소를 바꿔야 할 때만 `git remote set-url origin 실제주소`를 사용한다.

## 이후 동기화

작업 전에 원격 변경을 가져온다. 커밋하지 않은 변경이 있다면 먼저 커밋하거나 보관한다.

```powershell
git pull --ff-only
```

작업 후 변경 내용을 검토하고 필요한 파일을 지정해 커밋한다.

```powershell
git status --short
git diff
git add 변경한파일경로
git diff --cached
git commit -m "변경 내용 요약"
git push
```

`pull --ff-only`가 실패하면 로컬과 원격 이력이 갈라진 상태일 수 있다. 이력을 확인해 병합하며, `reset --hard`나 강제 push를 기본 해결책으로 사용하지 않는다.
