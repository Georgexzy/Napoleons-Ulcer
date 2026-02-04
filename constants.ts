
import { Faction, Scenario, Tile, Unit, UnitType, Ability, CommanderTrait, Formation } from './types';

export const GRID_SIZE = 10; 

// Iberian Palette & Terrain Stats
export const TERRAIN_CONFIG = {
  // Base Biome Fillers (Neutral)
  plain: { 
      moveCost: 1, defenseBonus: 0, isRough: false,
      color: 'bg-[#C2B280]', hover: 'hover:bg-[#B5A670]',
      palette: { base: '#d6cbb6', dark: '#c2b280', accent: '#a39264' } 
  }, // Dry Earth
  grass: { 
      moveCost: 1, defenseBonus: 0, isRough: false,
      color: 'bg-[#65a30d]', hover: 'hover:bg-[#4d7c0f]',
      palette: { base: '#84cc16', dark: '#65a30d', accent: '#3f6212' }
  }, // Lush Grass
  scrub: { 
      moveCost: 1, defenseBonus: 1, isRough: false,
      color: 'bg-[#854d0e]', hover: 'hover:bg-[#713f12]',
      palette: { base: '#a16207', dark: '#854d0e', accent: '#451a03' }
  }, // Dry Bush/Heath
  mud:   { 
      moveCost: 2, defenseBonus: 0, isRough: true,
      color: 'bg-[#43302b]', hover: 'hover:bg-[#2e211e]',
      palette: { base: '#574535', dark: '#43302b', accent: '#291d17' }
  }, // Wet Mud
  sand:  { 
      moveCost: 1, defenseBonus: 0, isRough: false,
      color: 'bg-[#fcd34d]', hover: 'hover:bg-[#fbbf24]',
      palette: { base: '#fde68a', dark: '#fcd34d', accent: '#d97706' }
  }, // Beach/Desert
  
  // Features
  forest: { 
      moveCost: 2, defenseBonus: 2, isRough: true,
      color: 'bg-[#365314]', hover: 'hover:bg-[#1a2e05]',
      palette: { base: '#4d7c0f', dark: '#365314', accent: '#14532d' }
  }, // Deep Woods
  hill:   { 
      moveCost: 2, defenseBonus: 2, isRough: false,
      color: 'bg-[#a1a1aa]', hover: 'hover:bg-[#71717a]',
      palette: { base: '#d6d3d1', dark: '#a8a29e', accent: '#57534e' }
  }, // Grey/Rocky Hills
  mountain: { 
      moveCost: 3, defenseBonus: 4, isRough: true,
      color: 'bg-[#27272a]', hover: 'hover:bg-[#18181b]',
      palette: { base: '#52525b', dark: '#27272a', accent: '#09090b' }
  }, // High Peaks
  water:  { 
      moveCost: 99, defenseBonus: 0, isRough: false,
      color: 'bg-[#3b82f6]', hover: 'hover:bg-[#2563eb]',
      palette: { base: '#60a5fa', dark: '#3b82f6', accent: '#1e40af' }
  }, // Deep Water
  village: { 
      moveCost: 1, defenseBonus: 3, isRough: true,
      color: 'bg-[#9f1239]', hover: 'hover:bg-[#881337]',
      palette: { base: '#e11d48', dark: '#9f1239', accent: '#881337' }
  }, // Red Tile Roofs
  redoubt: { 
      moveCost: 2, defenseBonus: 4, isRough: false,
      color: 'bg-[#78350f]', hover: 'hover:bg-[#451a03]',
      palette: { base: '#92400e', dark: '#78350f', accent: '#451a03' }
  }, // Earthworks
  bridge:  { 
      moveCost: 1, defenseBonus: 0, isRough: false,
      color: 'bg-[#d6d3d1]', hover: 'hover:bg-[#a8a29e]',
      palette: { base: '#e5e7eb', dark: '#d6d3d1', accent: '#9ca3af' }
  }, // Stone Bridge
  rubble:  { 
      moveCost: 1, defenseBonus: 1, isRough: true,
      color: 'bg-[#57534e]', hover: 'hover:bg-[#44403c]',
      palette: { base: '#78716c', dark: '#57534e', accent: '#292524' }
  }, // Destroyed/Breached - REDUCED COST TO 1 TO FIX MOVEMENT BUG
  wall: {
      moveCost: 99, defenseBonus: 5, isRough: false,
      color: 'bg-[#292524]', hover: 'hover:bg-[#1c1917]',
      palette: { base: '#44403c', dark: '#292524', accent: '#1c1917' }
  }, // Stone Wall (Impassable until breached)
  marsh: {
      moveCost: 3, defenseBonus: -1, isRough: true,
      color: 'bg-[#3f6212]', hover: 'hover:bg-[#365314]',
      palette: { base: '#4d7c0f', dark: '#1a2e05', accent: '#3f6212' }
  } // Dangerous ground
};

const getAbilitiesForType = (type: UnitType, faction: Faction, traits?: CommanderTrait[]): Ability[] => {
    const abilities: Ability[] = [];
    
    if (type === UnitType.INFANTRY) {
        abilities.push({
            id: 'form_line',
            name: 'Form Line',
            icon: '➖',
            description: 'Standard formation. Balanced Attack/Defense.',
            type: 'active',
            cooldown: 0,
            currentCooldown: 0
        });
        abilities.push({
            id: 'form_column',
            name: 'Form Column',
            icon: 'jj',
            description: '+1 Move, +1 Atk. Vulnerable to Artillery.',
            type: 'active',
            cooldown: 0,
            currentCooldown: 0
        });
        abilities.push({
            id: 'form_square',
            name: 'Form Square',
            icon: '⏹️',
            description: 'Defense +4 vs Cavalry. Vulnerable to Artillery. Cannot Move.',
            type: 'active',
            cooldown: 0,
            currentCooldown: 0
        });
        // NEW SIEGE ABILITY
        abilities.push({
            id: 'storm',
            name: 'Forlorn Hope',
            icon: '🪜',
            description: 'Scale walls/breaches. Move through rough terrain. Def drops to 0 next turn. Cooldown: 5.',
            type: 'active',
            cooldown: 5,
            currentCooldown: 0
        });
    }

    if (type === UnitType.SKIRMISHER) {
        abilities.push({
            id: 'snipe',
            name: 'Precise Shot',
            icon: '🎯',
            description: 'Range +1 for this turn. Cooldown: 2.',
            type: 'active',
            cooldown: 2,
            currentCooldown: 0
        });
        abilities.push({
            id: 'form_skirmish',
            name: 'Skirmish Order',
            icon: '∴',
            description: '+1 Def. -1 Atk. Vulnerable to Cavalry.',
            type: 'active',
            cooldown: 0,
            currentCooldown: 0
        });
        abilities.push({
            id: 'form_line',
            name: 'Close Order',
            icon: '➖',
            description: 'Form Line for massed fire.',
            type: 'active',
            cooldown: 0,
            currentCooldown: 0
        });
        abilities.push({
            id: 'form_square',
            name: 'Rally Square',
            icon: '⏹️',
            description: 'Emergency defense vs Cavalry.',
            type: 'active',
            cooldown: 0,
            currentCooldown: 0
        });
    }

    if (type === UnitType.CAVALRY) {
        abilities.push({
            id: 'charge',
            name: 'All-Out Charge',
            icon: '🐎',
            description: '+3 Attack this turn. Defense drops to 0 next turn. Cooldown: 3.',
            type: 'active',
            cooldown: 3,
            currentCooldown: 0
        });
    }

    if (type === UnitType.ARTILLERY) {
        abilities.push({
            id: 'canister',
            name: 'Canister Shot',
            icon: '💥',
            description: 'Massive damage at short range (Range 1-2). Cooldown: 3.',
            type: 'active',
            cooldown: 3,
            currentCooldown: 0
        });
    }

    if (type === UnitType.GENERAL) {
        // Base Rally
        let hasSpecial = false;

        if (traits?.includes('Iron Duke')) {
            hasSpecial = true;
            abilities.push({
                id: 'stand_fast',
                name: 'Stand Fast',
                icon: '🛡️',
                description: 'Allies range 3 get +3 DEF and Ignore Suppression for 1 turn. Cooldown: 5.',
                type: 'active',
                cooldown: 5,
                currentCooldown: 0
            });
        }
        
        if (traits?.includes('Daddy Hill')) {
            hasSpecial = true;
            abilities.push({
                id: 'stand_fast',
                name: 'Hold the Ridge',
                icon: '🏔️',
                description: 'Allies range 3 get +2 DEF and recover morale. Cooldown: 4.',
                type: 'active',
                cooldown: 4,
                currentCooldown: 0
            });
        }

        if (traits?.includes('Elan')) {
            hasSpecial = true;
            abilities.push({
                id: 'pas_de_charge',
                name: 'Pas de Charge',
                icon: '🥁',
                description: 'Infantry range 3 get +2 ATK, Charge Status, and form Column. Cooldown: 4.',
                type: 'active',
                cooldown: 4,
                currentCooldown: 0
            });
        }

        if (traits?.includes('Black Bob')) {
             hasSpecial = true;
             abilities.push({
                 id: 'quick_march',
                 name: 'Quick March',
                 icon: '📯',
                 description: 'Skirmishers range 3 refresh Actions (Move/Attack again). Cooldown: 4.',
                 type: 'active',
                 cooldown: 4,
                 currentCooldown: 0
             });
        }

        if (traits?.includes('Master Tactician')) {
            hasSpecial = true;
            abilities.push({
                id: 'grand_maneuver',
                name: 'Grand Maneuver',
                icon: '🎼',
                description: 'Allies range 3 get +2 Movement this turn. Cooldown: 5.',
                type: 'active',
                cooldown: 5,
                currentCooldown: 0
            });
        }

        abilities.push({
            id: 'rally',
            name: 'Rally',
            icon: '🚩',
            description: 'Heal allies range 2. Remove Disorder/Suppression. Cooldown: 3.',
            type: 'active',
            cooldown: 3,
            currentCooldown: 0
        });
    }

    if (type === UnitType.ENGINEER) {
        abilities.push({
            id: 'build_redoubt',
            name: 'Fortify',
            icon: '🏰',
            description: 'Build a Redoubt. +4 Def. Vulnerable while working. Cooldown: 3.',
            type: 'active',
            cooldown: 3,
            currentCooldown: 0
        });
        abilities.push({
            id: 'build_bridge',
            name: 'Lay Pontoon',
            icon: '🪵',
            description: 'Build bridge on adjacent water. Vulnerable while working. Cooldown: 3.',
            type: 'active',
            cooldown: 3,
            currentCooldown: 0
        });
        abilities.push({
            id: 'demolish',
            name: 'Demolish',
            icon: '💣',
            description: 'Destroy bridge (self/adjacent). Vulnerable while working. Cooldown: 3.',
            type: 'active',
            cooldown: 3,
            currentCooldown: 0
        });
    }

    return abilities;
};

const createUnit = (
  type: UnitType,
  faction: Faction,
  x: number,
  y: number,
  name: string,
  traits?: CommanderTrait[]
): Unit => {
  let stats = { hp: 12, atk: 3, def: 1, range: 1, move: 3 };
  let defaultFormation: Formation = 'line';

  switch (type) {
    case UnitType.INFANTRY:
      stats = { hp: 15, atk: 4, def: 2, range: 1, move: 3 };
      break;
    case UnitType.SKIRMISHER:
      stats = { hp: 10, atk: 5, def: 1, range: 2, move: 4 };
      defaultFormation = 'skirmish';
      break;
    case UnitType.CAVALRY:
      stats = { hp: 12, atk: 6, def: 1, range: 1, move: 5 };
      break;
    case UnitType.ARTILLERY:
      stats = { hp: 8, atk: 8, def: 0, range: 4, move: 2 };
      break;
    case UnitType.GENERAL:
      stats = { hp: 20, atk: 1, def: 3, range: 0, move: 4 };
      break;
    case UnitType.ENGINEER:
      stats = { hp: 10, atk: 2, def: 1, range: 1, move: 3 };
      break;
  }

  if (traits?.includes('Iron Duke')) { stats.def += 1; }
  if (traits?.includes('Daddy Hill')) { stats.def += 1; stats.hp += 2; }
  if (traits?.includes('Rearguard')) { stats.def += 1; }
  if (traits?.includes('Elan')) { stats.atk += 1; }

  return {
    id: `${faction}-${type}-${x}-${y}-${Math.random().toString(36).substr(2, 9)}`,
    type,
    faction,
    name,
    maxHealth: stats.hp,
    currentHealth: stats.hp,
    attack: stats.atk,
    defense: stats.def,
    range: stats.range,
    movement: stats.move,
    position: { x, y },
    hasMoved: false,
    hasAttacked: false,
    animationState: 'idle',
    formation: defaultFormation,
    abilities: getAbilitiesForType(type, faction, traits),
    traits,
    modifiers: {
        isCharging: false,
        rangeBoost: 0,
        defenseDebuff: 0,
        suppressed: false,
        defenseBonus: 0,
        attackBonus: 0,
        moveBonus: 0,
        // canScaleWalls: false (implicitly undefined is false)
    },
    consecutiveRetreats: 0
  };
};

type BiomeType = 'arid' | 'temperate' | 'muddy' | 'rocky' | 'coastal';

const generateMap = (size: number, biome: BiomeType = 'temperate'): Tile[][] => {
  const tiles: Tile[][] = [];
  let primaryTerrain: Tile['terrain'];
  let secondaryTerrain: Tile['terrain'];
  let secondaryChance: number;

  switch (biome) {
      case 'arid': primaryTerrain = 'plain'; secondaryTerrain = 'scrub'; secondaryChance = 0.3; break;
      case 'muddy': primaryTerrain = 'mud'; secondaryTerrain = 'marsh'; secondaryChance = 0.15; break;
      case 'rocky': primaryTerrain = 'plain'; secondaryTerrain = 'hill'; secondaryChance = 0.1; break;
      case 'coastal': primaryTerrain = 'sand'; secondaryTerrain = 'scrub'; secondaryChance = 0.2; break;
      case 'temperate': default: primaryTerrain = 'grass'; secondaryTerrain = 'plain'; secondaryChance = 0.2; break;
  }

  for (let y = 0; y < size; y++) {
    const row: Tile[] = [];
    for (let x = 0; x < size; x++) {
      let type: Tile['terrain'] = primaryTerrain;
      if (Math.random() < secondaryChance) type = secondaryTerrain;
      if (biome === 'rocky' && Math.random() < 0.2) type = 'scrub'; 
      row.push({ x, y, terrain: type, moveCost: TERRAIN_CONFIG[type].moveCost, defenseBonus: TERRAIN_CONFIG[type].defenseBonus, visualVariant: Math.floor(Math.random() * 4), health: undefined });
    }
    tiles.push(row);
  }
  return tiles;
};

const setTerrain = (tiles: Tile[][], x: number, y: number, type: Tile['terrain']) => {
    if (x >= 0 && x < tiles.length && y >= 0 && y < tiles.length) {
        tiles[y][x].terrain = type;
        tiles[y][x].moveCost = TERRAIN_CONFIG[type].moveCost;
        tiles[y][x].defenseBonus = TERRAIN_CONFIG[type].defenseBonus;
        tiles[y][x].visualVariant = Math.floor(Math.random() * 4); 
        tiles[y][x].health = type === 'wall' ? 20 : undefined;
    }
};

export const SCENARIOS: Scenario[] = [
  // 1. ROLICA (North of Lisbon, near coast)
  {
    id: 'rolica',
    name: 'Battle of Roliça',
    year: '1808',
    date: 'August 17, 1808',
    type: 'Battle',
    coordinates: { top: 52, left: 8 }, 
    difficulty: 'Easy',
    gridSize: 10,
    weather: 'Clear',
    description: 'Portugal, 1808. The first British engagement. Delaborde holds a steep ridge covered in scrub.',
    tacticalNotes: 'Use the gullies. Flank the ridge. The center is a death trap.',
    setup: (size) => {
        const tiles = generateMap(size, 'arid');
        for(let x=0; x<size; x++) {
            setTerrain(tiles, x, 2, 'hill');
            if (x % 3 === 0) setTerrain(tiles, x, 2, 'mountain'); 
        }
        const units: Unit[] = [
            createUnit(UnitType.GENERAL, Faction.COALITION, 5, 8, 'Sir Arthur Wellesley', ['Iron Duke']),
            createUnit(UnitType.INFANTRY, Faction.COALITION, 4, 7, '29th Foot'),
            createUnit(UnitType.INFANTRY, Faction.COALITION, 6, 7, '5th Foot'),
            createUnit(UnitType.SKIRMISHER, Faction.COALITION, 5, 6, 'Riflemen'),
            createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Gen. Delaborde', ['Master Tactician']),
            createUnit(UnitType.INFANTRY, Faction.FRANCE, 4, 2, 'French Line'),
            createUnit(UnitType.INFANTRY, Faction.FRANCE, 6, 2, 'French Line'),
            createUnit(UnitType.SKIRMISHER, Faction.FRANCE, 5, 3, 'Voltigeurs'),
        ];
        return { tiles, units };
    }
  },
  // 2. VIMEIRO (South of Rolica)
  {
      id: 'vimeiro',
      name: 'Battle of Vimeiro',
      year: '1808',
      date: 'August 21, 1808',
      type: 'Battle',
      coordinates: { top: 55, left: 8 }, 
      difficulty: 'Medium',
      gridSize: 10,
      weather: 'Clear',
      description: 'Portugal, 1808. Junot attacks the British defensive positions on Vimeiro Hill.',
      tacticalNotes: 'Use the reverse slope tactic. Let them crest the hill before firing.',
      setup: (size) => {
          const tiles = generateMap(size, 'temperate');
          // The Sea is to the West (Left)
          for(let y=0; y<size; y++) setTerrain(tiles, 0, y, 'water');
          
          for(let x=2; x<size; x++) setTerrain(tiles, x, 6, 'hill'); // British defensive ridge
          setTerrain(tiles, 5, 5, 'village'); // Vimeiro
          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 5, 6, 'Sir Arthur Wellesley', ['Iron Duke']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 3, 6, '50th Foot'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 7, 6, '43rd Foot'),
              createUnit(UnitType.ARTILLERY, Faction.COALITION, 5, 5, 'Shrapnel Bty'),
              
              createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Gen. Junot', ['Elan']),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 2, 2, 'Grenadiers'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 5, 2, 'Loison'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 8, 2, 'Kellerman'),
              createUnit(UnitType.CAVALRY, Faction.FRANCE, 5, 1, 'Chasseurs'),
          ];
          return { tiles, units };
      }
  },
  // 3. CORUNNA (Top Left, Galicia)
  {
      id: 'corunna',
      name: 'Battle of Corunna',
      year: '1809',
      date: 'January 16, 1809',
      type: 'Defense',
      coordinates: { top: 12, left: 18 }, 
      difficulty: 'Hard',
      gridSize: 10,
      weather: 'Mud',
      description: 'Galicia, 1809. Moore\'s retreat ends here. Hold while the Navy covers the embarkation.',
      tacticalNotes: 'HMS Endymion provides heavy naval gun support. Sir John Moore\'s "Rearguard" trait stiffens the line.',
      setup: (size) => {
          const tiles = generateMap(size, 'muddy');
          // The Harbor (Sea) is behind the British lines (Bottom of map in this orientation)
          for(let x=0; x<size; x++) setTerrain(tiles, x, 9, 'water');
          setTerrain(tiles, 4, 9, 'bridge'); // Pier/Docks representation
          
          setTerrain(tiles, 8, 5, 'village'); // Elvina
          setTerrain(tiles, 8, 6, 'wall'); // Garden walls
          for(let x=0; x<size; x++) setTerrain(tiles, x, 2, 'hill'); // Mero Heights (French)

          // SPECIAL UNIT: Naval Gun
          const navalGun = createUnit(UnitType.ARTILLERY, Faction.COALITION, 4, 9, 'HMS Endymion');
          navalGun.range = 7;
          navalGun.attack = 9; // High attack
          navalGun.defense = 20; // Hard to kill
          navalGun.movement = 0; // Immobile
          navalGun.maxHealth = 20;
          navalGun.currentHealth = 20;

          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 5, 7, 'Sir John Moore', ['Rearguard']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 8, 5, '42nd Black Watch'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 6, 6, '50th Foot'),
              createUnit(UnitType.SKIRMISHER, Faction.COALITION, 7, 6, 'Rifles'),
              createUnit(UnitType.CAVALRY, Faction.COALITION, 2, 7, 'Hussars'),
              navalGun, // Added Naval Support

              createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Marshal Soult', ['Master Tactician']),
              createUnit(UnitType.ARTILLERY, Faction.FRANCE, 6, 2, 'Heavy Guns'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 8, 3, 'Mermet'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 5, 3, 'Merle'),
              createUnit(UnitType.CAVALRY, Faction.FRANCE, 2, 2, 'Dragoons'),
          ];
          return { tiles, units };
      }
  },
  // 4. OPORTO (North Portugal)
  {
      id: 'oporto',
      name: 'Second Battle of Porto',
      year: '1809',
      date: 'May 12, 1809',
      type: 'Battle',
      coordinates: { top: 28, left: 12 }, 
      difficulty: 'Medium',
      gridSize: 10,
      weather: 'Clear',
      description: 'Portugal, 1809. A surprise crossing of the Douro river.',
      tacticalNotes: 'Secure the Seminary building across the river. Use wine barges (imagined) to cross.',
      setup: (size) => {
          const tiles = generateMap(size, 'temperate');
          for(let x=0; x<size; x++) setTerrain(tiles, x, 5, 'water'); // The Douro
          setTerrain(tiles, 5, 5, 'bridge'); // Broken bridge or barge crossing point
          setTerrain(tiles, 7, 2, 'redoubt'); // The Seminary
          setTerrain(tiles, 8, 2, 'wall');

          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 5, 8, 'Sir Arthur Wellesley', ['Iron Duke']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 5, 6, 'Buffs'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 7, 6, '29th Foot'),
              createUnit(UnitType.ARTILLERY, Faction.COALITION, 4, 9, 'Riverside Guns'),

              createUnit(UnitType.GENERAL, Faction.FRANCE, 2, 2, 'Marshal Soult', []),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 7, 1, 'Foy'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 6, 3, 'French Guard'),
          ];
          return { tiles, units };
      }
  },
  // 5. TALAVERA (Central Spain)
  {
    id: 'talavera',
    name: 'Battle of Talavera',
    year: '1809',
    date: 'July 27, 1809',
    type: 'Battle',
    coordinates: { top: 50, left: 38 }, 
    difficulty: 'Medium',
    gridSize: 10,
    weather: 'Scorching Heat',
    description: 'Central Spain, 1809. A bloody stalemate in the summer heat.',
    tacticalNotes: 'Hold the Medellin Hill on the left. The center is covered by olive groves.',
    setup: (size) => {
        const tiles = generateMap(size, 'arid');
        setTerrain(tiles, 1, 4, 'mountain'); // Medellin
        setTerrain(tiles, 2, 4, 'hill'); 
        setTerrain(tiles, 8, 4, 'village'); // Talavera
        setTerrain(tiles, 5, 5, 'scrub'); // Olive Groves
        setTerrain(tiles, 6, 5, 'scrub'); 

        const units: Unit[] = [
            createUnit(UnitType.GENERAL, Faction.COALITION, 2, 5, 'Sir Arthur Wellesley', ['Iron Duke']),
            createUnit(UnitType.GENERAL, Faction.COALITION, 8, 5, 'Gen. Cuesta', []),
            createUnit(UnitType.INFANTRY, Faction.COALITION, 2, 4, 'Hill\'s Div', ['Daddy Hill']),
            createUnit(UnitType.ARTILLERY, Faction.COALITION, 2, 3, 'Ridge Battery'),
            createUnit(UnitType.INFANTRY, Faction.COALITION, 5, 4, 'Guards'),

            createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Marshal Victor', ['Elan']),
            createUnit(UnitType.INFANTRY, Faction.FRANCE, 2, 2, 'Ruffin'),
            createUnit(UnitType.INFANTRY, Faction.FRANCE, 5, 2, 'Lapisse'),
            createUnit(UnitType.ARTILLERY, Faction.FRANCE, 4, 1, 'Grand Battery'),
            createUnit(UnitType.CAVALRY, Faction.FRANCE, 8, 2, 'Dragoons'),
        ];
        return { tiles, units };
    }
  },
  // 6. BUSSACO (North of Lisbon)
  {
      id: 'bussaco',
      name: 'Battle of Bussaco',
      year: '1810',
      date: 'September 27, 1810',
      type: 'Defense',
      coordinates: { top: 38, left: 14 }, 
      difficulty: 'Easy',
      gridSize: 10,
      weather: 'Fog',
      description: 'Portugal, 1810. Masséna attacks a formidable ridge line.',
      tacticalNotes: 'The ridge is steep. Units on it get range and defense bonuses.',
      setup: (size) => {
          const tiles = generateMap(size, 'rocky');
          for(let x=0; x<size; x++) {
              setTerrain(tiles, x, 5, 'mountain'); 
              setTerrain(tiles, x, 6, 'hill');
          }
          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 5, 6, 'Viscount Wellington', ['Iron Duke']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 3, 5, 'Light Division', ['Black Bob']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 7, 5, 'Picton'),
              createUnit(UnitType.ARTILLERY, Faction.COALITION, 5, 5, 'Ridge Guns'),

              createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Marshal Masséna', ['Master Tactician']),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 3, 2, 'Ney'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 7, 2, 'Reynier'),
              createUnit(UnitType.SKIRMISHER, Faction.FRANCE, 5, 3, 'Tirailleurs'),
          ];
          return { tiles, units };
      }
  },
  // 7. TORRES VEDRAS (Just North of Lisbon)
  {
      id: 'torres_vedras',
      name: 'Lines of Torres Vedras',
      year: '1810',
      date: 'November 1810',
      type: 'Defense',
      coordinates: { top: 58, left: 8 }, 
      difficulty: 'Medium',
      gridSize: 10,
      weather: 'Rain',
      description: 'Portugal, 1810. The ultimate defensive line. Masséna starves before the walls.',
      tacticalNotes: 'You have strong redoubts. Do not sally out unless necessary.',
      setup: (size) => {
          const tiles = generateMap(size, 'temperate');
          for(let x=0; x<size; x++) {
              if (x % 2 === 0) setTerrain(tiles, x, 5, 'redoubt');
              else setTerrain(tiles, x, 5, 'wall');
          }
          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 5, 7, 'Viscount Wellington', ['Iron Duke']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 2, 6, 'Portuguese Line'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 8, 6, 'British Line'),
              createUnit(UnitType.ARTILLERY, Faction.COALITION, 4, 5, 'Fort Guns'),
              createUnit(UnitType.ARTILLERY, Faction.COALITION, 6, 5, 'Fort Guns'),

              createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Marshal Masséna', []),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 2, 2, 'Starving French'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 8, 2, 'Junot'),
              createUnit(UnitType.CAVALRY, Faction.FRANCE, 5, 2, 'Scavengers'),
          ];
          return { tiles, units };
      }
  },
  // 8. FUENTES DE ONORO (Border)
  {
      id: 'fuentes',
      name: 'Battle of Fuentes de Oñoro',
      year: '1811',
      date: 'May 3, 1811',
      type: 'Battle',
      coordinates: { top: 38, left: 22 }, 
      difficulty: 'Hard',
      gridSize: 10,
      weather: 'Clear',
      description: 'Spanish Border, 1811. Vicious street fighting and a threatened flank.',
      tacticalNotes: 'Hold the village. Protect your right flank from French cavalry.',
      setup: (size) => {
          const tiles = generateMap(size, 'temperate');
          setTerrain(tiles, 3, 5, 'village'); // The Village
          setTerrain(tiles, 4, 5, 'village');
          setTerrain(tiles, 3, 4, 'wall');
          setTerrain(tiles, 4, 4, 'wall');
          setTerrain(tiles, 2, 5, 'water'); // Stream

          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 6, 6, 'Viscount Wellington', ['Iron Duke']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 3, 5, '71st Highlanders'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 4, 5, '79th Cameron'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 8, 7, '7th Div (Weak)'),
              createUnit(UnitType.CAVALRY, Faction.COALITION, 7, 7, 'Light Dragoons'),

              createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Marshal Masséna', ['Elan']),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 3, 3, 'Ferey'),
              createUnit(UnitType.ARTILLERY, Faction.FRANCE, 5, 2, 'Horse Arty'),
              createUnit(UnitType.CAVALRY, Faction.FRANCE, 8, 3, 'Montbrun'),
              createUnit(UnitType.CAVALRY, Faction.FRANCE, 9, 3, 'Guard Cavalry'),
          ];
          return { tiles, units };
      }
  },
  // 9. ALBUERA (South Border)
  {
      id: 'albuera',
      name: 'Battle of Albuera',
      year: '1811',
      date: 'May 16, 1811',
      type: 'Battle',
      coordinates: { top: 65, left: 22 }, 
      difficulty: 'Hard',
      gridSize: 10,
      weather: 'Rain',
      description: 'Spain, 1811. The bloodiest battle. Beresford faces Soult.',
      tacticalNotes: 'The weather makes muskets unreliable. Rely on the bayonet.',
      setup: (size) => {
          const tiles = generateMap(size, 'temperate');
          // Albuera River and Bridge
          for(let y=0; y<size; y++) setTerrain(tiles, 2, y, 'water');
          setTerrain(tiles, 2, 5, 'bridge');
          
          setTerrain(tiles, 5, 5, 'hill'); // The fatal hill
          setTerrain(tiles, 6, 5, 'hill');

          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 4, 7, 'Marshal Beresford', []),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 5, 5, 'Colborne'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 6, 6, 'Houghton'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 2, 6, 'Spaniards'),
              createUnit(UnitType.CAVALRY, Faction.COALITION, 8, 7, 'Lumley'),

              createUnit(UnitType.GENERAL, Faction.FRANCE, 6, 1, 'Marshal Soult', ['Master Tactician']),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 6, 3, 'Girard'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 5, 3, 'Gazon'),
              createUnit(UnitType.CAVALRY, Faction.FRANCE, 8, 3, 'Vistula Lancers'),
              createUnit(UnitType.ARTILLERY, Faction.FRANCE, 4, 2, 'French Guns'),
          ];
          return { tiles, units };
      }
  },
  // 9.5 ARROYO DOS MOLINOS (Hill's Raid)
  {
      id: 'arroyo_molinos',
      name: 'Raid on Arroyo dos Molinos',
      year: '1811',
      date: 'October 28, 1811',
      type: 'Skirmish',
      coordinates: { top: 60, left: 28 }, 
      difficulty: 'Easy',
      gridSize: 10,
      weather: 'Rain',
      description: 'Extremadura, 1811. Hill catches Girard\'s division by surprise in a storm.',
      tacticalNotes: 'The French are disorganized. Strike quickly before they can form up. The rain masks your approach.',
      setup: (size) => {
          const tiles = generateMap(size, 'temperate');
          setTerrain(tiles, 5, 3, 'village'); 
          setTerrain(tiles, 6, 3, 'village');
          setTerrain(tiles, 8, 3, 'hill'); // Escape route blocking pos

          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 5, 7, 'Gen. Rowland Hill', ['Daddy Hill']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 4, 6, '71st Foot'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 6, 6, '92nd Gordons'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 8, 5, 'Portuguese'),
              createUnit(UnitType.CAVALRY, Faction.COALITION, 2, 6, '13th Lt Dragoons'),

              createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 2, 'Gen. Girard', []),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 4, 2, 'Surprised French'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 6, 2, 'Surprised French'),
              createUnit(UnitType.CAVALRY, Faction.FRANCE, 5, 1, 'French Dragoons'),
          ];
          return { tiles, units };
      }
  },
  // 10. CIUDAD RODRIGO (Border, North)
  {
      id: 'ciudad_rodrigo',
      name: 'Siege of Ciudad Rodrigo',
      year: '1812',
      date: 'January 19, 1812',
      type: 'Siege',
      coordinates: { top: 35, left: 22 }, 
      difficulty: 'Medium',
      gridSize: 10,
      weather: 'Clear',
      description: 'Border Fortress, 1812. A swift siege to open the northern corridor.',
      tacticalNotes: 'Breach the walls with artillery, then storm with the Light Division.',
      setup: (size) => {
          const tiles = generateMap(size, 'arid');
          for(let x=2; x<8; x++) setTerrain(tiles, x, 3, 'wall'); // Fortress Wall
          setTerrain(tiles, 4, 2, 'village');
          setTerrain(tiles, 5, 2, 'village');

          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 5, 8, 'Viscount Wellington', ['Iron Duke']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 4, 6, 'Light Division', ['Black Bob']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 6, 6, 'Pack'),
              createUnit(UnitType.ARTILLERY, Faction.COALITION, 3, 8, 'Siege Train'),
              createUnit(UnitType.ARTILLERY, Faction.COALITION, 7, 8, 'Siege Train'),
              createUnit(UnitType.ENGINEER, Faction.COALITION, 5, 7, 'Sappers'),

              createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Gen. Barrié', []),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 4, 3, 'Garrison'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 5, 3, 'Garrison'),
              createUnit(UnitType.ARTILLERY, Faction.FRANCE, 6, 2, 'Wall Guns'),
          ];
          return { tiles, units };
      }
  },
  // 11. BADAJOZ (Border, South)
  {
    id: 'badajoz',
    name: 'Storming of Badajoz',
    year: '1812',
    date: 'April 6, 1812',
    type: 'Siege',
    coordinates: { top: 62, left: 22 }, 
    difficulty: 'Hard',
    gridSize: 10,
    weather: 'Rain',
    description: 'Border Fortress, 1812. The bloodiest assault of the war.',
    tacticalNotes: 'Use artillery to breach the walls. Walls are impassable until breached (turned to rubble).',
    setup: (size) => {
      const tiles = generateMap(size, 'rocky');
      for(let x=0; x<size; x++) {
          if (x !== 0 && x !== 9) setTerrain(tiles, x, 3, 'wall'); 
          else setTerrain(tiles, x, 3, 'water'); // Moat/River at edges
      }
      setTerrain(tiles, 5, 3, 'wall'); 
      setTerrain(tiles, 6, 3, 'wall'); 
      setTerrain(tiles, 8, 2, 'village'); // Castle
      setTerrain(tiles, 9, 2, 'village'); // Castle

      const units: Unit[] = [
        createUnit(UnitType.GENERAL, Faction.COALITION, 5, 8, 'Earl of Wellington', ['Iron Duke']),
        createUnit(UnitType.INFANTRY, Faction.COALITION, 5, 6, 'Light Division'),
        createUnit(UnitType.ENGINEER, Faction.COALITION, 5, 5, 'Royal Engineers'),
        createUnit(UnitType.INFANTRY, Faction.COALITION, 8, 7, 'Picton\'s 3rd', ['Black Bob']),
        createUnit(UnitType.ARTILLERY, Faction.COALITION, 5, 9, 'Siege Guns'),
        createUnit(UnitType.ARTILLERY, Faction.COALITION, 6, 9, 'Heavy Guns'),

        createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Gen. Philippon'),
        createUnit(UnitType.INFANTRY, Faction.FRANCE, 5, 2, 'Breach Guard'),
        createUnit(UnitType.SKIRMISHER, Faction.FRANCE, 8, 3, 'Castle Def'),
        createUnit(UnitType.ENGINEER, Faction.FRANCE, 6, 2, 'French Sappers'),
      ];
      return { tiles, units };
    }
  },
  // 12. SALAMANCA (West-Central Spain)
  {
    id: 'salamanca',
    name: 'Battle of Salamanca',
    year: '1812',
    date: 'July 22, 1812',
    type: 'Battle',
    coordinates: { top: 32, left: 30 }, 
    difficulty: 'Hard',
    gridSize: 10,
    weather: 'Clear',
    description: 'Spain, 1812. Dry heat and dust. The French overextend.',
    tacticalNotes: 'Marmont thinks we are retreating. Strike the gap between the Arapiles.',
    setup: (size) => {
      const tiles = generateMap(size, 'arid');
      setTerrain(tiles, 4, 4, 'mountain'); // Lesser Arapile (Coalition)
      setTerrain(tiles, 6, 4, 'mountain'); // Greater Arapile (French)
      
      const units: Unit[] = [
        createUnit(UnitType.GENERAL, Faction.COALITION, 3, 5, 'Earl of Wellington', ['Iron Duke']),
        createUnit(UnitType.INFANTRY, Faction.COALITION, 1, 6, 'Pakenham\'s 3rd'), // Flanking force
        createUnit(UnitType.CAVALRY, Faction.COALITION, 2, 5, 'Le Marchant'),
        createUnit(UnitType.INFANTRY, Faction.COALITION, 4, 3, 'Connaught Rangers'), 

        createUnit(UnitType.GENERAL, Faction.FRANCE, 7, 4, 'Marshal Marmont', ['Master Tactician']),
        createUnit(UnitType.INFANTRY, Faction.FRANCE, 1, 3, 'Thomières'), 
        createUnit(UnitType.INFANTRY, Faction.FRANCE, 6, 3, 'Bonnet'),
        createUnit(UnitType.CAVALRY, Faction.FRANCE, 7, 3, 'Curto'),
      ];
      return { tiles, units };
    }
  },
  // 13. VITORIA (North Spain)
  {
    id: 'vitoria',
    name: 'Battle of Vitoria',
    year: '1813',
    date: 'June 21, 1813',
    type: 'Battle',
    coordinates: { top: 15, left: 55 }, 
    difficulty: 'Hard',
    gridSize: 10,
    weather: 'Clear',
    description: 'North Spain, 1813. Rolling green hills and the Zadorra river.',
    tacticalNotes: 'Seize the bridges. Cut off the road to France.',
    setup: (size) => {
      const tiles = generateMap(size, 'temperate');
      for(let x=0; x<size; x++) setTerrain(tiles, x, 5, 'water');
      setTerrain(tiles, 2, 5, 'bridge'); // Nanclares
      setTerrain(tiles, 5, 5, 'bridge'); // Trespuentes
      setTerrain(tiles, 9, 2, 'village'); // Vitoria City

      const units: Unit[] = [
        createUnit(UnitType.GENERAL, Faction.COALITION, 4, 3, 'Marquess of Wellington', ['Iron Duke']),
        createUnit(UnitType.INFANTRY, Faction.COALITION, 5, 3, 'Light Division'),
        createUnit(UnitType.SKIRMISHER, Faction.COALITION, 5, 4, '95th Rifles'),
        createUnit(UnitType.CAVALRY, Faction.COALITION, 4, 2, 'Household Bde'),
        createUnit(UnitType.INFANTRY, Faction.COALITION, 8, 3, 'Graham'), 

        createUnit(UnitType.GENERAL, Faction.FRANCE, 6, 7, 'King Joseph', ['Looter']),
        createUnit(UnitType.INFANTRY, Faction.FRANCE, 5, 6, 'Gazan'),
        createUnit(UnitType.ARTILLERY, Faction.FRANCE, 6, 6, 'Grand Battery'),
        createUnit(UnitType.INFANTRY, Faction.FRANCE, 8, 6, 'Reille'),
      ];
      return { tiles, units };
    }
  },
  // 14. PYRENEES (NE Border)
  {
      id: 'pyrenees',
      name: 'Battle of the Pyrenees',
      year: '1813',
      date: 'July 25, 1813',
      type: 'Battle',
      coordinates: { top: 12, left: 65 }, 
      difficulty: 'Hard',
      gridSize: 10,
      weather: 'Fog',
      description: 'The Border, 1813. Soult counter-attacks through the mountain passes.',
      tacticalNotes: 'The terrain is brutal. Use the peaks for defense.',
      setup: (size) => {
          const tiles = generateMap(size, 'rocky');
          for(let x=0; x<size; x++) setTerrain(tiles, x, 4, 'mountain'); // The Ridge
          setTerrain(tiles, 5, 4, 'plain'); // The Pass
          
          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 5, 6, 'Marquess of Wellington', ['Iron Duke']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 2, 5, '4th Division'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 8, 5, '6th Division'),
              createUnit(UnitType.SKIRMISHER, Faction.COALITION, 5, 5, 'Cazadores'),

              createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Marshal Soult', ['Elan']),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 4, 2, 'D\'Erlon'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 6, 2, 'Reille'),
              createUnit(UnitType.SKIRMISHER, Faction.FRANCE, 5, 3, 'Mountain Troops'),
          ];
          return { tiles, units };
      }
  },
  // 15. NIVELLE (South France, near coast)
  {
    id: 'nivelle',
    name: 'Battle of Nivelle',
    year: '1813',
    date: 'November 10, 1813',
    type: 'Battle',
    coordinates: { top: 10, left: 70 }, 
    difficulty: 'Medium',
    gridSize: 10,
    weather: 'Fog',
    description: 'France, 1813. Breaking the fortified French line into their homeland.',
    tacticalNotes: 'Redoubts guard the passes. Engineers are essential.',
    setup: (size) => {
      const tiles = generateMap(size, 'rocky');
      // River Nivelle
      for(let x=0; x<size; x++) setTerrain(tiles, x, 5, 'water');
      setTerrain(tiles, 5, 5, 'bridge');

      setTerrain(tiles, 2, 3, 'mountain');
      setTerrain(tiles, 3, 3, 'mountain');
      setTerrain(tiles, 6, 2, 'redoubt'); // Lesser Rhune
      setTerrain(tiles, 7, 2, 'redoubt');

      const units: Unit[] = [
        createUnit(UnitType.GENERAL, Faction.COALITION, 5, 8, 'Marquess of Wellington', ['Iron Duke']),
        createUnit(UnitType.INFANTRY, Faction.COALITION, 3, 7, '52nd Light'),
        createUnit(UnitType.ENGINEER, Faction.COALITION, 4, 7, 'Royal Engineers'),
        createUnit(UnitType.ARTILLERY, Faction.COALITION, 5, 8, 'Mountain Guns'),

        createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Marshal Soult', ['Master Tactician']),
        createUnit(UnitType.INFANTRY, Faction.FRANCE, 3, 3, 'Clausel'),
        createUnit(UnitType.ARTILLERY, Faction.FRANCE, 6, 2, 'Fixed Battery'),
      ];
      return { tiles, units };
    }
  },
  // 15.5 ST PIERRE (Hill's Battle)
  {
      id: 'st_pierre',
      name: 'Battle of St. Pierre',
      year: '1813',
      date: 'December 13, 1813',
      type: 'Defense',
      coordinates: { top: 9, left: 72 }, 
      difficulty: 'Hard',
      gridSize: 10,
      weather: 'Rain',
      description: 'Near Bayonne, 1813. Cut off by the Nive, Hill faces Soult\'s whole army alone.',
      tacticalNotes: 'You are outnumbered 2 to 1. Hold the center ridge. Reinforcements are hours away.',
      setup: (size) => {
          const tiles = generateMap(size, 'muddy');
          // Central Ridge position
          setTerrain(tiles, 4, 5, 'hill'); 
          setTerrain(tiles, 5, 5, 'hill');
          setTerrain(tiles, 6, 5, 'hill');
          
          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 5, 6, 'Sir Rowland Hill', ['Daddy Hill']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 4, 5, '92nd Gordons'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 6, 5, '50th Foot'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 2, 6, 'Portuguese'),
              createUnit(UnitType.ARTILLERY, Faction.COALITION, 5, 7, 'Ross\'s Guns'),

              createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Marshal Soult', ['Elan']),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 2, 2, 'D\'Erlon'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 4, 2, 'Foy'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 6, 2, 'Darricau'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 8, 2, 'Sparre'),
              createUnit(UnitType.ARTILLERY, Faction.FRANCE, 5, 0, 'Massed Guns'),
          ];
          return { tiles, units };
      }
  },
  // 16. ORTHEZ (South France)
  {
      id: 'orthez',
      name: 'Battle of Orthez',
      year: '1814',
      date: 'February 27, 1814',
      type: 'Battle',
      coordinates: { top: 8, left: 75 }, 
      difficulty: 'Medium',
      gridSize: 10,
      weather: 'Clear',
      description: 'France, 1814. Soult stands on a ridge in southern France.',
      tacticalNotes: 'The enemy is well positioned. Turning the flank is risky but necessary.',
      setup: (size) => {
          const tiles = generateMap(size, 'temperate');
          // Gave de Pau
          for(let y=0; y<size; y++) setTerrain(tiles, 8, y, 'water');
          setTerrain(tiles, 8, 5, 'bridge');

          for(let x=2; x<9; x++) setTerrain(tiles, x, 3, 'hill'); // The Ridge
          
          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 4, 7, 'Field Marshal Wellington', ['Iron Duke']),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 3, 6, 'Beresford'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 5, 6, 'Picton'),
              createUnit(UnitType.CAVALRY, Faction.COALITION, 7, 7, 'Cotton'),

              createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 2, 'Marshal Soult', []),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 4, 3, 'Reille'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 6, 3, 'D\'Erlon'),
              createUnit(UnitType.ARTILLERY, Faction.FRANCE, 5, 3, 'French Guns'),
          ];
          return { tiles, units };
      }
  },
  // 17. TOULOUSE (Deep South France)
  {
    id: 'toulouse',
    name: 'Battle of Toulouse',
    year: '1814',
    date: 'April 10, 1814',
    type: 'Battle',
    coordinates: { top: 12, left: 85 }, 
    difficulty: 'Hard',
    gridSize: 10,
    weather: 'Clear',
    description: 'Southern France, 1814. The last battle of the Peninsular War.',
    tacticalNotes: 'Cross the canal bridges under fire. Storm the Calvinet Ridge.',
    setup: (size) => {
      const tiles = generateMap(size, 'temperate');
      for(let y=0; y<size; y++) setTerrain(tiles, 3, y, 'water');
      setTerrain(tiles, 3, 5, 'bridge');
      setTerrain(tiles, 7, 2, 'hill');
      setTerrain(tiles, 7, 3, 'redoubt');
      setTerrain(tiles, 7, 4, 'hill');

      const units: Unit[] = [
        createUnit(UnitType.GENERAL, Faction.COALITION, 8, 8, 'Field Marshal Wellington', ['Iron Duke']),
        createUnit(UnitType.INFANTRY, Faction.COALITION, 8, 6, 'Beresford'),
        createUnit(UnitType.ENGINEER, Faction.COALITION, 6, 7, 'Royal Engineers'),
        createUnit(UnitType.ARTILLERY, Faction.COALITION, 9, 7, 'Rocket Troop'),

        createUnit(UnitType.GENERAL, Faction.FRANCE, 2, 4, 'Marshal Soult', ['Elan']),
        createUnit(UnitType.INFANTRY, Faction.FRANCE, 6, 3, 'Harispe'),
        createUnit(UnitType.ARTILLERY, Faction.FRANCE, 7, 3, 'Redoubt Guns'),
      ];
      return { tiles, units };
    }
  },
  // 18. QUATRE BRAS (Belgium Inset)
  {
      id: 'quatre_bras',
      name: 'Battle of Quatre Bras',
      year: '1815',
      date: 'June 16, 1815',
      type: 'Battle',
      coordinates: { top: 15, left: 92 }, 
      difficulty: 'Hard',
      gridSize: 10,
      weather: 'Clear',
      description: 'Belgium, 1815. Ney tries to seize the crossroads before Waterloo.',
      tacticalNotes: 'The woods are dangerous. Hold the crossroads until reinforcements arrive.',
      setup: (size) => {
          const tiles = generateMap(size, 'temperate');
          setTerrain(tiles, 5, 5, 'plain'); // Crossroads
          setTerrain(tiles, 8, 6, 'forest'); // Bossu Wood
          setTerrain(tiles, 9, 6, 'forest');
          setTerrain(tiles, 2, 4, 'village'); // Gemioncourt

          const units: Unit[] = [
              createUnit(UnitType.GENERAL, Faction.COALITION, 5, 5, 'Prince of Orange', []),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 4, 5, 'Highlanders'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 6, 5, 'Dutch-Belgians'),
              createUnit(UnitType.INFANTRY, Faction.COALITION, 9, 7, 'Guards (Arriving)'),

              createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Marshal Ney', ['Elan']),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 4, 3, 'Reille'),
              createUnit(UnitType.INFANTRY, Faction.FRANCE, 6, 3, 'Bachelu'),
              createUnit(UnitType.CAVALRY, Faction.FRANCE, 5, 2, 'Lancers'),
          ];
          return { tiles, units };
      }
  },
  // 19. WATERLOO (Belgium Inset)
  {
    id: 'waterloo',
    name: 'Battle of Waterloo',
    year: '1815',
    date: 'June 18, 1815',
    type: 'Battle',
    coordinates: { top: 10, left: 94 }, 
    difficulty: 'Hard',
    gridSize: 10,
    weather: 'Mud',
    description: 'Belgium, 1815. The final confrontation. Hold until night or the Prussians come.',
    tacticalNotes: 'Defend Hougoumont (Wall) and La Haye Sainte (Village). Mud slows movement significantly.',
    setup: (size) => {
      const tiles = generateMap(size, 'muddy');
      setTerrain(tiles, 2, 5, 'wall'); // Hougoumont
      setTerrain(tiles, 2, 6, 'wall'); 
      setTerrain(tiles, 5, 4, 'village'); // La Haye Sainte
      setTerrain(tiles, 8, 5, 'village'); // Papelotte
      
      // The Ridge
      for(let x=0; x<size; x++) setTerrain(tiles, x, 7, 'hill');

      const units: Unit[] = [
        createUnit(UnitType.GENERAL, Faction.COALITION, 5, 7, 'Duke of Wellington', ['Iron Duke']),
        createUnit(UnitType.INFANTRY, Faction.COALITION, 2, 6, 'Guards (Hougoumont)'),
        createUnit(UnitType.SKIRMISHER, Faction.COALITION, 5, 4, '95th (La Haye)'),
        createUnit(UnitType.INFANTRY, Faction.COALITION, 6, 7, 'Picton'),
        createUnit(UnitType.CAVALRY, Faction.COALITION, 4, 8, 'Scots Greys'),
        createUnit(UnitType.ARTILLERY, Faction.COALITION, 3, 7, 'RA'),
        createUnit(UnitType.ARTILLERY, Faction.COALITION, 7, 7, 'KGL Arty'),

        createUnit(UnitType.GENERAL, Faction.FRANCE, 5, 1, 'Napoleon', ['Master Tactician']),
        createUnit(UnitType.INFANTRY, Faction.FRANCE, 2, 2, 'Reille'),
        createUnit(UnitType.INFANTRY, Faction.FRANCE, 6, 2, 'D\'Erlon'),
        createUnit(UnitType.CAVALRY, Faction.FRANCE, 4, 2, 'Ney\'s Cavalry'),
        createUnit(UnitType.ARTILLERY, Faction.FRANCE, 5, 0, 'Grand Battery'),
        createUnit(UnitType.INFANTRY, Faction.FRANCE, 5, 1, 'Old Guard'),
        createUnit(UnitType.ENGINEER, Faction.FRANCE, 3, 2, 'Sappers'),
      ];
      return { tiles, units };
    }
  }
];
