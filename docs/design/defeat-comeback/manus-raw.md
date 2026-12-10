# Manus raw (defeat->comeback design review, 2026-12-11)

## 1. Four designs

### A. Training contracts

**Concept:** After death, unlock optional practice contracts that convert a controlled activity into materials or crafting progress before the next real attempt.

**Player sees:**
```text
FLATLINE RECOVERED
Materials secured: [inventory]
TRAINING CONTRACT: breach a simulated grade-5 barrier
Reward: materials toward one craft
[ACCEPT] [RE-CHALLENGE NOW]
```

**Scope:** Add contract selection, contract objectives, rewards, and a post-death transition. Exact systems/files cannot conclude from the facts given.

**Pillar 3:** Death still ends the run. There is no revival, no return to the dead run, and no guaranteed success. The contract is a new activity after failure.

**Risk:** It may turn failure into a profitable routine. If contracts are faster or safer than normal runs, players may deliberately flatline or grind training instead of valuing survival.

---

### B. Recovery crawl

**Concept:** Reuse the post-flatline dungeon crawl as a short recovery activity that dramatizes salvaged materials and prepares the next challenge.

**Player sees:**
```text
THE BODY IS GONE.
THE CACHE IS NOT.

[RECOVERY CRAWL]
Secure: ▓▓▓ materials
Threat: low / unknown
Exit: return to crafting
```

The crawl can reveal the recovered hoard, unlock a recipe, or provide a direct route to the next barrier.

**Scope:** Reframe the existing post-flatline crawl, add recovery objectives, and connect its result to crafting or re-challenge UI.

**Pillar 3:** The dead run remains over. The player does not control the dead character again. Recovery is a separate activity, and it cannot erase the loss of run progress.

**Risk:** This can make death feel like a beneficial branch. If the crawl is more enjoyable or more rewarding than surviving, it violates the intended emotional meaning of the Flatline.

---

### C. Salvage debrief and visible readiness

**Concept:** Make the existing retained materials and crafting growth into a dramatic, explicit post-death sequence without adding a new activity.

**Player sees:**
```text
FLATLINE CONFIRMED
Run progress: LOST
Salvaged materials: KEPT

CRAFTING:
[AVAILABLE RECIPE] -> [EQUIP]
GRADE-5 RE-CHALLENGE: +25pp after accumulated progress
GRADE-6: no new craft from this run

[CRAFT] -> [RE-CHALLENGE]
```

The screen should show exactly what changed, what did not change, and why the next attempt is now worth trying.

**Scope:** Post-death presentation, crafting feedback, equipment comparison, and re-challenge flow. Exact file names cannot conclude.

**Pillar 3:** This changes presentation and decision clarity only. It does not add revival, preserve run progress, or increase the death reward.

**Risk:** If the next attempt is still not meaningfully stronger, the screen exposes the underlying pacing problem instead of solving it. The current facts show that one run can produce roughly 0–5pp and that grade 6 may produce no craft.

---

### D. Barrier forecast

**Concept:** Convert accumulated crafting progress into a visible, honest forecast of re-challenge readiness.

**Player sees:**
```text
NEXT ATTEMPT
Grade-5 barrier: improved from accumulated runs
Grade-6 barrier: no new craft from this run
Recommended: craft → equip → retry
Confidence: not guaranteed
```

The game can highlight the exact crafted gear and the barrier it affects, without promising success.

**Scope:** Barrier UI, crafting-to-barrier attribution, and re-challenge routing. The required data model cannot conclude.

**Pillar 3:** The forecast does not alter death or guarantee survival. It makes the existing growth legible.

**Risk:** A forecast may feel like a spreadsheet rather than recovery. It also cannot create dramatic growth where the measured single-run delta is near zero.

## 2. Ranking

1. **C — Salvage debrief and visible readiness:** highest payoff per change because it directly fixes the stated player-facing gap and uses existing systems.
2. **D — Barrier forecast:** small scope and useful for proving the next attempt is worth taking, but less emotionally dramatic.
3. **A — Training contracts:** potentially dramatic, but adds a new progression loop and risks making death optimal.
4. **B — Recovery crawl:** strongest visual potential, but highest Pillar 3 risk and largest scope.

**Best first step:** Build the smallest slice of **C**: one post-flatline screen that visibly confirms the lost run, lists retained materials, shows newly craftable gear, and routes directly to craft, equip, and re-challenge. Do not add rewards or new activities yet.

## 3. Strongest argument against the top pick

It may only improve communication, not the loop itself. If five accumulated runs are needed for a 25pp grade-5 improvement, while one run often adds 0–5pp and grade 6 may add nothing, a better debrief cannot make recovery feel substantial. The player may understand the system perfectly and still conclude that the next attempt is not worth the time.
