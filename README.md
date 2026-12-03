# 자취선배

처음 자취하는 대학생과 사회초년생을 위한 AI 방 계약 비서. 내 계약서가 체크리스트가 돼요.

| 경로 | 내용 |
|---|---|
| `SPEC.md` | 제품 스펙 |
| `apps/web/` | MVT frontend (PWA, Netlify에 배포) |
| `apps/api/` | MVT backend (Fastify, Oracle Cloud 인스턴스에 Docker로 배포) |
| `apps/ocr/` | OCR과 개인정보 가리기 (Python, RapidOCR 한국어 모델, Docker로 실행) |
| `packages/shared/` | frontend와 backend가 함께 쓰는 스키마 |
| `deploy/` | backend 배포 설정 (Docker Compose, Caddy) |
| `apps/fake-door/` | 페이크 도어 랜딩 페이지와 실험 결과 (완료) |

## 로컬에서 실행하기

소스 코드에서 직접 실행해 배포된 서비스와 같은지 확인하는 방법입니다. macOS, Linux, Windows(WSL 권장)에서 동작합니다.

Node.js를 설치하고 싶지 않다면 [Docker로 실행하기](#docker로-실행하기)로 바로 가면 됩니다.

### 1. 준비물

**Node.js 24**가 필요합니다. 배포에 쓰는 정확한 버전은 `.node-version`과 `mise.toml`에 적힌 **24.22.3**입니다. pnpm 버전은 `package.json`의 `packageManager`에 고정되어 있어 따로 고를 필요가 없습니다.

**1) Node.js 24 설치** (아래 중 편한 방법 하나)

```sh
nvm install 24.22.3         # nvm (nvm은 .node-version을 읽지 않아 버전을 직접 지정)
fnm use --install-if-missing # fnm: .node-version을 읽음
mise install                # mise: mise.toml을 읽음
# 또는 https://nodejs.org 에서 Node.js 24 LTS 설치
```

**2) pnpm 켜기**

Node.js 24에 들어 있는 corepack이 `packageManager`에 적힌 pnpm 버전을 자동으로 받아 씁니다.

```sh
corepack enable pnpm
node -v      # v24.x.x
pnpm -v      # 12.23.0
```

### 2. 의존성 설치와 환경 변수

```sh
pnpm install --frozen-lockfile
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

`--frozen-lockfile`은 `pnpm-lock.yaml`에 적힌 버전 그대로 설치하므로 배포와 같은 패키지가 깔립니다.

### 3. 개발 모드로 실행

```sh
pnpm dev
```

| 주소 | 내용 |
|---|---|
| http://localhost:5173 | frontend (PWA) |
| http://localhost:3000/health | backend 상태 확인. `{"ok":true}`가 나오면 정상 |

### OCR 서버 (선택)

`pnpm dev`만 실행하면 OCR 대신 예시 계약서를 읽은 것처럼 동작합니다 (`LLM_PROVIDER=fake`). 실제 사진을 읽으려면 OCR 서버를 Docker로 띄웁니다. Python을 설치할 필요는 없습니다.

```sh
pnpm ocr          # 이미지를 빌드하고 http://127.0.0.1:8000 에서 실행 (첫 빌드는 몇 분 걸림)
```

그다음 `apps/api/.env`에 `OCR_URL=http://127.0.0.1:8000`을 넣고 `pnpm dev`를 다시 실행합니다. OCR 서버가 있어야 실제 LLM(`LLM_PROVIDER=claude` 등)을 쓸 수 있습니다. 개인정보를 가리지 않은 사진이 외부 LLM으로 나가지 않게 하려는 장치입니다.

### 4. 배포와 같은 방식으로 실행

개발 모드는 코드 변경을 바로 반영하는 대신 배포본과 동작이 조금 다를 수 있습니다 (서비스 워커 등). 배포본과 비교할 때는 이 방법을 씁니다.

```sh
# 터미널 1: backend (배포와 같은 명령)
pnpm --filter @jachwi/api start

# 터미널 2: frontend를 배포와 같은 명령으로 빌드하고 띄우기
pnpm --filter @jachwi/web build
pnpm --filter @jachwi/web preview      # http://localhost:4173
```

frontend는 Netlify가 `apps/web`에서 `pnpm build`를 실행해 만든 `dist` 폴더를 그대로 올린 것이고, backend는 Docker 안에서 `node src/server.ts`로 실행됩니다. 위 명령은 이 두 과정과 같습니다.

### 5. 테스트와 검사

```sh
pnpm test         # 단위 테스트 (Vitest)
pnpm typecheck    # 타입 검사
pnpm check        # 린트와 포맷 검사 (Biome)
pnpm test:ocr     # OCR 서버 테스트 (Docker 안에서 실행)
```

## Docker로 실행하기

Docker만 있으면 Node.js나 pnpm 없이 실행할 수 있습니다. 이미지 안에서 배포와 같은 Node.js 24.22.3, 같은 lockfile로 설치하고, frontend를 배포와 같은 명령으로 빌드합니다.

**전체 실행 (frontend + backend)**

```sh
docker build -f deploy/local.Dockerfile -t jachwi-sunbae-local .
docker run --rm -p 4173:4173 -p 3000:3000 jachwi-sunbae-local
```

| 주소 | 내용 |
|---|---|
| http://localhost:4173 | frontend (빌드된 배포본) |
| http://localhost:3000/health | backend 상태 확인 |

**backend를 실제 서버와 똑같은 구성으로 실행 (Caddy 포함)**

```sh
cp apps/api/.env.example apps/api/.env   # 아직 안 했다면
API_DOMAIN=localhost docker compose -f deploy/compose.yaml up --build
# https://localhost/health (로컬 인증서라 브라우저 경고가 뜰 수 있음)
```

## 배포 주소

| 대상 | 주소 |
|---|---|
| frontend | 배포 후 추가 |
| backend | 배포 후 추가 |
