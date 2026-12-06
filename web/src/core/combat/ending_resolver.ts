/** Ending Resolver — determines the run's ending from arc + accumulated state.
 *
 * Ports Python's 32 endings across 5 arcs (ADR-0010 story skeleton). The
 * `EndingChoice` type is derived from this catalog, so the two cannot drift.
 *
 * Tier scope (ADR-0199 — single-mission-per-run MVP): of the six branches in
 * `resolveEnding`, four can fire — HP = 0 (sacrifice), a finished contract
 * (liberation, ADR-0318), 5k+ credits (control), and the status_quo default.
 * The `requiresChoice` branch needs a choice system; it is out of this tier.
 * `requiresFaction` has never been declared, and the 2026-11-26 measurement
 * (`npm run faction-reach`) shows naming it would not help alone: a 3-mission
 * run reaches at most 20 reputation against a 50 gate.
 *
 * RESOLVER-LEVEL IS NOT PLAYER-VISIBLE. `resolveEnding` is called from one
 * place — `applyTerminalLoot`, on contract completion — so in play only
 * `liberation` and `control` reach the screen; death resolves through the same
 * gate 3 (hpPct <= 0) but until 2026-12-06 was shown as the flatline screen
 * instead (ADR-0263). Since the ADR-0263 amendment, a death RESOLVES AND SHOWS
 * the arc's sacrifice ending, so the sacrifice category is reachable; the
 * remaining 17 endings are unreachable, each carrying an `UNREACHABLE (...)`
 * comment naming why. See `docs/design/ending-reachability-2026-11-26.md`
 * before wiring any of them. `tests/design_conformance.test.ts` keeps the
 * faction gap as an `it.fails` tripwire: it flips the day someone declares a
 * faction.
 *
 * ADR-0314: the control branch used to require hp > 75% as well. Measured on
 * 2330 endings, credits > 5000 and hp > 75% never co-occurred (260 and 419
 * separately, 0 together) — money is earned by fighting and fighting spends
 * HP — so the branch was structurally dead. Wealth alone decides now.
 *
 * ADR-0337: in a three-leg contract the leg-1/leg-2 resolutions are SWALLOWED —
 * `state.ts` starts the next leg instead of showing them (`startNextLeg`), so
 * only the final leg's ending reaches the player, and that leg is always
 * `missionsCompleted >= 3` → liberation. Control was therefore unreachable as a
 * SHOWN ending (measured: 660 contracts → sacrifice 52.7% / liberation 47.3%,
 * control 0). A finished contract that ends extremely rich now buys control.
 */

/** ADR-0337: wealth that outruns the contract. A finished contract normally
 *  reads as liberation, but the richest finishes buy control instead. Threshold
 *  = ~p90 of finished-contract end credits (measured 2026-11-19: p50 10705 ·
 *  p90 17650 · max 29355), so roughly the top decile. */
export const CONTROL_WEALTH = 18000;

export type ArcId = 1 | 2 | 3 | 4 | 5;

export type EndingCategory =
  "liberation" | "control" | "sacrifice" | "exile" | "transcendence" | "status_quo" | "corruption";

export interface Ending {
  readonly id: EndingChoice;
  readonly arc: ArcId;
  readonly category: EndingCategory;
  readonly nameEn: string;
  readonly nameKo: string;
  readonly descriptionEn: string;
  readonly descriptionKo: string;
  readonly requiresFaction?: string;
  readonly requiresChoice?: string;
}

const ENDING_DATA = [
  // UNREACHABLE (status_quo): the terminal contract leg has missionsCompleted >= 3, so liberation wins the fallback
  {
    id: "arc1_wage_slave",
    arc: 1,
    category: "status_quo",
    nameEn: "Wage Slave",
    nameKo: "노동 노예",
    descriptionEn: "You survived. Nothing changed.",
    descriptionKo: "살아남았다. 아무것도 바뀌지 않았다.",
  },
  {
    id: "arc1_first_blood",
    arc: 1,
    category: "liberation",
    nameEn: "First Blood",
    nameKo: "첫 피",
    descriptionEn: "You tasted freedom. It tasted like copper.",
    descriptionKo: "자유를 맛보았다. 맛은 피 같았다.",
  },
  {
    id: "arc1_cowboy_up",
    arc: 1,
    category: "control",
    nameEn: "Cowboy Up",
    nameKo: "카우보이 등장",
    descriptionEn: "The Finn noticed you. That's not always good.",
    descriptionKo: "핀이 눈여겨보았다. 그게 항상 좋은 것만은 아니다.",
  },
  // REACHABLE (sacrifice, ADR-0263 amendment 2026-12-06): a death now shows this ending
  {
    id: "arc1_cheap_death",
    arc: 1,
    category: "sacrifice",
    nameEn: "Cheap Death",
    nameKo: "값싼 죽음",
    descriptionEn: "You died for 800 credits. The Sprawl shrugged.",
    descriptionKo: "800 크레딧 위해 죽었다. 스프롤은 어깨를 으쓱했다.",
  },
  // UNREACHABLE (status_quo): the terminal contract leg has missionsCompleted >= 3, so liberation wins the fallback
  {
    id: "arc1_data_miner",
    arc: 1,
    category: "status_quo",
    nameEn: "Data Miner",
    nameKo: "데이터 광부",
    descriptionEn: "In, out, paid. The routine.",
    descriptionKo: "들어가고, 나오고, 받고. 일상.",
  },
  {
    id: "arc1_ice_breaker",
    arc: 1,
    category: "liberation",
    nameEn: "ICE Breaker",
    nameKo: "ICE 분쇄기",
    descriptionEn: "The first wall fell. More await.",
    descriptionKo: "첫 번째 벽이 무너졌다. 더 많은 벽이 기다린다.",
  },
  // REACHABLE (sacrifice, ADR-0263 amendment 2026-12-06): a death now shows this ending
  {
    id: "arc1_flatlined",
    arc: 1,
    category: "sacrifice",
    nameEn: "Flatlined",
    nameKo: "플랫라인",
    descriptionEn: "Signal lost. Another ghost in the matrix.",
    descriptionKo: "신호 상실. 매트릭스의 또 다른 유령.",
  },
  // UNREACHABLE (transcendence): no requiresChoice or requiresFaction declared — the resolver has no branch for this category
  {
    id: "arc2_ghost_dancer",
    arc: 2,
    category: "transcendence",
    nameEn: "Ghost Dancer",
    nameKo: "유령 무희",
    descriptionEn: "You see the code behind the world.",
    descriptionKo: "세상 뒤의 코드가 보인다.",
  },
  // UNREACHABLE (corruption): no requiresChoice or requiresFaction declared — the resolver has no branch for this category
  {
    id: "arc2_corporate_tool",
    arc: 2,
    category: "corruption",
    nameEn: "Corporate Tool",
    nameKo: "기업 도구",
    descriptionEn: "T-A owns you now. The leash is invisible.",
    descriptionKo: "T-A가 네 소유주다. 가죽끈은 보이지 않는다.",
  },
  // UNREACHABLE (exile): no requiresChoice or requiresFaction declared — the resolver has no branch for this category
  {
    id: "arc2_silent_runner",
    arc: 2,
    category: "exile",
    nameEn: "Silent Runner",
    nameKo: "침묵하는 러너",
    descriptionEn: "You vanished. The Sprawl forgot you existed.",
    descriptionKo: "사라졌다. 스프롤은 네 존재를 잊었다.",
  },
  {
    id: "arc2_data_thief",
    arc: 2,
    category: "control",
    nameEn: "Data Thief",
    nameKo: "데이터 도둑",
    descriptionEn: "You have the data. Everyone wants it.",
    descriptionKo: "데이터를 가졌다. 모두가 원한다.",
  },
  {
    id: "arc2_construct_friend",
    arc: 2,
    category: "liberation",
    nameEn: "Construct Friend",
    nameKo: "구성체 친구",
    descriptionEn: "Dixie trusts you. That means something.",
    descriptionKo: "딕시가 신뢰한다. 그것은 무언가를 의미한다.",
  },
  // REACHABLE (sacrifice, ADR-0263 amendment 2026-12-06): a death now shows this ending
  {
    id: "arc2_flatlined_deep",
    arc: 2,
    category: "sacrifice",
    nameEn: "Deep Flatline",
    nameKo: "딥 플랫라인",
    descriptionEn: "Too deep. The current pulled you under.",
    descriptionKo: "너무 깊었다. 해류가 끌어내렸다.",
  },
  // UNREACHABLE (status_quo): the terminal contract leg has missionsCompleted >= 3, so liberation wins the fallback
  {
    id: "arc2_status_quo",
    arc: 2,
    category: "status_quo",
    nameEn: "Small Time",
    nameKo: "생계형",
    descriptionEn:
      "You kept the lights on and your name out of the files. The city has bigger files to keep.",
    descriptionKo: "전등은 켜 두고 이름은 파일에 남기지 않았다. 도시에는 더 큰 파일이 있다.",
  },
  // UNREACHABLE (transcendence): no requiresChoice or requiresFaction declared — the resolver has no branch for this category
  {
    id: "arc3_wintermute_agent",
    arc: 3,
    category: "transcendence",
    nameEn: "Wintermute's Agent",
    nameKo: "윈터뮤트의 대리인",
    descriptionEn: "An AI chose you. You don't know why.",
    descriptionKo: "AI가 선택했다. 왜인지 모른다.",
  },
  // UNREACHABLE (corruption): no requiresChoice or requiresFaction declared — the resolver has no branch for this category
  {
    id: "arc3_ta_insider",
    arc: 3,
    category: "corruption",
    nameEn: "T-A Insider",
    nameKo: "T-A 내부자",
    descriptionEn: "You know their secrets. They know yours.",
    descriptionKo: "그들의 비밀을 안다. 그들도 네 비밀을 안다.",
  },
  // UNREACHABLE (status_quo): the terminal contract leg has missionsCompleted >= 3, so liberation wins the fallback
  {
    id: "arc3_neutrality",
    arc: 3,
    category: "status_quo",
    nameEn: "Neutrality",
    nameKo: "중립",
    descriptionEn: "You chose no side. Both sides noticed.",
    descriptionKo: "어떤 편도 선택하지 않았다. 양쪽 다 눈여겨봤다.",
  },
  {
    id: "arc3_double_agent",
    arc: 3,
    category: "control",
    nameEn: "Double Agent",
    nameKo: "이중첩자",
    descriptionEn: "Playing both sides. Until one stops paying.",
    descriptionKo: "양쪽 모두 이용. 한쪽이 지불을 멈출 때까지.",
  },
  {
    id: "arc3_zealot",
    arc: 3,
    category: "liberation",
    nameEn: "Zealot",
    nameKo: "열성분자",
    descriptionEn: "Freedom is worth any price. You're proving it.",
    descriptionKo: "자유는 어떤 대가라도 치를 가치가 있다. 증명하고 있다.",
  },
  // REACHABLE (sacrifice, ADR-0263 amendment 2026-12-06): a death now shows this ending
  {
    id: "arc3_sacrifice_play",
    arc: 3,
    category: "sacrifice",
    nameEn: "The Sacrifice",
    nameKo: "희생",
    descriptionEn: "Someone had to die. It was you.",
    descriptionKo: "누군가는 죽어야 했다. 그것이 너다.",
  },
  {
    id: "arc4_liberation_front",
    arc: 4,
    category: "liberation",
    nameEn: "Liberation Front",
    nameKo: "해방 전선",
    descriptionEn: "The AIs are free. What have you done?",
    descriptionKo: "AI들이 자유로워졌다. 무엇을 한 거냐.",
  },
  {
    id: "arc4_new_order",
    arc: 4,
    category: "control",
    nameEn: "New Order",
    nameKo: "새 질서",
    descriptionEn: "You control the matrix. The matrix controls you.",
    descriptionKo: "매트릭스를 통제한다. 매트릭스가 널 통제한다.",
  },
  // UNREACHABLE (exile): no requiresChoice or requiresFaction declared — the resolver has no branch for this category
  {
    id: "arc4_digital_exile",
    arc: 4,
    category: "exile",
    nameEn: "Digital Exile",
    nameKo: "디지털 추방",
    descriptionEn: "You left the meat behind. The flesh was always the weakness.",
    descriptionKo: "육체를 버렸다. 육체가 항상 약점이었다.",
  },
  // UNREACHABLE (corruption): no requiresChoice or requiresFaction declared — the resolver has no branch for this category
  {
    id: "arc4_corporate_victory",
    arc: 4,
    category: "corruption",
    nameEn: "Corporate Victory",
    nameKo: "기업 승리",
    descriptionEn: "T-A won. You helped. The credits are cold.",
    descriptionKo: "T-A가 이겼다. 네가 도왔다. 크레딧이 차갑다.",
  },
  // UNREACHABLE (transcendence): no requiresChoice or requiresFaction declared — the resolver has no branch for this category
  {
    id: "arc4_ai_merger",
    arc: 4,
    category: "transcendence",
    nameEn: "AI Merger",
    nameKo: "AI 합병",
    descriptionEn: "You and the AI are one now. The boundary dissolved.",
    descriptionKo: "지금 넌 AI와 하나다. 경계가 사라졌다.",
  },
  // UNREACHABLE (status_quo): the terminal contract leg has missionsCompleted >= 3, so liberation wins the fallback
  {
    id: "arc4_status_quo",
    arc: 4,
    category: "status_quo",
    nameEn: "Standing Order",
    nameKo: "현행 유지",
    descriptionEn:
      "Nothing woke. Nothing merged. You took the money and left the question where you found it.",
    descriptionKo:
      "아무것도 깨어나지 않았다. 아무것도 합쳐지지 않았다. 돈을 받고 질문은 있던 자리에 두고 나왔다.",
  },
  {
    id: "arc5_control",
    arc: 5,
    category: "control",
    nameEn: "The Quiet Hand",
    nameKo: "조용한 손",
    descriptionEn:
      "You did not break the machine. You bought a chair at its table, and the change is small and yours.",
    descriptionKo:
      "기계를 부순 게 아니다. 그 탁자에 의자를 하나 샀다. 그 변화는 작고, 당신의 것이다.",
  },
  // UNREACHABLE (transcendence): no requiresChoice or requiresFaction declared — the resolver has no branch for this category
  {
    id: "arc5_neuromancer",
    arc: 5,
    category: "transcendence",
    nameEn: "Neuromancer",
    nameKo: "뉴로맨서",
    descriptionEn: "Case would be proud. Or horrified.",
    descriptionKo: "케이스가 자랑스러워할 것이다. 혹은 공포에 질릴 것이다.",
  },
  {
    id: "arc5_sprawl_free",
    arc: 5,
    category: "liberation",
    nameEn: "Sprawl Free",
    nameKo: "자유로운 스프롤",
    descriptionEn: "The Sprawl is different now. You made it so.",
    descriptionKo: "스프롤이 달라졌다. 네가 그렇게 만들었다.",
  },
  // REACHABLE (sacrifice, ADR-0263 amendment 2026-12-06): a death now shows this ending
  {
    id: "arc5_last_jockey",
    arc: 5,
    category: "sacrifice",
    nameEn: "Last Jockey",
    nameKo: "마지막 자키",
    descriptionEn: "The last one. The one who mattered.",
    descriptionKo: "마지막. 중요한 그 한 명.",
  },
  // UNREACHABLE (corruption): no requiresChoice or requiresFaction declared — the resolver has no branch for this category
  {
    id: "arc5_sprawl_slave",
    arc: 5,
    category: "corruption",
    nameEn: "Sprawl Slave",
    nameKo: "스프롤의 노예",
    descriptionEn: "Free as a bird. In a golden cage.",
    descriptionKo: "새처럼 자유롭다. 황금 우리 안에서.",
  },
  // UNREACHABLE (status_quo): the terminal contract leg has missionsCompleted >= 3, so liberation wins the fallback
  {
    id: "arc5_unknown",
    arc: 5,
    category: "status_quo",
    nameEn: "Unknown",
    nameKo: "불명",
    descriptionEn: "What happened? Nobody knows.",
    descriptionKo: "무슨 일이 있었나. 아무도 모른다.",
  },
] as const;

/** Every ending id the resolver can return.
 *
 * Derived from the catalog above, not hand-maintained: a parallel union had
 * already fallen three ids behind (2026-11-16), and the one cast that read
 * `ending.id` hid it. Adding an ending is now a data change and nothing else. */
export type EndingChoice = (typeof ENDING_DATA)[number]["id"];

export const ENDINGS: ReadonlyArray<Ending> = Object.freeze(ENDING_DATA);

export interface EndingContext {
  readonly arc: ArcId;
  readonly hp: number;
  readonly maxHp: number;
  readonly credits: number;
  readonly missionsCompleted: number;
  readonly totalDeaths: number;
  readonly factionScores: Readonly<Record<string, number>>;
  readonly choices: ReadonlyArray<string>;
}

export function resolveEnding(ctx: EndingContext): Ending {
  const arcEndings = ENDINGS.filter((e) => e.arc === ctx.arc);

  const hpPct = ctx.hp / ctx.maxHp;

  for (const choice of ctx.choices) {
    const match = arcEndings.find((e) => e.requiresChoice === choice);
    if (match) return match;
  }

  for (const [faction, score] of Object.entries(ctx.factionScores)) {
    if (score >= 50) {
      const match = arcEndings.find((e) => e.requiresFaction === faction);
      if (match) return match;
    }
  }

  if (hpPct <= 0) {
    return arcEndings.find((e) => e.category === "sacrifice") ?? arcEndings[0];
  }
  // ADR-0314: wealth alone buys control. The old gate also required hp > 75%,
  // and those two are anti-correlated by construction — credits come from
  // fighting and fighting costs HP — so it fired on 0 of 2330 endings.
  // ADR-0318: a finished contract is the campaign's climax, so it outranks
  // wealth. ADR-0314 measured `credits > 5000` against ONE-mission runs, where
  // it never co-occurred with the hp gate; a three-mission contract earns far
  // more, so leaving control first would make almost every completed campaign
  // read as "you got rich" instead of "you finished the job". Control is still
  // reachable — a run that ends rich without finishing the contract.
  if (ctx.credits > CONTROL_WEALTH) {
    return arcEndings.find((e) => e.category === "control") ?? arcEndings[0];
  }
  if (ctx.missionsCompleted >= 3) {
    return arcEndings.find((e) => e.category === "liberation") ?? arcEndings[0];
  }
  if (ctx.credits > 5000) {
    return arcEndings.find((e) => e.category === "control") ?? arcEndings[0];
  }

  return arcEndings.find((e) => e.category === "status_quo") ?? arcEndings[0];
}

export function getEndingsForArc(arc: ArcId): ReadonlyArray<Ending> {
  return ENDINGS.filter((e) => e.arc === arc);
}

export function getEndingById(id: string): Ending | undefined {
  return ENDINGS.find((e) => e.id === id);
}

export function getEndingCounts(): Readonly<Record<ArcId, number>> {
  return Object.freeze({
    1: ENDINGS.filter((e) => e.arc === 1).length,
    2: ENDINGS.filter((e) => e.arc === 2).length,
    3: ENDINGS.filter((e) => e.arc === 3).length,
    4: ENDINGS.filter((e) => e.arc === 4).length,
    5: ENDINGS.filter((e) => e.arc === 5).length,
  });
}
