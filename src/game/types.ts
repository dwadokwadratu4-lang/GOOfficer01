export type GameMode = 'regatta' | 'evacuation';
export type RivalMode = 'solo' | 'bot' | 'split';
export type PlayerCount = 1 | 2;
export type LightingPreset = 'golden' | 'mist' | 'dusk';
export type GamePhase = 'menu' | 'intro' | 'countdown' | 'playing' | 'finished';

export interface GameConfig {
  mode: GameMode;
  rival: RivalMode;
  playerCount: PlayerCount;
  lighting: LightingPreset;
}

export type RacerStage = 'foot' | 'boat';

export interface PlayerHudState {
  id: 1 | 2;
  name: string;
  isBot: boolean;
  color: string;
  stage: RacerStage;
  inWater: boolean;
  speedKmh: number;
  x: number;
  z: number;
  heading: number;
  // Regatta specific
  buoysCleared: number;
  totalBuoys: number;
  returningToDock: boolean;
  finished: boolean;
  finishTime: number | null;
  // Evacuation specific
  carriedSoldiers: number;
  maxCapacity: number;
  evacuatedTotal: number;
  // Status flags
  inCrosswind: boolean;
  inShallows: boolean;
  inSmoke: boolean;
  oilPenaltyTimer: number;
  stunTimer: number;
  boostLevel: number;
  isBoosting: boolean;
  // Compass target in world coords
  targetX: number;
  targetZ: number;
  targetLabel: string;
  targetDistance: number;
}

export interface MinimapBuoy {
  x: number;
  z: number;
  clearedByP1: boolean;
  clearedByP2: boolean;
  isNextForP1: boolean;
}

export interface MinimapPickup {
  x: number;
  z: number;
  count: number;
  isAirdrop?: boolean;
}

export interface MinimapMortar {
  x: number;
  z: number;
  progress: number;
  radius: number;
}

export interface MinimapAircraft {
  x: number;
  z: number;
  heading: number;
  kind?: 'heli' | 'plane';
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  rival: RivalMode;
  playerCount: PlayerCount;
  lighting: LightingPreset;
  countdownValue: number; // 3, 2, 1, 0 ("START")
  introTimer: number;
  goBannerTimer: number;
  elapsedTime: number;
  remainingTime: number; // used in evacuation (180s -> 0)
  players: PlayerHudState[];
  buoys: MinimapBuoy[];
  pickups: MinimapPickup[];
  mortars: MinimapMortar[];
  aircraft: MinimapAircraft[];
  winnerId: 1 | 2 | 0 | null; // 0 = draw
  winnerName: string;
  finishReason: string;
  muted: boolean;
}
