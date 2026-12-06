# ADR-0368: Sprawl Map Main Hub Menu

**Status**: Accepted
**Date**: 2026-12-06
**Authors**: AI Agent

## Context

The game previously used a text-based main menu with a simple list of options (NEW RUN, CONTINUE, FAR GRID, SETTINGS, etc.). This was functional but didn't capture the cyberpunk atmosphere of navigating the Sprawl's districts.

The Manus Design A (Sprawl Map) proposed replacing the text menu with an interactive city map where:
- Players navigate districts to discover functions
- Each district shows faction reputation/contract state
- Missions appear as signals plugged into districts
- Hidden dungeons are hinted as map noise until conditions are met
- Portrait mode stacks districts vertically with vertical connections

## Decision

Implement the Sprawl Map as the new main hub menu, accessible from the main menu as "SPRAWL MAP" option. The map features five districts:

1. **CHIBA CITY** (Sense/Net faction) - Neon artery, Finn's bar, oldest decks
2. **SPRAWL CORE** (Hosaka faction) - Corporate towers, shadow war, high-risk contracts
3. **FREESIDE** (TA faction) - L5 orbital colony, 3Jane's villa, requires orbital jack-in (locked initially)
4. **NIGHT MARKET** (No faction) - Underground bazaar, stolen wetware, The Vendor, Dixie Flatline
5. **MAAS BIOZONE** (Maas faction) - Biochip fabrication, combat stims, Kumiko's yakuza contacts

### Features

- **Cursor Navigation**: Arrow keys move between districts (N/S/E/W, with portrait mode prioritizing vertical movement)
- **District Detail Panel**: Bottom panel shows district name, faction standing, description, active contracts, and dungeon hints
- **Faction Signals**: Each district displays the controlling faction's reputation score and tier (ALLIED → OUTCAST)
- **Mission Signals**: Active contracts appear as ▶ markers above their district
- **Hidden Dungeons**: Districts with dungeons show as map noise (░) until conditions are met; selection overrides with ◆ marker
- **Locked Districts**: Unavailable districts show as noise (█) with "(locked)" suffix in menu
- **Responsive Layout**: Portrait mode stacks districts vertically with L-shaped connections; landscape uses direct lines

### Integration Points

- Added `sprawl_map` as a new `ScreenKind` and `MenuOption`
- Added `sprawlMapSelectedDistrict`, `sprawlMapFactionScores`, `sprawlMapActiveContracts`, `sprawlMapRevealedDungeons` to Game state
- Extended `PreGameRenderHost` and `PreGameInputHost` interfaces for sprawl map state
- Added i18n translations for English and Korean
- Menu registry includes `sprawl_map` with `appears: () => true` (always available)

## Consequences

### Positive

- Immersive cyberpunk atmosphere matching Gibson's Sprawl
- Visual representation of faction reputation system
- Intuitive spatial navigation replaces abstract menu lists
- Discoverability: players explore to find functions
- Scalable: new districts can be added without menu restructuring
- Accessibility: works in both portrait and landscape orientations

### Negative

- More complex rendering code (~400 lines)
- Additional state management in Game class
- Test updates required for menu index shifts (12→13 options)
- Faction reputation display requires persistent progress data

### Neutral

- Reuses existing menu infrastructure (registry, renderer, input handling)
- Follows existing patterns for screen transitions and state management

## Implementation Status (2026-12-06)

**Status**: ✅ Implemented

**Evidence**:
- `web/src/renderer/sprawl_map.ts` — Main renderer (400+ lines)
- `web/src/renderer/pre_game_screen.ts` — Screen routing integration
- `web/src/app/pre_game_render.ts` — Host interface + data passing
- `web/src/app/pre_game_input.ts` — Input handling (cursor navigation, district selection)
- `web/src/app/game_input.ts` — Screen registration
- `web/src/main.ts` — Game state fields + menu option handling
- `web/src/core/i18n.ts` — English/Korean translations
- `web/src/renderer/menu_registry.ts` — Menu option registration
- `web/src/core/types.ts` — ScreenKind type extension
- `web/tests/sprawl_map.test.ts` — 19 unit tests (all passing)
- Updated existing tests for menu index changes (12→13 options)

**Notes**:
- All 4600 tests pass
- TypeScript compilation clean (0 errors)
- ESLint clean (0 errors, 1 pre-existing warning)
- Build succeeds (vite production bundle)
- Freeside district starts locked (unlocked: false) — unlocks after Arc 3 completion
- District-specific mission filtering not yet implemented (ENTER on district goes to mission_select)

## Future Work

- [ ] District-specific mission filtering (show only missions for selected district)
- [ ] Animated cursor transitions between districts
- [ ] Visual faction territory overlays (color-coded map regions)
- [ ] Dungeon reveal animations when conditions met
- [ ] Contract lines connecting districts for multi-district contracts
- [ ] Keyboard shortcuts for direct district access (1-5 keys)