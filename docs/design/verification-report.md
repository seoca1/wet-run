# Wet-Run 검증 보고

**시간**: 2026-12-15T23:04:11Z  
**버전**: 3.5.0 (ADR-0335/0336/0361/0379)  
**게이트**: 14/14 pass  

## 1_balance
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "> wetrun-web@0.1.0 balance:check",
    "> tsx scripts/balance_baseline.ts --check",
    "  opening: g1=100.0% g2=100.0% g3=100.0% g4=71.2% g5=43.7% g6=1.3%",
    "  veteran: g1=100.0% g2=100.0% g3=100.0% g4=66.1% g5=43.7% g6=1.3%",
    "  heretic: g1=100.0% g2=100.0% g3=100.0% g4=64.6% g5=43.7% g6=0.0%",
    "OK: balance matches golden (3 decks)."
  ]
}

## 1b_gear
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "  enc T4 arasaka+body                  100 100 100 100 89 77",
    "  enc T6 master+zion                   100 100 100 100 100 100",
    "  mis bare (recorded baseline)         100 100 83 74 10 26",
    "  mis T1 street+eyes+gloves            100 100 84 76 10 29",
    "  mis T2 corp+subdermal+ninja+boots    100 100 98 95 19 40",
    "  mis T4 arasaka+body                  100 100 100 100 36 57",
    "  mis T6 master+zion                   100 100 100 100 73 68",
    "OK: gear curve matches golden."
  ]
}

## 1c_format
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "> wetrun-web@0.1.0 format:check",
    "> prettier --check \"src/**/*.{ts,tsx}\"",
    "Checking formatting...",
    "All matched files use Prettier code style!"
  ]
}

## 1d_typecheck
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "> wetrun-web@0.1.0 typecheck",
    "> tsc --noEmit"
  ]
}

## 1e_lint
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "> wetrun-web@0.1.0 lint",
    "> eslint src scripts --ext ts",
    "/Users/emilio/projects/opencodework/Game/wet_run/web/src/input/keyboard.ts",
    "  14:13  warning  Unexpected any. Specify a different type  @typescript-eslint/no-explicit-any",
    "✖ 1 problem (0 errors, 1 warning)"
  ]
}

## 1f_campaign
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "worst grade delta: +0.0pp",
    "NOTE (see ADR-0318 (e)/(f), ADR-0319, ADR-0339/0341): g4 contracts complete 100.0%",
    " and g5 33.9%, while g3 completes 100.0%.",
    " This row wears gear, so it is the runner ADR-0341 tuned against; the bare row is",
    " the historical baseline and reads worse at the top by design.",
    "GATE PASS: overall 75.7% (target 75.7%), worst grade delta 0.0pp, tolerance 8pp.",
    "(node:50087) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.",
    "(Use `node --trace-warnings ...` to show where the warning was created)"
  ]
}

## 2_tests
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "    at HTMLAudioElement.load (/Users/emilio/projects/opencodework/Game/wet_run/web/node_modules/jsdom/lib/jsdom/living/generated/HTMLMediaElement.js:111:34)",
    "    at Sound.create (/Users/emilio/projects/opencodework/Game/wet_run/web/node_modules/howler/dist/howler.js:2278:20)",
    "    at Sound.init (/Users/emilio/projects/opencodework/Game/wet_run/web/node_modules/howler/dist/howler.js:2235:12)",
    "    at Sound.init (/Users/emilio/projects/opencodework/Game/wet_run/web/node_modules/howler/dist/howler.js:3154:14)",
    "    at new Sound (/Users/emilio/projects/opencodework/Game/wet_run/web/node_modules/howler/dist/howler.js:2207:10)",
    "    at Howl._inactiveSound (/Users/emilio/projects/opencodework/Game/wet_run/web/node_modules/howler/dist/howler.js:2068:14)",
    "    at Howl.play (/Users/emilio/projects/opencodework/Game/wet_run/web/node_modules/howler/dist/howler.js:776:51)",
    "    at AudioManager.playSfx (/Users/emilio/projects/opencodework/Game/wet_run/web/src/audio/manager.ts:654:12) undefined"
  ]
}

## 3_audit
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "  build_log: 4",
    "  TOTAL: 25",
    "--- ORPHAN PAGES (not linked from index.md) ---",
    "  ✓ None",
    "  TOTAL: 0",
    "======================================================================",
    "STATUS: ✅ CLEAN",
    "======================================================================"
  ]
}

## 4_doc_claims
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "  line 19: testcases/",
    "  line 64: testcases/",
    "  line 286: testcases/",
    "  line 137: world/",
    "ADR NAMESPACE WARNINGS (1) — need an owner decision, not a fix:",
    "  4 evidence sidecar(s) live in the ADR namespace (e.g. 0266-evidence.md would read as a second ADR 0266)",
    "ADR namespace: 296 ADR files, IDs 1-379, 87 unused numbers (gaps are allowed; they are not reuse of an ID)",
    "OK: 3 guide(s), 117 paths resolve; every checked count matches. (test count not checked: pass --tests)"
  ]
}

## 5_no_novel_prose
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "OK: 2349 user-facing strings, no 8-word run matches the quoted prose in Fiction/wiki."
  ]
}

## 6_briefings
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "OK: 34 sprawl briefings match the ledger (8 with disagreeing candidates)"
  ]
}

## 7_links
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "=== BROKEN WIKILINKS (project-scoped + cross-project Fiction wiki per AGENTS.md §4.1) ===",
    "Cross-project Fiction wiki: resolved",
    "Total broken: 0",
    "(none)"
  ]
}

## 8_language
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "Scanned /Users/emilio/projects/opencodework/Game/wet_run [md+source] for CJK contamination",
    "Files with violations: 0",
    "Total violations: 0"
  ]
}

## 2b_e2e
{
  "status": "pass",
  "exit": 0,
  "tail": [
    "  ✓  147 [mobile-portrait-chromium] › e2e/tutorial.spec.ts:23:3 › tutorial first-boot progression › the first step advances on ENTER (the canvas changes) (1.2s)",
    "  ✓  148 [mobile-portrait-chromium] › e2e/tutorial.spec.ts:33:3 › tutorial first-boot progression › the tutorial runs to the end and closes on ENTER (2.1s)",
    "  ✓  149 [mobile-portrait-chromium] › e2e/tutorial.spec.ts:42:3 › tutorial first-boot progression › the pad's A advances the tutorial on touch (2.3s)",
    "  ✓  150 [mobile-portrait-chromium] › e2e/vault_dive.spec.ts:21:3 › Data Vault dive (ADR-0359) › standing on a vault and pressing ENTER dives, and exiting returns to the run (1.7s)",
    "  ✓  151 [mobile-portrait-chromium] › e2e/veteran_speed.spec.ts:92:3 › Veteran speed › resume costs one key: the cursor is already on CONTINUE (7.9s)",
    "  ✓  152 [mobile-portrait-chromium] › e2e/veteran_speed.spec.ts:123:3 › Veteran speed › the next contract is three keys from the menu (1.2s)",
    "  12 skipped",
    "  140 passed (7.1m)"
  ]
}

## 9_jev_advisory
{
  "status": "advisory",
  "answer": null,
  "p": 0.12,
  "calibration": "primary",
  "source": "jev-call.sh (real, calibrated)",
  "note": "ADVISORY ONLY — never gates this routine."
}

> 규약 준수: raw/ 미수정 · Jev 는 advisory(미보정, 게이트 아님)
