
export enum UnitType {
  INFANTRY = 'Infantry',
  SKIRMISHER = 'Skirmisher',
  CAVALRY = 'Cavalry',
  ARTILLERY = 'Artillery',
  GENERAL = 'General',
  ENGINEER = 'Royal Engineer'
}

export enum Faction {
  FRANCE = 'France',
  COALITION = 'Coalition' // British/Portuguese/Spanish
}

export type Formation = 'line' | 'column' | 'square' | 'skirmish' | 'cover';

export interface Position {
  x: number;
  y: number;
}

export interface Ability {
  id: string;
  name: string;
  icon: string; // Emoji char
  description: string;
  type: 'active' | 'toggle';
  cooldown: number; // Max cooldown
  currentCooldown: number;
  isActive?: boolean; // For toggles like Square
  effect?: (unit: Unit, gameState: GameState) => Partial<Unit>;
}

export type CommanderTrait = 'Iron Duke' | 'Daddy Hill' | 'Black Bob' | 'Elan' | 'Looter' | 'Master Tactician' | 'Rearguard';

export interface Unit {
  id: string;
  type: UnitType;
  faction: Faction;
  name: string;
  maxHealth: number;
  currentHealth: number;
  attack: number;
  defense: number;
  range: number;
  movement: number;
  position: Position;
  hasMoved: boolean;
  hasAttacked: boolean;
  formation: Formation; // New: Current tactical formation
  // Visual states
  animationState?: 'idle' | 'moving' | 'attacking' | 'hit' | 'dying';
  attackTarget?: Position;
  // New Tactics
  abilities: Ability[];
  traits?: CommanderTrait[]; // New: Commander Personality
  modifiers: {
    // isSquare removed, used formation instead
    isCharging: boolean; // Cavalry burst
    rangeBoost: number; // Skirmisher snipe
    defenseDebuff: number; // Post-charge or Working vulnerability
    suppressed?: boolean; // Artillery pin effect
    // New Buffs
    defenseBonus?: number;
    attackBonus?: number;
    moveBonus?: number;
  };
  consecutiveRetreats?: number; // Tracks retreats for Rout mechanic
}

export interface Tile {
  x: number;
  y: number;
  terrain: 'plain' | 'forest' | 'hill' | 'water' | 'village' | 'mountain' | 'redoubt' | 'bridge' | 'grass' | 'scrub' | 'mud' | 'sand' | 'rubble' | 'wall' | 'marsh';
  defenseBonus: number;
  moveCost: number;
  visualVariant?: number; // 0-3 for visual variety
  health?: number; // For walls
}

export interface BattleLog {
  turn: number;
  message: string;
  type: 'info' | 'combat' | 'effect' | 'morale';
}

export interface BattleEvent {
  turn: number;
  description: string;
  importance: 'high' | 'medium' | 'low';
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
}

export interface VisualEffect {
  id: string;
  type: 'smoke' | 'blood' | 'explosion' | 'rally' | 'dust';
  position: Position;
}

export interface Projectile {
  id: string;
  startPos: Position;
  targetPos: Position;
  currentPos: Position; 
  type: 'cannonball' | 'bullet';
}

export interface BattleStatistics {
  casualties: {
    [Faction.COALITION]: Record<string, number>; // keyed by UnitType, value is health lost
    [Faction.FRANCE]: Record<string, number>;
  };
  tactics: {
    squaresFormed: number;
    chargesLaunched: number;
    flankingManeuvers: number;
    artilleryVolleys: number;
    bridgesBuilt: number;
    rallies: number;
  };
  keyMoments: string[];
}

export interface GameState {
  selectedScenario: string | null;
  turn: number;
  currentTurnFaction: Faction;
  units: Unit[];
  tiles: Tile[][];
  selectedUnitId: string | null;
  logs: BattleLog[];
  recentEvents: BattleEvent[];
  gameOver: boolean;
  winner: Faction | null;
  victoryType?: 'Annihilation' | 'Rout' | 'Objective' | 'Survival';
  aiAdvisorMessage: string | null;
  isAiThinking: boolean;
  floatingTexts: FloatingText[];
  visualEffects: VisualEffect[];
  projectiles: Projectile[];
  initialFrenchCount: number;
  initialCoalitionCount: number;
  // Campaign Persistence
  unlockedScenarios: string[]; 
  // Stats
  statistics: BattleStatistics;
  currentWeather: 'Clear' | 'Rain' | 'Scorching Heat' | 'Fog' | 'Mud';
}

export type ScenarioType = 'Battle' | 'Siege' | 'Skirmish' | 'Defense';

export interface Scenario {
  id: string;
  name: string;
  year: string;
  date: string; // Specific historical date
  type: ScenarioType;
  description: string;
  weather: 'Clear' | 'Rain' | 'Scorching Heat' | 'Fog' | 'Mud';
  tacticalNotes: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  gridSize: number;
  setup: (gridSize: number) => { units: Unit[]; tiles: Tile[][] };
  coordinates: { top: number; left: number };
}
