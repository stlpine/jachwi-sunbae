# 자취선배

처음 자취하는 대학생과 사회초년생을 위한 AI 방 계약 비서. 내 계약서가 체크리스트가 돼요.

| 경로 | 내용 |
|---|---|
| `SPEC.md` | 제품 스펙 |
| `apps/web/` | frontend (PWA, Netlify에 배포) |
| `apps/api/` | backend (Fastify). 분석 파이프라인, 규칙 검증, LLM 호출, 개인정보 위치 판단 |
| `apps/ocr/` | OCR과 개인정보 가리기 (Python, RapidOCR 한국어 모델). Docker로만 실행 |
| `packages/shared/` | frontend와 backend가 함께 쓰는 스키마, 톤 검사기, 표준계약서·법 조문 데이터 |
| `deploy/` | Docker Compose 설정 (로컬 전체 실행, 서버 배포) |
| `apps/fake-door/` | 페이크 도어 랜딩 페이지와 실험 결과 (완료) |

## 실행하기

실행 방법은 두 가지입니다.

| 방법 | 언제 | 필요한 것 |
|---|---|---|
| [A. Docker로 한 번에 실행](#a-docker로-한-번에-실행) | 써 보거나 평가할 때 | Docker만 |
| [B. 개발 모드](#b-개발-모드) | 코드를 고칠 때 | Node.js 24 (OCR까지 쓰려면 Docker도) |

두 방법 모두 기본값은 **예시 모드**입니다. API 키 없이 동작하고, 어떤 사진을 올려도 예시 계약서를 분석한 결과를 보여줍니다. 실제 계약서를 읽게 하려면 [실제 분석 켜기](#실제-분석-켜기)를 보세요.

### A. Docker로 한 번에 실행

[Docker Desktop](https://www.docker.com/products/docker-desktop/) (Compose 2.24 이상)만 있으면 됩니다. Node.js나 Python은 설치하지 않아도 됩니다.

```sh
docker compose -f deploy/compose.local.yaml up --build
```

처음 빌드할 때 OCR 모델을 내려받느라 몇 분 걸립니다.

| 주소 | 내용 |
|---|---|
| http://localhost:4173 | 앱 (Netlify와 같은 방식으로 빌드한 배포본) |
| http://localhost:3000/health | backend 상태 확인. `{"ok":true}`가 나오면 정상 |

끄려면 `Ctrl+C`, 컨테이너까지 지우려면 `docker compose -f deploy/compose.local.yaml down`.

### B. 개발 모드

코드를 고치면 바로 반영되는 모드입니다. macOS, Linux, Windows(WSL 권장)에서 동작합니다.

**1) Node.js 24 설치** (아래 중 편한 방법 하나). 배포에 쓰는 정확한 버전은 `.node-version`과 `mise.toml`에 적힌 24.22.3입니다.

```sh
nvm install 24.22.3         # nvm (nvm은 .node-version을 읽지 않아 버전을 직접 지정)
fnm use --install-if-missing # fnm: .node-version을 읽음
mise install                # mise: mise.toml을 읽음
# 또는 https://nodejs.org 에서 Node.js 24 LTS 설치
```

**2) pnpm 켜기.** Node.js 24에 들어 있는 corepack이 `package.json`의 `packageManager`에 적힌 pnpm 버전을 받아 씁니다.

```sh
corepack enable pnpm
node -v      # v24.x.x
pnpm -v      # 12.23.0
```

**3) 설치와 실행**

```sh
pnpm install --frozen-lockfile
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
pnpm dev
```

| 주소 | 내용 |
|---|---|
| http://localhost:5173 | 앱 (개발 서버) |
| http://localhost:3000/health | backend 상태 확인 |

`pnpm docker`는 A와 같은 명령입니다.

### 실제 분석 켜기

실제 계약서 사진을 읽으려면 LLM API 키와 OCR 서버가 함께 필요합니다. OCR 서버가 사진에서 주민등록번호, 연락처, 계좌번호, 서명란을 가린 뒤에만 사진이 LLM으로 나갑니다. OCR 서버 없이 실제 LLM을 설정하면 분석 기능이 꺼집니다.

1. `apps/api/.env`가 없으면 먼저 만듭니다 (A로 실행했다면 아직 없습니다): `cp apps/api/.env.example apps/api/.env`
2. `apps/api/.env`에서 `LLM_PROVIDER`를 `gemini`(배포본과 같은 설정), `openai`, `claude` 중 하나로 바꾸고 그 키(`GEMINI_API_KEY` 등)를 넣습니다. 모델과 추론 설정은 코드에 있어서 배포본과 같습니다.
3. 실행 방법에 따라:
   - **A (Docker):** 그대로 `docker compose -f deploy/compose.local.yaml up --build`. OCR 서버는 함께 뜹니다.
   - **B (개발 모드):** 다른 터미널에서 `pnpm ocr`로 OCR 서버를 띄우고 (Docker 필요), `apps/api/.env`의 `OCR_URL=http://127.0.0.1:8000` 줄의 주석을 풀고 `pnpm dev`를 다시 실행합니다.

서버가 시작할 때 키와 잔액을 작은 요청 하나로 확인합니다. 로그의 `analysis setup` 줄에 지금 쓰는 LLM과 OCR이 나옵니다.

배포본과 비교할 때 알아 둘 것:

- 어떤 항목이 생길지는 규칙이 정하지만, 조항 분류와 이유 문장은 LLM이 쓰므로 같은 계약서라도 문장 표현이 실행마다 조금 다를 수 있습니다.
- 배포본은 예시 계약서 결과를 캐시해 두어 바로 나오고, 로컬에서는 처음 한 번 실제로 분석합니다 (약 25초).
- 사용량 제한도 배포본과 같아서 같은 기기는 하루 5번까지 분석합니다. 더 필요하면 `apps/api/.env`의 `LIMIT_ANALYSES_PER_DEVICE`를 올립니다.

### 테스트와 검사

```sh
pnpm test         # 단위 테스트 (Vitest)
pnpm typecheck    # 타입 검사
pnpm check        # 린트와 포맷 검사 (Biome)
pnpm test:ocr     # OCR 서버 테스트 (Docker 안에서 실행)
```

GitHub Actions(`.github/workflows/ci.yml`)가 push와 pull request마다 위 검사와 웹 빌드, OCR 테스트를 돌립니다.

## 배포

| 대상 | 방법 |
|---|---|
| frontend | Netlify. `pnpm build:netlify`(배포한 backend 주소와 홍보 측정용 스프레드시트 주소를 넣어 빌드)로 만든 `apps/web/dist` 폴더를 Netlify 사이트의 Deploys 화면에 끌어다 놓습니다. 저장소를 연결해 배포한다면 base directory를 `apps/web`으로 두면 `apps/web/netlify.toml`대로 빌드하고, 환경 변수 `VITE_API_URL`을 넣습니다 (`VITE_TRACKING_URL`이 없으면 홍보 측정은 보내지 않습니다) |
| backend | Google Cloud 서울 리전 VM(Compute Engine)에서 `deploy/compose.yaml` (api + OCR + Caddy). VM과 네트워크, 방화벽, 고정 IP, 스냅샷, 상태 확인, 예산 한도는 `deploy/terraform`이 만듭니다. 이미지는 GitHub Actions가 `main`에 push할 때마다 테스트를 통과하면 amd64와 arm64로 빌드해 GHCR에 올리므로 서버에서는 빌드하지 않습니다. `apps/api/.env`를 채우고 `deploy/.env.example`을 `deploy/.env`로 복사해 `API_DOMAIN`을 고친 뒤 `docker compose -f deploy/compose.yaml pull && docker compose -f deploy/compose.yaml up -d`. Caddy가 HTTPS 인증서를 자동으로 받습니다. 그 뒤 업데이트는 서버에서 `deploy/update.sh` 한 번이면 됩니다 (코드와 이미지를 받고 다시 띄운 뒤 상태를 확인). `sudo deploy/install-timer.sh`를 한 번 실행해 두면 서버가 5분마다 이 스크립트를 돌려, CI가 이미지를 올린 뒤 몇 분 안에 저절로 업데이트됩니다. 업로드된 사진을 처리하는 OCR 컨테이너는 `deploy/.env`의 `OCR_RUNTIME=runsc`로 gVisor 샌드박스에서 돌아갑니다. `deploy/terraform`으로 만든 VM은 처음 부팅할 때 Docker와 gVisor를 설치하고, 다른 서버라면 gVisor를 먼저 설치하거나 그 줄을 주석 처리합니다 |

예시 계약서는 실제 계약서에서 개인정보를 가린 사진(`apps/web/public/sample/contract.jpg`)입니다. 바꾸려면 개인정보를 모두 가린 사진을 넣고 `apps/web/src/screens/upload.tsx`의 `SAMPLE_PAGES`를 고칩니다.

## 배포 주소

| 대상 | 주소 |
|---|---|
| frontend | https://jachwi-sunbae.netlify.app |
| backend | https://jachwi-sunbae.duckdns.org (상태 확인: `/health`) |
