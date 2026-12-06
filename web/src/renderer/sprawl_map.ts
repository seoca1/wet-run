/** Sprawl Map Main Hub Renderer (ADR-0368).
 *
 * Replaces the text-based hub with an interactive city map.
 * Players navigate districts to discover functions.
 *
 * Districts: CHIBA / SPRAWL CORE / FREESIDE / NIGHT MARKET / MAAS BIOZONE
 * Cursor/focus movement shows district details in bottom panel.
 * Faction signals reflect current reputation/contract state.
 * Missions appear as signals plugged into districts.
 * Dungeons hidden as map noise until conditions met.
 * Portrait mode: districts stacked vertically, connections vertical.
 */
import type { Grid, Position } from "../core/types";
import type { FactionScores } from "../core/state/faction_reputation";
import { makeGrid, setText, setCell } from "../core/grid";
import { type Language } from "../core/i18n";
import { PALETTE } from "./palette";
import { wrapText } from "./panel";

/** Sprawl district definition. */
export interface SprawlDistrict {
  readonly id: string;
  readonly name: string;
  readonly nameKo: string;
  readonly description: string;
  readonly descriptionKo: string;
  readonly position: Position; // Map grid position (x, y)
  readonly faction: "hosaka" | "maas" | "sense_net" | "ta" | "none";
  readonly connections: readonly string[]; // Connected district IDs
  readonly missions: readonly string[]; // Mission IDs available here
  readonly isDungeon: boolean; // Has hidden dungeon
  readonly dungeonCondition?: string; // Condition to reveal dungeon
  readonly unlocked: boolean; // Whether district is unlocked
}

/** Sprawl map state for rendering. */
export interface SprawlMapView {
  readonly districts: ReadonlyArray<SprawlDistrict>;
  readonly selectedDistrictIndex: number;
  readonly factionScores: FactionScores;
  readonly activeContracts: ReadonlyArray<{ districtId: string; missionId: string; title: string }>;
  readonly revealedDungeons: ReadonlySet<string>;
  readonly language: Language;
  readonly layout: { cols: number; rows: number; orientation: "portrait" | "landscape" };
}

/** The five main sprawl districts (Manus Design A). */
export const SPRAWL_DISTRICTS: ReadonlyArray<SprawlDistrict> = Object.freeze([
  Object.freeze({
    id: "chiba",
    name: "CHIBA CITY",
    nameKo: "치바 시티",
    description:
      "The sprawl's neon artery. Street docs, black clinics, and the oldest decks in the trade. Finn's bar sits in the shadow of the Ono-Sendai towers.",
    descriptionKo:
      "스프롤의 네온 동맥. 스트리트 닥터, 블랙 클리닉, 그리고 거래에서 가장 오래된 덱들. 핀의 바는 오노-센다이 타워의 그림자 아래 있다.",
    position: { x: 10, y: 10 },
    faction: "sense_net",
    connections: ["sprawl_core", "night_market"],
    missions: ["data_retrieval", "delivery_to_finn", "watchdog_patrol"],
    isDungeon: true,
    dungeonCondition: "Complete 3 Sense/Net missions",
    unlocked: true,
  }),
  Object.freeze({
    id: "sprawl_core",
    name: "SPRAWL CORE",
    nameKo: "스프롤 코어",
    description:
      "The beating heart. Corporate towers pierce the smog. Hosaka and Tessier-Ashpool wage shadow war through fixers and constructs. High-risk, high-reward contracts.",
    descriptionKo:
      "심장부. 기업 타워들이 스모그를 찔러올린다. 호사카와 테시에-애시풀은 픽서와 컨스트럭트를 통해 그림자 전쟁을 벌인다. 고위험, 고보상 계약.",
    position: { x: 40, y: 12 },
    faction: "hosaka",
    connections: ["chiba", "freeside", "maas_biozone"],
    missions: ["hosaka_core", "ta_heist", "corporate_extraction"],
    isDungeon: true,
    dungeonCondition: "Reach ALLIED with Hosaka or TA",
    unlocked: true,
  }),
  Object.freeze({
    id: "freeside",
    name: "FREESIDE",
    nameKo: "프리스타운",
    description:
      "L5 orbital colony. The wealthy float above the sprawl. 3Jane's villa, Straylight, and the Tessier-Ashpool ice. Access requires orbital jack-in.",
    descriptionKo:
      "L5 궤도 식민지. 부유층이 스프롤 위에 떠 있다. 3제인의 빌라, 스트레이라이트, 그리고 테시에-애시풀의 아이스. 궤도 잭인이 필요.",
    position: { x: 70, y: 8 },
    faction: "ta",
    connections: ["sprawl_core"],
    missions: ["straylight_approach", "final_choice", "3jane_meeting"],
    isDungeon: true,
    dungeonCondition: "Complete Arc 3",
    unlocked: false,
  }),
  Object.freeze({
    id: "night_market",
    name: "NIGHT MARKET",
    nameKo: "나이트 마켓",
    description:
      "Underground bazaar beneath Chiba. Stolen wetware, viral programs, and info brokers. The Vendor and Dixie Flatline operate here. Everything has a price.",
    descriptionKo:
      "치바 아래의 지하 시장. 훔친 웻웨어, 바이럴 프로그램, 정보 브로커. 벤더와 딕시 플랫라인이 여기서 활동한다. 모든 것엔 가격이 있다.",
    position: { x: 15, y: 30 },
    faction: "none",
    connections: ["chiba", "maas_biozone"],
    missions: ["black_market_run", "viral_program", "dixies_offer"],
    isDungeon: false,
    unlocked: true,
  }),
  Object.freeze({
    id: "maas_biozone",
    name: "MAAS BIOZONE",
    nameKo: "마스 바이오존",
    description:
      "Maas Biotech's sovereign enclave. Biochip fabrication, combat stims, and the heist that started a war. Kumiko's yakuza contacts run deep.",
    descriptionKo:
      "마스 바이오텍의 주권 엔클레이브. 바이오칩 제작, 전투 스팀, 전쟁을 시작한 하이스트. 쿠미코의 야쿠자 인맥이 깊다.",
    position: { x: 45, y: 32 },
    faction: "maas",
    connections: ["sprawl_core", "night_market"],
    missions: ["maas_heist", "biochip_specs", "stim_supply"],
    isDungeon: true,
    dungeonCondition: "Reach TRUSTED with Maas",
    unlocked: true,
  }),
]);

/** District display colors by faction. */
const FACTION_COLORS: Readonly<Record<string, string>> = Object.freeze({
  hosaka: PALETTE.RED_BRIGHT,
  maas: PALETTE.GREEN_NEON,
  sense_net: PALETTE.CYAN_LIGHT,
  ta: PALETTE.MAGENTA_NEON,
  none: PALETTE.GRAY_LIGHT,
});

/** Detail-panel height in rows: the map must leave this many for the panel at
 *  the bottom of the scene. */
const PANEL_HEIGHT = 8;

/** Clamp the authored district coordinates into the grid the screen actually
 *  has, so every district fits (F3). The layered portrait scene is 56×42 — it
 *  is narrower than the 80-column design and shorter than the panel allows,
 *  which pushed FREESIDE off the right edge (x=70 > 56) and put MAAS BIOZONE
 *  (y=32) under the detail panel. Coordinates that already fit (the wide
 *  desktop grid) are returned unchanged. */
export function placeDistricts(
  districts: ReadonlyArray<SprawlDistrict>,
  cols: number,
  rows: number,
): ReadonlyArray<SprawlDistrict> {
  const panelTop = rows - PANEL_HEIGHT - 1;
  const xMin = 7;
  const xMax = Math.max(xMin + 1, cols - 8);
  const yMin = 2;
  const yMax = Math.max(yMin + 1, panelTop - 2);
  const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
  return districts.map((d) => ({
    ...d,
    position: { x: clamp(d.position.x, xMin, xMax), y: clamp(d.position.y, yMin, yMax) },
  }));
}

/** Get district display color based on faction and reputation. */
function getDistrictColor(district: SprawlDistrict, scores: FactionScores): string {
  if (district.faction === "none") return PALETTE.GRAY_LIGHT;
  const score = scores[district.faction];
  const tier =
    score >= 80
      ? "ALLIED"
      : score >= 50
        ? "FRIENDLY"
        : score >= 20
          ? "TRUSTED"
          : score > -20
            ? "NEUTRAL"
            : score > -50
              ? "HOSTILE"
              : score > -80
                ? "ENEMY"
                : "OUTCAST";
  const baseColor = FACTION_COLORS[district.faction];
  // Brighten for positive, dim for negative
  if (["ALLIED", "FRIENDLY", "TRUSTED"].includes(tier)) return baseColor;
  if (["HOSTILE", "ENEMY", "OUTCAST"].includes(tier)) return PALETTE.GRAY_DARK;
  return PALETTE.GRAY_MID;
}

/** Draw a line between two points (Bresenham). */
function drawLine(
  grid: Grid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  char: string,
  fg: string,
): Grid {
  let current = grid;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;

  while (true) {
    if (x >= 0 && x < grid.width && y >= 0 && y < grid.height) {
      current = setCell(current, { x, y }, { char, fg, bg: PALETTE.BACKGROUND });
    }
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
  return current;
}

/** Render district node on the map. */
function renderDistrictNode(
  grid: Grid,
  district: SprawlDistrict,
  isSelected: boolean,
  isRevealed: boolean,
  factionScores: FactionScores,
  language: Language,
): Grid {
  const color = getDistrictColor(district, factionScores);
  const x = district.position.x;
  const y = district.position.y;
  const name = language === "ko" ? district.nameKo : district.name;

  if (!district.unlocked) {
    // Locked district - show as noise
    return setText(grid, x, y, "█", PALETTE.GRAY_DARK);
  }

  let current = grid;
  // Node marker - selection takes priority over dungeon state
  let marker: string;
  let markerColor: string;
  if (isSelected) {
    marker = "◆";
    markerColor = PALETTE.YELLOW_AMBER;
  } else if (district.isDungeon && !isRevealed) {
    marker = "░";
    markerColor = PALETTE.GRAY_DARK;
  } else {
    marker = "◇";
    markerColor = color;
  }
  current = setText(current, x, y, marker, markerColor);

  // District label (below node) - ensure it's within bounds
  const labelY = y + 1;
  if (labelY < grid.height) {
    const labelX = Math.max(0, Math.min(grid.width - name.length, x - Math.floor(name.length / 2)));
    current = setText(current, labelX, labelY, name, color);
  }

  return current;
}

/** Render connections between districts. */
function renderConnections(
  grid: Grid,
  districts: ReadonlyArray<SprawlDistrict>,
  _revealedDungeons: ReadonlySet<string>,
  _factionScores: FactionScores,
  layout: { orientation: "portrait" | "landscape" },
): Grid {
  let current = grid;
  const districtMap = new Map(districts.map((d) => [d.id, d]));

  for (const district of districts) {
    if (!district.unlocked) continue;
    for (const connId of district.connections) {
      const target = districtMap.get(connId);
      if (!target || !target.unlocked) continue;
      // Avoid drawing duplicate lines
      if (district.id > connId) continue;

      const color = PALETTE.GRAY_MID;
      // In portrait mode, prefer vertical connections
      if (layout.orientation === "portrait") {
        // Draw L-shaped: vertical then horizontal
        const midY = Math.floor((district.position.y + target.position.y) / 2);
        current = drawLine(
          current,
          district.position.x,
          district.position.y,
          district.position.x,
          midY,
          "│",
          color,
        );
        current = drawLine(current, district.position.x, midY, target.position.x, midY, "─", color);
        current = drawLine(
          current,
          target.position.x,
          midY,
          target.position.x,
          target.position.y,
          "│",
          color,
        );
      } else {
        // Direct line in landscape
        current = drawLine(
          current,
          district.position.x,
          district.position.y,
          target.position.x,
          target.position.y,
          "·",
          color,
        );
      }
    }
  }
  return current;
}

/** Render mission signals plugged into districts. */
function renderMissionSignals(
  grid: Grid,
  districts: ReadonlyArray<SprawlDistrict>,
  activeContracts: ReadonlyArray<{ districtId: string; missionId: string; title: string }>,
  _language: Language,
): Grid {
  let current = grid;
  const districtMap = new Map(districts.map((d) => [d.id, d]));

  for (const contract of activeContracts) {
    const district = districtMap.get(contract.districtId);
    if (!district || !district.unlocked) continue;

    const x = district.position.x;
    const y = district.position.y - 2; // Above district node
    if (y < 0) continue;

    const marker = "▶";
    current = setText(current, x, y, marker, PALETTE.YELLOW_AMBER);

    // Mission title on hover (handled in detail panel)
  }
  return current;
}

/** Render bottom detail panel for selected district. */
function renderDetailPanel(
  grid: Grid,
  district: SprawlDistrict,
  factionScores: FactionScores,
  activeContracts: ReadonlyArray<{ districtId: string; missionId: string; title: string }>,
  language: Language,
  layout: { cols: number; rows: number },
): Grid {
  const panelHeight = PANEL_HEIGHT;
  const panelY = layout.rows - panelHeight - 1;
  const panelX = 2;
  const panelWidth = layout.cols - 4;

  let current = grid;

  // Panel background
  for (let y = panelY; y < panelY + panelHeight; y++) {
    for (let x = panelX; x < panelX + panelWidth; x++) {
      if (x < grid.width && y < grid.height) {
        current = setCell(
          current,
          { x, y },
          { char: " ", fg: PALETTE.FOREGROUND, bg: PALETTE.BACKGROUND },
        );
      }
    }
  }

  // Panel border
  current = setText(current, panelX, panelY, "═".repeat(panelWidth), PALETTE.GREEN_NEON);
  current = setText(
    current,
    panelX,
    panelY + panelHeight - 1,
    "═".repeat(panelWidth),
    PALETTE.GREEN_NEON,
  );
  for (let y = panelY; y < panelY + panelHeight; y++) {
    current = setText(current, panelX, y, "║", PALETTE.GREEN_NEON);
    current = setText(current, panelX + panelWidth - 1, y, "║", PALETTE.GREEN_NEON);
  }

  // District name
  const name = language === "ko" ? district.nameKo : district.name;
  current = setText(current, panelX + 2, panelY + 1, name, PALETTE.YELLOW_AMBER);

  // Faction standing
  if (district.faction !== "none") {
    const score = factionScores[district.faction];
    const tier =
      score >= 80
        ? "ALLIED"
        : score >= 50
          ? "FRIENDLY"
          : score >= 20
            ? "TRUSTED"
            : score > -20
              ? "NEUTRAL"
              : score > -50
                ? "HOSTILE"
                : score > -80
                  ? "ENEMY"
                  : "OUTCAST";
    const factionName = district.faction.toUpperCase();
    const standing = `${factionName}: ${score} (${tier})`;
    current = setText(
      current,
      panelX + 2,
      panelY + 2,
      standing,
      getDistrictColor(district, factionScores),
    );
  }

  // Description
  const desc = language === "ko" ? district.descriptionKo : district.description;
  const wrapped = wrapText(desc, panelWidth - 4);
  for (let i = 0; i < wrapped.length && panelY + 3 + i < panelY + panelHeight - 1; i++) {
    current = setText(current, panelX + 2, panelY + 3 + i, wrapped[i], PALETTE.GRAY_LIGHT);
  }

  // Active contracts in this district
  const districtContracts = activeContracts.filter((c) => c.districtId === district.id);
  if (districtContracts.length > 0) {
    const contractLine = "CONTRACTS: " + districtContracts.map((c) => c.title).join(", ");
    const wrappedContracts = wrapText(contractLine, panelWidth - 4);
    let lineY = panelY + 3 + wrapped.length;
    for (const line of wrappedContracts) {
      if (lineY < panelY + panelHeight - 1) {
        current = setText(current, panelX + 2, lineY, line, PALETTE.CYAN_LIGHT);
        lineY++;
      }
    }
  }

  // Dungeon hint
  if (district.isDungeon && district.dungeonCondition) {
    const revealed = false; // Would check revealedDungeons
    if (!revealed) {
      const hint = `DUNGEON: ${district.dungeonCondition}`;
      current = setText(current, panelX + 2, panelY + panelHeight - 2, hint, PALETTE.GRAY_DARK);
    }
  }

  return current;
}

/** Render controls hint. */
function renderControls(
  grid: Grid,
  layout: { cols: number; rows: number },
  language: Language,
): Grid {
  const y = layout.rows - 1;
  const hint =
    language === "ko"
      ? "←→↑↓: 이동 | ENTER: 선택 | ESC: 메뉴"
      : "←→↑↓: navigate | ENTER: select | ESC: menu";
  return setText(grid, 2, y, hint, PALETTE.GRAY_DARK);
}

/** Main render function for the Sprawl Map. */
export function renderSprawlMap(view: SprawlMapView): Grid {
  const { cols, rows, orientation } = view.layout;
  let grid = makeGrid(cols, rows);
  // F3: fit the authored coordinates into this grid before drawing anything.
  const districts = placeDistricts(view.districts, cols, rows);

  // Title
  const title = view.language === "ko" ? "스프롤 맵" : "SPRAWL MAP";
  grid = setText(grid, Math.floor((cols - title.length) / 2), 0, title, PALETTE.GREEN_NEON);

  // Draw connections first (behind nodes)
  grid = renderConnections(grid, districts, view.revealedDungeons, view.factionScores, {
    orientation,
  });

  // Draw mission signals
  grid = renderMissionSignals(grid, districts, view.activeContracts, view.language);

  // Draw district nodes
  for (let i = 0; i < districts.length; i++) {
    const district = districts[i];
    const isSelected = i === view.selectedDistrictIndex;
    const isRevealed = view.revealedDungeons.has(district.id);
    grid = renderDistrictNode(
      grid,
      district,
      isSelected,
      isRevealed,
      view.factionScores,
      view.language,
    );
  }

  // Draw detail panel for selected district
  if (view.selectedDistrictIndex >= 0 && view.selectedDistrictIndex < districts.length) {
    const selectedDistrict = districts[view.selectedDistrictIndex];
    grid = renderDetailPanel(
      grid,
      selectedDistrict,
      view.factionScores,
      view.activeContracts,
      view.language,
      view.layout,
    );
  }

  // Draw controls
  grid = renderControls(grid, view.layout, view.language);

  return grid;
}

/** Get next district index in direction (for cursor movement). */
export function getNextDistrictIndex(
  currentIndex: number,
  direction: "north" | "south" | "east" | "west",
  districts: ReadonlyArray<SprawlDistrict>,
): number {
  if (districts.length === 0) return 0;
  const current = districts[currentIndex];
  if (!current) return 0;

  let bestIndex = currentIndex;
  let bestDistance = Infinity;

  for (let i = 0; i < districts.length; i++) {
    if (i === currentIndex) continue;
    const target = districts[i];
    if (!target.unlocked) continue;

    const dx = target.position.x - current.position.x;
    const dy = target.position.y - current.position.y;

    // In portrait mode, prioritize vertical movement
    if (direction === "north" && dy < 0) {
      const dist = Math.abs(dx) + Math.abs(dy) * 0.5;
      if (dist < bestDistance) {
        bestDistance = dist;
        bestIndex = i;
      }
    } else if (direction === "south" && dy > 0) {
      const dist = Math.abs(dx) + Math.abs(dy) * 0.5;
      if (dist < bestDistance) {
        bestDistance = dist;
        bestIndex = i;
      }
    } else if (direction === "east" && dx > 0) {
      const dist = Math.abs(dx) * 0.5 + Math.abs(dy);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestIndex = i;
      }
    } else if (direction === "west" && dx < 0) {
      const dist = Math.abs(dx) * 0.5 + Math.abs(dy);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestIndex = i;
      }
    }
  }

  return bestIndex;
}
