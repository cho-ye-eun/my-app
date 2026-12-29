# 짜줘 로컬 실행

Next.js App Router, React, TypeScript, Tailwind CSS로 구성된 개인 일정 관리 앱입니다.

## 기획 문서

최신 기획 기준은 사용자가 지정한 `PRD.md`입니다. 현재 작업 폴더에서는 해당 파일을 찾지 못해 최신 기준에 따른 비교와 기획서·화면설계 수정은 대기 중입니다. [문서 정합성](docs/문서정합성.md)에 있는 이전 Word 문서와 코드의 비교는 예비 검토이며, 최신 PRD 준수 여부를 뜻하지 않습니다. 현재 구현은 준비된 답변을 사용하는 시연 단계입니다.

## Windows에서 실행

1. Node.js가 설치된 상태에서 `start-local.cmd`를 더블클릭합니다.
2. 처음 실행할 때 프로젝트에 지정된 pnpm 12.3.4로 의존성을 설치합니다. 인터넷 연결과 npm 레지스트리 접근이 필요합니다.
3. 터미널에 서버 준비 완료가 표시되면 <http://127.0.0.1:3000>에 접속합니다.
4. 종료하려면 실행 창에서 `Ctrl+C`를 누릅니다.

서버는 로컬 컴퓨터에서만 접속할 수 있도록 설정되어 있습니다. 3000번 포트가 이미 사용 중이면 기존 서버를 종료하거나 아래 명령의 포트를 변경하세요.

PowerShell에서 직접 실행하려면:

```powershell
npx.cmd --yes pnpm@12.3.4 install --frozen-lockfile
npm.cmd run dev -- --hostname 127.0.0.1 --port 3000
```

`.cmd` 명령을 사용하므로 PowerShell 실행 정책을 변경할 필요가 없습니다.

## 구성

- `app/`: 진입 페이지, 레이아웃, 전역 스타일
- `components/zz/`: 캘린더, 플래너, 일정 편집, AI 대화 화면
- `components/ui/`: 공통 UI 컴포넌트
- `lib/zz/`: 데이터 타입, 초기 데이터, 상태 저장, 데모 AI 응답
- `public/`: 아이콘과 이미지

일정 데이터는 브라우저의 localStorage(`zzajwo:data:v1`)에 저장됩니다. 다른 브라우저와 자동 동기화되지 않으며, 사이트 데이터를 삭제하면 저장된 일정도 삭제됩니다.

AI 대화는 `lib/zz/demo-ai.ts`의 미리 준비된 데모 응답을 사용합니다. 현재 별도 AI API 키나 데이터베이스 설정은 필요하지 않습니다. Google 폰트는 Next.js가 실행/빌드 중 다운로드할 수 있으므로 해당 네트워크 접근이 필요할 수 있습니다.

## 확인 명령

의존성 설치 후 실행합니다.

```powershell
npx.cmd --no-install tsc --noEmit
npm.cmd run build
```

현재 `next.config.mjs`에는 `typescript.ignoreBuildErrors: true`가 설정되어 있으므로 빌드 성공만으로 타입 검증을 대체할 수 없습니다.

## 이번 환경에서의 확인 결과

- 파일 구성과 실행 스크립트 확인 완료
- Node.js v26.15.1, npm 11.21.3 확인
- pnpm은 전역 설치되어 있지 않아 npx로 지정 버전을 실행하도록 준비
- npm 레지스트리 접근이 실행 환경에서 `EACCES`로 차단되어 의존성 설치 실패
- 서버 기동, 브라우저 화면, 타입 검사 및 프로덕션 빌드는 미검증
