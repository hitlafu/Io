export type ArenaSize = 'compact' | 'standard' | 'grand';
export type ArenaShape =
  | 'circle'
  | 'hexagon'
  | 'diamond'
  | 'stadium'
  | 'star'
  | 'random'
  | 'square';
export type SpeedMode = 'normal' | 'turbo';
export type MatchMode = 'endless' | 'timed';
export type BotDifficulty = 'casual' | 'competitive' | 'ruthless';
export type ControlScheme = 'auto' | 'pointer' | 'keyboard';
export type ArenaTheme = 'light' | 'dark';
export type GraphicsQuality = 'high' | 'performance';
export type MapId =
  | 'ocean'
  | 'desert'
  | 'glacier'
  | 'studio'
  | 'obsidian'
  | 'caldera'
  | 'meadow'
  | 'cosmos';

export type SkinCategory = 'All' | 'Classic' | 'Cyber' | 'Wild' | 'Mythic';
export type SkinPattern = 'solid' | 'stripes' | 'dots' | 'grid' | 'checker' | 'chevrons' | 'hex';
export type SkinEmblem =
  | 'crown'
  | 'visor'
  | 'fangs'
  | 'bolt'
  | 'prism'
  | 'fox'
  | 'astro'
  | 'ninja'
  | 'sakura'
  | 'pixel'
  | 'knight'
  | 'oni'
  | 'frost'
  | 'phantom';

export type SkinPowerId =
  | 'turbo_dash'
  | 'nova_blast'
  | 'phase_shield'
  | 'magnet_claim'
  | 'blink_warp'
  | 'frost_freeze';

export interface SkinDefinition {
  id: string;
  name: string;
  category: Exclude<SkinCategory, 'All'>;
  fill: string;
  lip: string;
  trail: string;
  head: string;
  accent: string;
  pattern: SkinPattern;
  emblem: SkinEmblem;
  powerId: SkinPowerId;
  powerName: string;
  powerDesc: string;
  powerCooldown: number;
  powerDuration: number;
  powerTier: 1 | 2 | 3 | 4 | 5;
  powerRankLabel: 'Starter' | 'Tactical' | 'Rare' | 'Epic' | 'Mythic';
  strengthRating: number;
  unlockPoints: number;
  unlockLevel: number;
}

export type PlanetBiomeStyle =
  | 'ocean'
  | 'desert'
  | 'ice'
  | 'saturn'
  | 'cyber'
  | 'lava'
  | 'forest'
  | 'cosmos';

export interface PlanetVisualConfig {
  biome: PlanetBiomeStyle;
  primary: string;
  secondary: string;
  accent: string;
  atmosphere: string;
  hasRings?: boolean;
  ringColor?: string;
  axialTilt: number;
  radius: number;
  hasMoon?: boolean;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  planetName: string;
  planetType: string;
  planetDescription: string;
  planetGravity: string;
  planetTemp: string;
  planetVisual: PlanetVisualConfig;
  defaultShape: ArenaShape;
  photoUrl?: string;
  baseBgLight: string;
  baseBgDark: string;
  gridColorLight: string;
  gridColorDark: string;
  borderColor: string;
  isDarkDefault?: boolean;
}

export interface GameSettings {
  soundEnabled: boolean;
  volume: number;
  arenaTheme: ArenaTheme;
  controlScheme: ControlScheme;
  graphicsQuality: GraphicsQuality;
  cameraShake: boolean;
  botDifficulty: BotDifficulty;
  joystickSide: 'dynamic' | 'left' | 'right';
}

export type RoomKind = 'public' | 'private' | 'wager';
export type WagerWinRule = 'timed_highest' | 'target_pct' | 'last_standing';
export type PayoutSplit = 'winner_all' | 'top_two' | 'host_cut_10';
export type SeatPaymentStatus = 'free' | 'unpaid' | 'pending_review' | 'paid' | 'rejected';

export interface WagerSettings {
  enabled: boolean;
  entryFeeKes: number;
  mpesaSendNumber: string;
  mpesaRecipientName: string;
  winRule: WagerWinRule;
  targetPct: number;
  payoutSplit: PayoutSplit;
  bettingOpen: boolean;
  adminPlays: boolean;
  bonusPotKes: number;
}

export interface MpesaClaim {
  id: string;
  playerId: string;
  playerName: string;
  phoneNumber: string;
  txCode: string;
  amountKes: number;
  method: 'send_money' | 'stk_push';
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export interface SideBet {
  id: string;
  bettorId: string;
  bettorName: string;
  targetPlayerId: string;
  targetPlayerName: string;
  amountKes: number;
  phoneNumber: string;
  txCode: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export interface SideBetWinRecord {
  bettorName: string;
  targetPlayerName: string;
  stakedKes: number;
  wonKes: number;
}

export interface PayoutSummary {
  totalPotKes: number;
  sideBetPotKes: number;
  winnerId: string;
  winnerName: string;
  winnerSkinId: string;
  winnerCountryCode?: string;
  winnerPayoutKes: number;
  runnerUpName?: string;
  runnerUpPayoutKes?: number;
  hostFeeKes: number;
  sideBetWinners: SideBetWinRecord[];
  settledByAdmin?: boolean;
}

export interface WagerLedgerState {
  totalPotKes: number;
  sideBetPotKes: number;
  darajaConfigured: boolean;
  claims: MpesaClaim[];
  sideBets: SideBet[];
  payoutSummary?: PayoutSummary;
}

export type AdminActionType =
  | 'toggle_pause'
  | 'set_speed'
  | 'drop_blasts'
  | 'drop_pickups'
  | 'adjust_time'
  | 'toggle_betting'
  | 'freeze_player'
  | 'shield_player'
  | 'eliminate_player'
  | 'respawn_player'
  | 'kick_player'
  | 'settle_match';

export interface AdminCommandPayload {
  action: AdminActionType;
  targetPlayerId?: string;
  speedMode?: SpeedMode;
  deltaSeconds?: number;
}

export interface RoomSettings {
  mapId: MapId;
  arenaShape: ArenaShape;
  arenaSize: ArenaSize;
  speedMode: SpeedMode;
  matchMode: MatchMode;
  botCount: number;
  isPublic: boolean;
  roomKind: RoomKind;
  wager: WagerSettings;
}

export const MAX_ROOM_PLAYERS = 8;

export interface LobbyPlayer {
  id: string;
  numId: number;
  name: string;
  countryCode?: string;
  skinId: string;
  isHost: boolean;
  isAdmin: boolean;
  isBot: boolean;
  ready: boolean;
  seatStatus: SeatPaymentStatus;
  paidAmountKes: number;
  role: 'fighter' | 'spectator';
}

export interface RoomInfo {
  code: string;
  status: 'lobby' | 'playing' | 'ended';
  maxPlayers: number;
  settings: RoomSettings;
  players: LobbyPlayer[];
  wagerState: WagerLedgerState;
  pausedByAdmin: boolean;
}

export interface BlastZoneSnapshot {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface PickupSnapshot {
  id: string;
  kind: 'overdrive' | 'shield';
  x: number;
  y: number;
}

export interface PlayerSnapshot {
  id: string;
  numId: number;
  name: string;
  countryCode?: string;
  skinId: string;
  isBot: boolean;
  x: number;
  y: number;
  angle: number;
  alive: boolean;
  spawnShield: number;
  score: number;
  kills: number;
  capturedTrophies: string[];
  territoryCells: number;
  territoryPct: number;
  peakPct: number;
  boostEnergy: number;
  isBoosting: boolean;
  powerId: SkinPowerId;
  powerCooldown: number;
  powerMaxCooldown: number;
  powerActive: number;
  hasShield: boolean;
  slowedTimer: number;
  trail: Array<{ x: number; y: number }>;
  deathReason?: string;
}

export interface GameEvent {
  id: string;
  type: 'kill' | 'claim' | 'explosion' | 'power' | 'pickup' | 'victory';
  actorName: string;
  actorSkinId: string;
  targetName?: string;
  targetSkinId?: string;
  powerId?: SkinPowerId;
  cellsClaimed?: number;
  pctGained?: number;
  x?: number;
  y?: number;
  radius?: number;
  timestamp: number;
}

export interface MatchSummary {
  mode: 'solo' | 'multiplayer';
  won: boolean;
  reason: string;
  score: number;
  peakPct: number;
  finalPct: number;
  kills: number;
  survivalSeconds: number;
  playerName: string;
  countryCode?: string;
  skinId: string;
  winnerName?: string;
  winnerSkinId?: string;
  winnerCountryCode?: string;
  mapId?: MapId;
  roomCode?: string;
  payoutSummary?: PayoutSummary;
  entryFeeKes?: number;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  countryCode?: string;
  skinId: string;
  score: number;
  territoryPct: number;
  kills: number;
  mode: 'solo' | 'multiplayer';
  won: boolean;
  createdAt: string;
}

export interface WorldTickPayload {
  tick: number;
  serverMs?: number;
  mapId: MapId;
  arenaShape: ArenaShape;
  shapeSeed: number;
  gridW: number;
  gridH: number;
  cellSize: number;
  timeLeft: number;
  players: PlayerSnapshot[];
  blastZones: BlastZoneSnapshot[];
  pickups: PickupSnapshot[];
  territoryDeltas?: number[];
  territoryRle?: number[];
  events: GameEvent[];
  pausedByAdmin?: boolean;
  speedMode?: SpeedMode;
  adminNotice?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderCountry?: string;
  senderSkinId: string;
  text: string;
  createdAt: number;
  system?: boolean;
}

export interface VoicePeerState {
  playerId: string;
  name: string;
  skinId: string;
  muted: boolean;
}

export type AccountAchievementId =
  | 'first_win'
  | 'territory_50'
  | 'territory_75'
  | 'arena_sweep'
  | 'streak_3'
  | 'streak_5'
  | 'veteran_10'
  | 'veteran_25'
  | 'blade_10'
  | 'blade_50'
  | 'high_scorer'
  | 'skill_collector'
  | 'master_arsenal'
  | 'ad_supporter';

export interface MatchHistoryRecord {
  id: string;
  mode: 'solo' | 'multiplayer';
  mapId?: MapId;
  score: number;
  territoryPct: number;
  kills: number;
  won: boolean;
  xpEarned: number;
  coinsEarned: number;
  playedAt: string;
}

export interface PlayerAccountSummary {
  id: string;
  username: string;
  nickname: string;
  countryCode: string;
  skinId: string;
  xp: number;
  level: number;
  coins: number;
  unlockedSkins: string[];
  adRewardsCount: number;
  adCoinsEarned: number;
  gamesPlayed: number;
  wins: number;
  winStreak: number;
  bestWinStreak: number;
  bestPct: number;
  bestScore: number;
  totalKills: number;
  achievements: AccountAchievementId[];
  recentMatches: MatchHistoryRecord[];
  createdAt: string;
}

