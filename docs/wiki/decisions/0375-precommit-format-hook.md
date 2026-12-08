# ADR-0375: pre-commit 훅 버전 관리 + 포맷 검사

**상태**: Accepted (오너: 디스패치 *"pre-commit 훅"*, 2026-12-08)
**날짜**: 2026-12-08
**결정자**: 사용자 (디스패치)
**우선순위**: P2 (도구)

## 컨텍스트 (Context)

5회 병렬 머지 중 **포맷 안 된 파일이 커밋**돼 검증기 `1c_format`(prettier, CI parity)이 빨개진 적이
있다. 당시 로컬 훅(`.git/hooks/pre-commit`)은 **빌드 산출물만** 막았고, **버전 관리되지 않아**
체크아웃마다 사라진다. 즉 게이트를 로컬에서 미리 알려줄 장치가 없었다.

## 결정 (Decision)

**버전 관리되는 pre-commit 훅을 저장소에 두고, 설치는 옵트인으로 한다. 훅 로직은 임시 저장소에서
단위 테스트한다. 설치를 자동으로 하지 않는다(사용자 로컬 설정은 사용자 결정).**

1. **`scripts/githooks/pre-commit`** (버전 관리, +x):
   - ⑴ **빌드 산출물 차단** — 기존 `.git/hooks/pre-commit` 의 로직을 **그대로 보존**
     (`dist`/`build`/`site`, `*.map`/`*.pyc`/`__pycache__`).
   - ⑵ **`prettier --check`** — staged 된 `web/src/**/*.{ts,tsx}` 만 검사한다.
     CI `1c_format` 과 **같은 범위**(`src/**/*.{ts,tsx}`)를 쓰며, 프로젝트의 prettier
     (`web/node_modules/.bin/prettier`)와 `web/.prettierrc.json` 을 그대로 사용한다.
   - ⑶ **`tsc --noEmit`** — `WETRUN_HOOK_TSC=1` 일 때만(느리므로 기본 꺼짐).
2. **`scripts/githooks/install.sh`** — `git config core.hooksPath scripts/githooks` 를 설정한다
   (`--unset` 으로 되돌림). **자동 실행하지 않는다.**
3. **AGENTS.md** — 설치 방법과 한 번 우회(`git commit --no-verify`) 정책을 1개 절로 적는다.
4. **테스트** — `web/tests/precommit_hook.test.ts`: 임시 git 저장소(`mkdtemp`)를 만들어 추적된 훅을
   복사하고 `core.hooksPath` 를 그 저장소에만 건다. 실제 저장소의 git config 는 건드리지 않는다.

## 결과 (Consequences)

**장점**
- 포맷 위반이 **커밋 전에** 잡힌다 — `1c_format` 이 다시 빨개질 확률이 줄어든다.
- 훅이 **버전 관리**되므로 체크아웃/워크트리마다 같은 규칙이 돈다(기존 훅은 사라졌다).
- **옵트인**이라 사용자의 로컬 환경을 저장소가 임의로 바꾸지 않는다.
- 훅 로직이 **테스트**된다: 미포맷 staged → 실패, 포맷 → 통과, `dist/` staged → 실패,
  `--no-verify` → 통과.

**비용 / 리스크**
- 훅은 **prettier 가 설치돼 있어야**(`web/node_modules`) 포맷 검사를 한다. 없으면 경고하고
  건너뛴다 — 갓 클론한 곳에서 `npm ci` 전에는 포맷 검사가 없다. **CI 게이트가 여전히 최종 방어선**이다.
- **옵트인**이므로 설치하지 않은 체크아웃은 여전히 미포맷 파일을 커밋할 수 있다(그게 CI 게이트의 존재 이유).
- 훅은 **staged 파일만** 본다 — 커밋에 포함된 것만 검사하므로 빠르다(전체 스위트는 CI/러틴 몫).

## 구현 상태 (2026-12-08)

**Status**: ✅ Implemented

**Evidence**:
- `scripts/githooks/pre-commit` (신규, +x) — 빌드 산출물 + staged prettier + 옵션 tsc
- `scripts/githooks/install.sh` (신규, +x) — `core.hooksPath` 설정/해제
- `AGENTS.md` — "Git 훅 (버전 관리 · 옵트인)" 절
- `web/tests/precommit_hook.test.ts` (신규, 4) — 임시 저장소에서 훅 동작 검증

**설치(사용자)**:
```bash
scripts/githooks/install.sh     # core.hooksPath → scripts/githooks
git commit --no-verify          # 한 번 우회
```

## 확인하지 못한 것 (정직하게)

- **설치를 실제로 켜서 검증하지 않았다** — 사용자 로컬 설정(`core.hooksPath`)을 바꾸지 않는 것이
  제약이었다. 훅 *로직*은 임시 저장소의 `core.hooksPath` 로 검증했다.
- `prettier` 미설치 시 **조용히 건너뛴다**(경고만) — 그 경우의 보장은 CI 게이트뿐이다.
- 훅은 **웹 `src/` 밖**(스크립트·문서·JSON)의 포맷을 검사하지 않는다 — CI `1c_format` 과 같은 범위다.

## 관련 결정

- ADR-0333/0335 (검증 프레임워크 · `1c_format` 게이트 — 이 훅이 그 게이트를 로컬에서 미리 본다)
- ADR-0110 (모듈 크기 정책 — 무관하나 도구 규약 계열)

## 변경 이력

- 2026-12-08: Accepted (디스패치 "pre-commit 훅"). 버전 관리 훅 + 옵트인 설치 + 테스트.
