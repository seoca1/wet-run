# 폰트 로컬 번들 + 로딩 후 재그리기 — 설계안 (dispatch-26 item 4, 2026-12-13)

> **상태: 설계만 (미구현).** 범위가 커서(바이너리 폰트 + 부팅 경로 + 캔버스 글리프) 먼저 보고한다.

## 문제 (외부 검증 지적)
- `web/index.html:13-15` 이 **Google Fonts CDN** 에서 JetBrains Mono 를 로드한다(`preconnect` + `css2` link).
  → 폐쇄망/오프라인/PWA 콜드스타트에서 **폰트 미로드** → 캔버스가 fallback(`monospace`) 글리프로 그려짐.
- `web/src/renderer/canvas.ts`: `fontFamily = '"JetBrains Mono", monospace'`, `ctx.font = ...`(생성자 + resize).
  **`document.fonts` 대기 없음** → 첫 프레임이 폰트 로드 전에 그려지고, 로드가 끝나도 **재그리기 안 함**.
- `public/fonts/` 없음(셀프호스트 아님).

## 설계안
### (권장) ① 셀프호스트 + ② 로딩 후 재그리기
1. **셀프호스트**: `public/fonts/JetBrainsMono-{Regular,Bold}.woff2` 추가 + `index.html` 에 `@font-face`
   (`font-display: swap`) 로컬 정의, Google `preconnect`/`link` **제거**. 서비스워커(`sw.js`) 프리캐시 목록에 폰트 포함.
   - **라이선스**: JetBrains Mono = **OFL-1.1** → 재배포 허용. `public/fonts/OFL.txt` 동봉.
   - **크기**: woff2 ≈ 100–150 KB/font ×2(bold) ≈ 200–300 KB.
2. **로딩 후 재그리기**: 부팅 시 `await document.fonts.load('16px "JetBrains Mono"')`(또는 `.ready`) 후 첫 render,
   추가로 `document.fonts.addEventListener("loadingdone", () => this.draw())` 로 늦게 로드된 경우 1회 재그리기.
   `renderer.setTextScale`/resize 로 `ctx.font` 재설정 경로는 그대로.
3. **캔버스 글리프 집합**: 캔버스는 ASCII + 박스드로잉(`┄ ┆ ╭ ╮ ╰ ╯ ─ │ ═ ◆ ✓ · …`)을 쓴다. JetBrains Mono 는 box-drawing 을
   **일부만** 포함할 수 있어, 폰트 로드 후 일부 기호가 **시스템 폴백**으로 그려질 수 있다 → **로드 전/후 스크린샷 대조로 확인**
   필요(보드/전투/인트로). 폴백이 어색하면 (a) 해당 기호를 폰트가 포함한 대체 글리프로 바꾸거나 (b) 폰트 서브셋 생성 시
   해당 유니코드 범위를 포함한다.

### 대안
- (b) **CDN 유지 + `document.fonts.ready` 대기만**: 구현은 작지만 오프라인/PWA 취약성은 남는다(네트워크 의존).
- (c) **렌더 지연만**(폰트 로드 전엔 캔버스 비움): 깜빡임/지연 UX, CDN 의존 잔존. 비권장.

## 변경 범위 / 위험
- 파일: `public/fonts/*.woff2`(+OFL), `index.html`, `main.ts`(부팅 await + redraw), (필요시) `sw.js` 프리캐시,
  `tests/`(폰트 로드 후 렌더 단언), 스크린샷 전/후. **바이너리 폰트 포함으로 diff 가 큼.**
- 위험: `sw.js` 캐시 버전 범프 필요(폰트 추가 시); 폰트 로드 실패 시 fallback 유지(동작 불변); 박스드로잉 폴백 시각 회귀 가능(검증 필수).

## 권고
- **(권장) ①+②** 를 첫 슬라이스로, **3(글리프)** 는 전/후 스크린샷으로 확인 후 필요 시 서브셋/글리프 대체.
- 골든·세이브·게임 규칙 무관(렌더 계층). Pillar 3 무관.

## 확인하지 못한 것
- JetBrains Mono 의 박스드로잉/기호 커버리지(→ 실제 서브셋·스크린샷으로 확인 필요).
- 오프라인 PWA 콜드스타트에서 폰트가 실제로 캐시되는지(sw 프리캐시 목록 수정 + 오프라인 테스트 필요).
