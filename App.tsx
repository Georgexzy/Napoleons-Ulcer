
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Faction, GameState, Position, Unit, UnitType, BattleLog, Scenario, Projectile, BattleEvent, Tile, BattleStatistics, VisualEffect, Formation } from './types';
import { SCENARIOS, GRID_SIZE, TERRAIN_CONFIG } from './constants';
import { Battlefield } from './components/Battlefield';
import { UnitIcon } from './components/UnitIcon';
import { CampaignMap } from './components/CampaignMap';
import { StartScreen } from './components/StartScreen';
import { SettingsModal } from './components/SettingsModal';
import { Dispatch } from './components/Dispatch'; 
import { getTacticalAdvice, getHistoricalContext } from './services/geminiService';
import { playSfx, setVolumes, startMusic } from './services/soundService';

// --- LOGIC HELPERS (Optimized outside component) ---

const getDistance = (u1: Position, u2: Position) => Math.abs(u1.x - u2.x) + Math.abs(u1.y - u2.y);

const calculateValidMoves = (unit: Unit, tiles: GameState['tiles'], units: Unit[], weather: string): Position[] => {
    if (unit.hasMoved) return [];
    if (unit.formation === 'square' || unit.formation === 'cover') return []; // Cannot move in Square or Cover
    if (unit.modifiers.suppressed) return []; // Suppressed units cannot move
    
    const moves: Position[] = [];
    const visited = new Set<string>();
    const queue: {x: number, y: number, cost: number}[] = [{ x: unit.position.x, y: unit.position.y, cost: 0 }];

    let maxMovement = unit.movement + (unit.modifiers.moveBonus || 0); // Include Move Bonus
    if (unit.formation === 'column') maxMovement += 1; 
    
    // Weather Penalty
    if (weather === 'Mud' || weather === 'Rain') maxMovement -= 1;

    const gridSize = tiles.length;

    while (queue.length > 0) {
      const current = queue.shift()!;
      const directions = [[0, 1], [0, -1], [1, 0], [-1, 0]];
      
      for (const [dx, dy] of directions) {
        const nx = current.x + dx;
        const ny = current.y + dy;
        const key = `${nx},${ny}`;

        if (nx >= 0 && nx < gridSize && ny >= 0 && ny < gridSize && !visited.has(key)) {
          const tile = tiles[ny][nx];
          const unitAtTile = units.find(u => u.position.x === nx && u.position.y === ny && u.currentHealth > 0);
          
          if (unitAtTile && unitAtTile.faction !== unit.faction) continue; 
          
          let moveCost = tile.moveCost;
          
          // Ability: Forlorn Hope / Storm (Ignore Wall cost, treat as 3)
          // We use 'isCharging' here as a proxy for the 'storm' ability buff from executeAbilityEffect
          if (tile.terrain === 'wall' && unit.modifiers.isCharging && unit.type === UnitType.INFANTRY) {
              moveCost = 3;
          }

          // Zone of Control (ZOC) - DO NOT APPLY IF TARGET IS RUBBLE (Breach storming logic)
          // Also ignore ZOC if unit is storming (charging infantry)
          if (unit.type !== UnitType.SKIRMISHER && tile.terrain !== 'rubble' && tile.terrain !== 'wall' && !unit.modifiers.isCharging) {
               const adjacentToEnemy = units.some(u => 
                   u.faction !== unit.faction && 
                   u.currentHealth > 0 &&
                   Math.abs(u.position.x - nx) + Math.abs(u.position.y - ny) === 1
               );
               if (adjacentToEnemy) moveCost += 2;
          }

          const terrainConfig = TERRAIN_CONFIG[tile.terrain];

          // Heavy Units moving into Rough Terrain must stop (Tactical Disorder)
          // Exception: Skirmishers or Generals or Storming
          if (terrainConfig.isRough && 
              unit.type !== UnitType.SKIRMISHER && 
              unit.type !== UnitType.GENERAL &&
              unit.formation !== 'skirmish' &&
              !unit.modifiers.isCharging) { // If charging/storming, ignore rough terrain stop
               // Cost becomes remaining movement, effectively ending move
               moveCost = Math.max(moveCost, maxMovement - current.cost);
          }

          // Cavalry/Arty Specific Obstacles
          if ((unit.type === UnitType.CAVALRY || unit.type === UnitType.ARTILLERY) && 
              (tile.terrain === 'mountain' || tile.terrain === 'wall')) {
              moveCost = 99; 
          }
          // Walls block regular movement unless storming
          if (tile.terrain === 'wall' && !unit.modifiers.isCharging) {
              moveCost = 99;
          }

          if (moveCost > 20) continue; 

          const newCost = current.cost + moveCost;

          if (newCost <= maxMovement) {
            visited.add(key);
            if (!unitAtTile) {
              moves.push({ x: nx, y: ny });
            }
            queue.push({ x: nx, y: ny, cost: newCost });
          }
        }
      }
    }
    return moves;
};

const calculateValidTargets = (unit: Unit, units: Unit[], tiles: GameState['tiles']): Position[] => {
    if (unit.hasAttacked) return [];
    if (unit.type === UnitType.GENERAL) return []; 
    
    const targets: Position[] = [];
    let effectiveRange = unit.range + unit.modifiers.rangeBoost;

    // Hill Bonus logic
    const standingTile = tiles[unit.position.y][unit.position.x];
    if (unit.type === UnitType.ARTILLERY && ['hill', 'mountain', 'redoubt'].includes(standingTile.terrain)) {
        effectiveRange += 1;
    }
    
    // 1. Unit Targets
    units.forEach(target => {
      if (target.faction !== unit.faction && target.currentHealth > 0) {
        const dist = getDistance(target.position, unit.position);
        if (dist <= effectiveRange) {
          targets.push(target.position);
        }
      }
    });

    // 2. Wall Targets (Siege)
    if (unit.type === UnitType.ARTILLERY || unit.type === UnitType.ENGINEER) {
        const gridSize = tiles.length;
        for(let y=0; y<gridSize; y++) {
            for(let x=0; x<gridSize; x++) {
                if (tiles[y][x].terrain === 'wall') {
                    const dist = getDistance({x,y}, unit.position);
                    if (dist <= effectiveRange) {
                        targets.push({x,y});
                    }
                }
            }
        }
    }

    return targets;
};

const findNextStep = (start: Position, target: Position, units: Unit[], tiles: Tile[][]): Position | null => {
    const validDestinations: Position[] = [];
    const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
    const gridSize = tiles.length; 
    
    const isAdjacent = Math.abs(start.x - target.x) + Math.abs(start.y - target.y) === 1;
    if (isAdjacent) return null; 

    for (const [dx, dy] of dirs) {
        const nx = target.x + dx;
        const ny = target.y + dy;
        if (nx >= 0 && nx < gridSize && ny >= 0 && ny < gridSize) {
            const tile = tiles[ny][nx];
            const occupied = units.some(u => 
                u.position.x === nx && 
                u.position.y === ny && 
                u.currentHealth > 0 && 
                (u.position.x !== start.x || u.position.y !== start.y)
            ); 
            if (!occupied && tile.moveCost < 20 && tile.terrain !== 'wall') {
                validDestinations.push({ x: nx, y: ny });
            }
        }
    }

    if (validDestinations.length === 0) return null;

    const dist: number[][] = Array(gridSize).fill(0).map(() => Array(gridSize).fill(Infinity));
    const prev: (Position | null)[][] = Array(gridSize).fill(0).map(() => Array(gridSize).fill(null));
    const queue: { p: Position, d: number }[] = [];

    dist[start.y][start.x] = 0;
    queue.push({ p: start, d: 0 });

    let closestDest: Position | null = null;
    let minDestDist = Infinity;

    while (queue.length > 0) {
        queue.sort((a, b) => a.d - b.d);
        const { p, d } = queue.shift()!;

        if (d > minDestDist) break;

        if (validDestinations.some(vd => vd.x === p.x && vd.y === p.y)) {
             closestDest = p;
             minDestDist = d;
             break;
        }

        for (const [dx, dy] of dirs) {
            const nx = p.x + dx;
            const ny = p.y + dy;

            if (nx >= 0 && nx < gridSize && ny >= 0 && ny < gridSize) {
                const tile = tiles[ny][nx];
                if (tile.moveCost >= 20 || tile.terrain === 'wall') continue; 
                
                const occupied = units.some(u => u.position.x === nx && u.position.y === ny && u.currentHealth > 0);
                if (occupied) continue;

                const newDist = d + tile.moveCost;
                if (newDist < dist[ny][nx]) {
                    dist[ny][nx] = newDist;
                    prev[ny][nx] = p;
                    queue.push({ p: { x: nx, y: ny }, d: newDist });
                }
            }
        }
    }

    if (!closestDest) return null;

    let curr = closestDest;
    let steps = 0;
    while (curr && steps < 100) {
        const p = prev[curr.y][curr.x];
        if (!p) break;
        if (p.x === start.x && p.y === start.y) return curr;
        curr = p;
        steps++;
    }
    return curr;
};

// --- APP COMPONENT ---

export const App = () => {
  // Persistence
  const loadProgress = (): string[] => {
      // DEBUG: Unlock all scenarios for testing
      return SCENARIOS.map(s => s.id);
  };
  
  const saveProgress = (unlocked: string[]) => {
      localStorage.setItem('napoleon_campaign_progress', JSON.stringify(unlocked));
  };

  const hasSavedGame = () => !!localStorage.getItem('napoleon_save_state');
  
  const loadSavedGame = (): GameState | null => {
      try {
          const saved = localStorage.getItem('napoleon_save_state');
          if (saved) return JSON.parse(saved);
      } catch (e) { console.error("Failed to load save", e); }
      return null;
  };

  // Audio Settings State
  const [volumes, setVolumesState] = useState({
      master: 0.5,
      music: 0.3,
      sfx: 0.6
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [showDispatch, setShowDispatch] = useState(false);

  useEffect(() => {
      setVolumes(volumes.master, volumes.music, volumes.sfx);
  }, [volumes]);

  const initialStats: BattleStatistics = {
      casualties: {
          [Faction.COALITION]: { [UnitType.INFANTRY]: 0, [UnitType.CAVALRY]: 0, [UnitType.ARTILLERY]: 0, [UnitType.SKIRMISHER]: 0, [UnitType.GENERAL]: 0, [UnitType.ENGINEER]: 0 },
          [Faction.FRANCE]: { [UnitType.INFANTRY]: 0, [UnitType.CAVALRY]: 0, [UnitType.ARTILLERY]: 0, [UnitType.SKIRMISHER]: 0, [UnitType.GENERAL]: 0, [UnitType.ENGINEER]: 0 },
      },
      tactics: {
          squaresFormed: 0,
          chargesLaunched: 0,
          flankingManeuvers: 0,
          artilleryVolleys: 0,
          bridgesBuilt: 0,
          rallies: 0,
      },
      keyMoments: []
  };

  // State
  const [gameStarted, setGameStarted] = useState(false);
  const [gameState, setGameState] = useState<GameState>({
    selectedScenario: null,
    turn: 1,
    currentTurnFaction: Faction.FRANCE,
    units: [],
    tiles: [],
    selectedUnitId: null,
    logs: [],
    recentEvents: [],
    gameOver: false,
    winner: null,
    victoryType: undefined,
    aiAdvisorMessage: null,
    isAiThinking: false,
    floatingTexts: [],
    visualEffects: [],
    projectiles: [],
    initialFrenchCount: 0,
    initialCoalitionCount: 0,
    unlockedScenarios: loadProgress(),
    statistics: initialStats,
    currentWeather: 'Clear'
  });

  const [validMoves, setValidMoves] = useState<Position[]>([]);
  const [validTargets, setValidTargets] = useState<Position[]>([]);
  const [showScenarioSelect, setShowScenarioSelect] = useState(true);

  const logsEndRef = useRef<HTMLDivElement>(null);

  // Auto-Save Effect
  useEffect(() => {
      if (gameState.selectedScenario && !gameState.gameOver) {
          localStorage.setItem('napoleon_save_state', JSON.stringify(gameState));
      }
      if (gameState.gameOver) {
          localStorage.removeItem('napoleon_save_state');
      }
  }, [gameState]);

  // Helpers
  const addLog = (message: string, type: BattleLog['type'] = 'info') => {
    setGameState(prev => ({
      ...prev,
      logs: [...prev.logs, { turn: prev.turn, message, type }]
    }));
  };

  const addEvent = (description: string, importance: BattleEvent['importance'] = 'medium') => {
      setGameState(prev => ({
          ...prev,
          recentEvents: [...prev.recentEvents, { turn: prev.turn, description, importance }]
      }));
  };

  const addFloatingText = (x: number, y: number, text: string, color: string) => {
    const id = Math.random().toString();
    setGameState(prev => ({
      ...prev,
      floatingTexts: [...prev.floatingTexts, { id, x, y, text, color }]
    }));
    setTimeout(() => {
      setGameState(prev => ({
        ...prev,
        floatingTexts: prev.floatingTexts.filter(ft => ft.id !== id)
      }));
    }, 1500);
  };

  const addVisualEffect = (type: VisualEffect['type'], position: Position) => {
      const id = Math.random().toString();
      setGameState(prev => ({
          ...prev,
          visualEffects: [...prev.visualEffects, { id, type, position }]
      }));
      setTimeout(() => {
          setGameState(prev => ({
              ...prev,
              visualEffects: prev.visualEffects.filter(e => e.id !== id)
          }));
      }, 1000); 
  };

  const scrollToBottom = () => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [gameState.logs]);

  // Interaction Handlers
  const handleTileClick = useCallback((x: number, y: number) => {
    if (gameState.gameOver || gameState.currentTurnFaction !== Faction.COALITION) return; 

    const clickedUnit = gameState.units.find(u => u.position.x === x && u.position.y === y && u.currentHealth > 0);

    // 1. Move Selection
    if (gameState.selectedUnitId && validMoves.some(m => m.x === x && m.y === y)) {
      moveUnit(gameState.selectedUnitId, x, y);
      return;
    }

    // 2. Attack Selection
    if (gameState.selectedUnitId && validTargets.some(t => t.x === x && t.y === y)) {
      if (clickedUnit) {
        attackUnit(gameState.selectedUnitId, clickedUnit.id);
      } else {
        // Must be targeting terrain (Wall)
        attackTerrain(gameState.selectedUnitId, x, y);
      }
      return;
    }

    // 3. Select Unit
    if (clickedUnit && clickedUnit.faction === Faction.COALITION) {
      if (!clickedUnit.hasMoved || !clickedUnit.hasAttacked) {
        if (clickedUnit.modifiers.suppressed) {
            addFloatingText(x, y, "Suppressed!", "#9ca3af");
            return;
        }
        playSfx('select'); 
        setGameState(prev => ({ ...prev, selectedUnitId: clickedUnit.id }));
        setValidMoves(calculateValidMoves(clickedUnit, gameState.tiles, gameState.units, gameState.currentWeather));
        setValidTargets(calculateValidTargets(clickedUnit, gameState.units, gameState.tiles));
        return;
      }
    }

    setGameState(prev => ({ ...prev, selectedUnitId: null }));
    setValidMoves([]);
    setValidTargets([]);
  }, [gameState, validMoves, validTargets]);

  const handleAbilityClick = (unitId: string, abilityId: string) => {
      const unit = gameState.units.find(u => u.id === unitId);
      if (!unit || unit.hasAttacked || unit.modifiers.suppressed) return;

      const ability = unit.abilities.find(a => a.id === abilityId);
      if (!ability || ability.currentCooldown > 0) return;
      
      playSfx('select');

      executeAbilityEffect(unitId, abilityId);
  };

  // Extracted Logic for reuse by AI
  const executeAbilityEffect = (unitId: string, abilityId: string) => {
      const unit = gameState.units.find(u => u.id === unitId);
      if (!unit) return;

      let actionLog = "";
      let vfxPos = unit.position;
      
      // BUFFED RALLY LOGIC
      if (abilityId === 'rally') {
          const healAmount = unit.traits?.includes('Daddy Hill') ? 8 : (unit.traits?.includes('Rearguard') ? 5 : 6);
          const rallyRange = 2; 
          const rallyVfxId = Math.random().toString();

          setGameState(prev => {
              const newFloatingTexts = [...prev.floatingTexts];
              const newUnits = prev.units.map(u => {
                  const dist = getDistance(u.position, unit.position);
                  if (u.faction === unit.faction && dist <= rallyRange && u.currentHealth > 0) {
                      const healedHp = Math.min(u.maxHealth, u.currentHealth + healAmount);
                      const actualHeal = healedHp - u.currentHealth;
                      const newMods = { ...u.modifiers, suppressed: false }; // Clear suppression

                      if (actualHeal > 0) {
                          newFloatingTexts.push({ id: Math.random().toString(), x: u.position.x, y: u.position.y, text: `+${actualHeal}`, color: '#4ade80' });
                      } else if (u.id !== unit.id) {
                           newFloatingTexts.push({ id: Math.random().toString(), x: u.position.x, y: u.position.y, text: `Rallied!`, color: '#fbbf24' });
                      }

                      let updatedUnit = { ...u, currentHealth: healedHp, modifiers: newMods };
                      if (u.id === unit.id) {
                          updatedUnit.abilities = u.abilities.map(a => a.id === 'rally' ? { ...a, currentCooldown: a.cooldown, isActive: true } : a);
                          updatedUnit.hasAttacked = true;
                      }
                      return updatedUnit;
                  }
                  return u;
              });

              return {
                  ...prev,
                  units: newUnits,
                  floatingTexts: newFloatingTexts,
                  visualEffects: [...prev.visualEffects, { id: rallyVfxId, type: 'rally', position: unit.position }],
                  logs: [...prev.logs, { turn: prev.turn, message: `${unit.name} rallies the line!`, type: 'morale' }],
                  statistics: { ...prev.statistics, tactics: { ...prev.statistics.tactics, rallies: prev.statistics.tactics.rallies + 1 } }
              };
          });
          setTimeout(() => {
              setGameState(prev => ({
                  ...prev,
                  floatingTexts: prev.floatingTexts.filter(ft => ft.color !== '#4ade80' && ft.color !== '#fbbf24'),
                  visualEffects: prev.visualEffects.filter(e => e.id !== rallyVfxId)
              }));
          }, 1500);
          return;
      }

      // NEW: Iron Duke "Stand Fast"
      if (abilityId === 'stand_fast') {
          setGameState(prev => {
              const newUnits = prev.units.map(u => {
                  if (u.faction === unit.faction && getDistance(u.position, unit.position) <= 3 && u.currentHealth > 0) {
                      addFloatingText(u.position.x, u.position.y, "HOLD!", "#60a5fa");
                      return { 
                          ...u, 
                          modifiers: { ...u.modifiers, defenseBonus: 3, suppressed: false },
                      };
                  }
                  if (u.id === unit.id) {
                      return { ...u, abilities: u.abilities.map(a => a.id === abilityId ? { ...a, currentCooldown: a.cooldown } : a), hasAttacked: true };
                  }
                  return u;
              });
              addLog(`${unit.name} orders the line to Stand Fast!`, 'effect');
              return { ...prev, units: newUnits };
          });
          return;
      }

      // NEW: Elan "Pas de Charge"
      if (abilityId === 'pas_de_charge') {
          setGameState(prev => {
              const newUnits = prev.units.map(u => {
                  if (u.faction === unit.faction && u.type === UnitType.INFANTRY && getDistance(u.position, unit.position) <= 3 && u.currentHealth > 0) {
                      addFloatingText(u.position.x, u.position.y, "EN AVANT!", "#fbbf24");
                      return { 
                          ...u, 
                          formation: 'column' as Formation,
                          modifiers: { ...u.modifiers, attackBonus: 2, isCharging: true },
                      };
                  }
                  if (u.id === unit.id) {
                      return { ...u, abilities: u.abilities.map(a => a.id === abilityId ? { ...a, currentCooldown: a.cooldown } : a), hasAttacked: true };
                  }
                  return u;
              });
              addLog(`${unit.name} drums the Pas de Charge!`, 'effect');
              return { ...prev, units: newUnits };
          });
          return;
      }

      // NEW: Black Bob "Quick March"
      if (abilityId === 'quick_march') {
           setGameState(prev => {
              const newUnits = prev.units.map(u => {
                  if (u.faction === unit.faction && u.type === UnitType.SKIRMISHER && getDistance(u.position, unit.position) <= 3 && u.currentHealth > 0) {
                      addFloatingText(u.position.x, u.position.y, "MOVE!", "#34d399");
                      return { 
                          ...u, 
                          hasMoved: false,
                          hasAttacked: false,
                      };
                  }
                  if (u.id === unit.id) {
                      return { ...u, abilities: u.abilities.map(a => a.id === abilityId ? { ...a, currentCooldown: a.cooldown } : a), hasAttacked: true };
                  }
                  return u;
              });
              addLog(`${unit.name} pushes the Light Division forward!`, 'effect');
              return { ...prev, units: newUnits };
          });
          return;
      }

      // NEW: Master Tactician "Grand Maneuver"
      if (abilityId === 'grand_maneuver') {
           setGameState(prev => {
              const newUnits = prev.units.map(u => {
                  if (u.faction === unit.faction && getDistance(u.position, unit.position) <= 3 && u.currentHealth > 0) {
                      addFloatingText(u.position.x, u.position.y, "MARCH!", "#fcd34d");
                      return { 
                          ...u, 
                          modifiers: { ...u.modifiers, moveBonus: 2 }
                      };
                  }
                  if (u.id === unit.id) {
                      return { ...u, abilities: u.abilities.map(a => a.id === abilityId ? { ...a, currentCooldown: a.cooldown } : a), hasAttacked: true };
                  }
                  return u;
              });
              addLog(`${unit.name} executes a Grand Maneuver!`, 'effect');
              return { ...prev, units: newUnits };
          });
          return;
      }

      // GENERIC ABILITIES
      if (abilityId.startsWith('form_')) {
          const targetFormation = abilityId.replace('form_', '') as any;
          if (unit.formation === targetFormation) return;
      }

      setGameState(prev => {
          const updatedTiles = prev.tiles.map(row => row.map(tile => ({ ...tile })));
          const updatedTactics = { ...prev.statistics.tactics };

          const newUnits = prev.units.map(u => {
              if (u.id === unitId) {
                  const newModifiers = { ...u.modifiers };
                  let newFormation: Formation = u.formation;
                  let newAbilities = u.abilities.map(a => a.id === abilityId ? { ...a, currentCooldown: a.cooldown, isActive: !a.isActive } : a);
                  
                  if (abilityId === 'form_square') {
                      newFormation = 'square'; actionLog = "Infantry forms Square!"; updatedTactics.squaresFormed++;
                  }
                  else if (abilityId === 'form_line') { newFormation = 'line'; actionLog = "Infantry forms Line."; }
                  else if (abilityId === 'form_column') { newFormation = 'column'; actionLog = "Infantry forms Column of Attack."; }
                  else if (abilityId === 'form_skirmish') { newFormation = 'skirmish'; actionLog = "Infantry disperses into Skirmish Order."; }
                  else if (abilityId === 'form_cover') { newFormation = 'cover'; actionLog = "Infantry takes cover."; }
                  else if (abilityId === 'charge') {
                      newModifiers.isCharging = true; newModifiers.defenseDebuff = 100; 
                      addFloatingText(u.position.x, u.position.y, "CHARGE!", "#fbbf24");
                      actionLog = "Cavalry Charges!"; updatedTactics.chargesLaunched++;
                  }
                  // NEW SIEGE MECHANIC: FORLORN HOPE
                  else if (abilityId === 'storm') {
                      newModifiers.isCharging = true; // Use charging flag to allow movement into walls
                      newModifiers.defenseDebuff = 100; // Extremely vulnerable
                      addFloatingText(u.position.x, u.position.y, "FORLORN HOPE!", "#b91c1c");
                      actionLog = "The Forlorn Hope advances! (Walls passable, Def = 0)";
                  }
                  else if (abilityId === 'snipe') {
                      newModifiers.rangeBoost = 1; addFloatingText(u.position.x, u.position.y, "Aiming...", "#10b981"); actionLog = "Skirmishers take aim!";
                  }
                  else if (abilityId === 'build_redoubt') {
                      if (updatedTiles[u.position.y][u.position.x].terrain !== 'redoubt') {
                          updatedTiles[u.position.y][u.position.x].terrain = 'redoubt';
                          updatedTiles[u.position.y][u.position.x].defenseBonus = 4;
                          updatedTiles[u.position.y][u.position.x].moveCost = 2;
                          actionLog = "Engineers constructed a Redoubt.";
                      }
                  }
                  else if (abilityId === 'build_bridge') {
                      let bridged = false;
                      [[0,1],[0,-1],[1,0],[-1,0]].forEach(([dx, dy]) => {
                          const nx = u.position.x + dx, ny = u.position.y + dy;
                          if (updatedTiles[ny]?.[nx]?.terrain === 'water') {
                              updatedTiles[ny][nx].terrain = 'bridge'; updatedTiles[ny][nx].moveCost = 1; bridged = true;
                          }
                      });
                      if (bridged) { actionLog = "Engineers laid a pontoon bridge."; updatedTactics.bridgesBuilt++; }
                  }
                  return { ...u, modifiers: newModifiers, abilities: newAbilities, formation: newFormation };
              }
              return u;
          });
          
          if (actionLog) addLog(actionLog, "effect");
          if (abilityId.startsWith('build') || abilityId === 'demolish') addVisualEffect('smoke', vfxPos);

          return { ...prev, units: newUnits, tiles: updatedTiles, statistics: { ...prev.statistics, tactics: updatedTactics } };
      });
  }

  const moveUnit = async (unitId: string, x: number, y: number) => {
    playSfx('move'); 
    setGameState(prev => {
        const newUnits = prev.units.map(u => u.id === unitId ? { ...u, position: {x,y}, hasMoved: true, animationState: 'moving' as const } : u);
        return { ...prev, units: newUnits, selectedUnitId: null };
    });
    setValidMoves([]);
    setValidTargets([]);
    addVisualEffect('dust', {x,y});
    await delay(600);
    setGameState(prev => {
        const newUnits = prev.units.map(u => u.id === unitId ? { ...u, animationState: 'idle' as const } : u);
        return { ...prev, units: newUnits };
    });
  };

  const attackTerrain = async (attackerId: string, x: number, y: number) => {
      const attacker = gameState.units.find(u => u.id === attackerId)!;
      addVisualEffect('smoke', attacker.position);
      playSfx('cannon'); 
      const projId = Math.random().toString();
      
      setGameState(prev => ({...prev, projectiles: [...prev.projectiles, { id: projId, startPos: attacker.position, currentPos: attacker.position, targetPos: {x,y}, type: 'cannonball' }]}));
      await delay(50);
      setGameState(prev => ({ ...prev, projectiles: prev.projectiles.map(p => p.id === projId ? { ...p, currentPos: {x,y} } : p) }));
      await delay(400); 
      setGameState(prev => ({...prev, projectiles: prev.projectiles.filter(p => p.id !== projId)}));
      addVisualEffect('explosion', {x,y});

      let damage = attacker.type === UnitType.ENGINEER ? 20 : (attacker.type === UnitType.ARTILLERY ? 10 : 5);
      addFloatingText(x, y, `Breach!`, '#fbbf24');

      setGameState(prev => {
          const newTiles = prev.tiles.map(row => row.map(tile => ({...tile})));
          const tile = newTiles[y][x];
          if (tile.terrain === 'wall') {
              tile.health = (tile.health || 20) - damage;
              if (tile.health <= 0) {
                  // HERE IS THE FIX: Explicitly set moveCost to 1 for Rubble
                  tile.terrain = 'rubble'; 
                  tile.moveCost = 1; 
                  tile.defenseBonus = 1;
                  addLog("Wall breached!", 'effect');
              } else {
                  addLog("Wall damaged.", 'combat');
              }
          }
          const newUnits = prev.units.map(u => u.id === attackerId ? { ...u, hasAttacked: true, hasMoved: true } : u);
          return { ...prev, tiles: newTiles, units: newUnits, selectedUnitId: null };
      });
      setValidMoves([]);
      setValidTargets([]);
  };

  const attackUnit = async (attackerId: string, defenderId: string) => {
    const attacker = gameState.units.find(u => u.id === attackerId)!;
    const defender = gameState.units.find(u => u.id === defenderId)!;
    
    // Attack Visuals
    if (attacker.type === UnitType.ARTILLERY) {
        addVisualEffect('smoke', attacker.position);
        playSfx('cannon');
        const projId = Math.random().toString();
        setGameState(prev => ({...prev, projectiles: [...prev.projectiles, { id: projId, startPos: attacker.position, currentPos: attacker.position, targetPos: defender.position, type: 'cannonball' }]}));
        await delay(50);
        setGameState(prev => ({...prev, projectiles: prev.projectiles.map(p => p.id === projId ? { ...p, currentPos: defender.position } : p)}));
        await delay(400); 
        setGameState(prev => ({...prev, projectiles: prev.projectiles.filter(p => p.id !== projId)}));
    } else {
        updateUnitState(attackerId, { animationState: 'attacking', attackTarget: defender.position });
        addVisualEffect('smoke', attacker.position);
        playSfx('musket'); 
        addFloatingText(attacker.position.x, attacker.position.y, "FIRE!", "#fff");
        for (let i = 3; i > 0; i--) {
            const pid = Math.random().toString();
            setGameState(prev => ({...prev, projectiles: [...prev.projectiles, { id: pid, startPos: attacker.position, currentPos: attacker.position, targetPos: defender.position, type: 'bullet' }]}));
            setTimeout(() => setGameState(prev => ({...prev, projectiles: prev.projectiles.map(p => p.id === pid ? { ...p, currentPos: defender.position } : p)})), 50);
            setTimeout(() => setGameState(prev => ({...prev, projectiles: prev.projectiles.filter(p => p.id !== pid)})), 250);
            await delay(100);
        }
        await delay(100);
        updateUnitState(attackerId, { animationState: 'idle', attackTarget: undefined });
    }

    updateUnitState(defenderId, { animationState: 'hit' }); 
    addVisualEffect('blood', defender.position);
    playSfx('hit');
    
    // --- COMBAT CALCULATION ---
    const terrainTile = gameState.tiles[defender.position.y][defender.position.x];
    const terrainConfig = TERRAIN_CONFIG[terrainTile.terrain];

    // APPLY MODIFIERS
    let attackPower = attacker.attack + (attacker.modifiers.attackBonus || 0);
    let defensePower = defender.defense + terrainTile.defenseBonus - defender.modifiers.defenseDebuff + (defender.modifiers.defenseBonus || 0);

    // ARTILLERY SPECIFIC COUNTER-PLAY
    let artilleryResisted = false;
    if (attacker.type === UnitType.ARTILLERY) {
        // Counter 1: Skirmishers are dispersed (Hard to hit with cannonballs)
        if (defender.type === UnitType.SKIRMISHER || defender.formation === 'skirmish') {
            attackPower = Math.floor(attackPower * 0.6); // 40% reduction
            artilleryResisted = true;
            addFloatingText(defender.position.x, defender.position.y, "Dispersed!", "#10b981");
        }
        // Counter 2: Hard Cover (Forest, Village, Wall, Redoubt, Rubble)
        if (['forest', 'village', 'wall', 'redoubt', 'rubble', 'house'].includes(terrainTile.terrain)) {
            attackPower = Math.floor(attackPower * 0.5); // 50% reduction
            artilleryResisted = true;
            addFloatingText(defender.position.x, defender.position.y, "Cover!", "#10b981");
        }
        // Counter 3: Take Cover Formation (New)
        if (defender.formation === 'cover') {
            attackPower = Math.floor(attackPower * 0.5); // 50% reduction (Stackable with cover? No, usually represents same thing)
            // If already in terrain cover, effect diminishes, but let's make it ensure resistance
            if (!artilleryResisted) {
                artilleryResisted = true;
                addFloatingText(defender.position.x, defender.position.y, "Cover!", "#10b981");
            }
        }
    }

    // 1. SUPPRESSION (Artillery Effect)
    let willSuppress = false;
    if (attacker.type === UnitType.ARTILLERY && !artilleryResisted) {
        willSuppress = true; // Only suppress if not fully resisted/dodged
    } else if (attacker.type === UnitType.ARTILLERY && artilleryResisted) {
        // Chance to resist suppression if in cover/skirmishing
        // If in 'cover' formation, immune to suppression?
        if (defender.formation !== 'cover' && Math.random() > 0.5) willSuppress = true; 
    }

    if (attacker.modifiers.suppressed) {
        attackPower = Math.ceil(attackPower / 2);
    }

    // 2. TERRAIN DISORDER (Tactical)
    if (terrainConfig.isRough && defender.formation !== 'skirmish' && defender.formation !== 'cover' && defender.type !== UnitType.SKIRMISHER && defender.type !== UnitType.GENERAL) {
        defensePower -= 2;
        addFloatingText(defender.position.x, defender.position.y, "Disordered", "#f87171");
    }

    // 3. COMBINED ARMS BONUS
    // Check if attacker has friends of DIFFERENT type adjacent to defender
    const combinedArmsSupport = gameState.units.some(u => 
        u.faction === attacker.faction && 
        u.id !== attacker.id && 
        u.currentHealth > 0 &&
        u.type !== attacker.type &&
        getDistance(u.position, defender.position) === 1
    );
    if (combinedArmsSupport) {
        attackPower += 2;
        addLog("Combined Arms Bonus!", "combat");
    }

    const nearbyAttackerGeneral = gameState.units.find(u => u.faction === attacker.faction && u.type === UnitType.GENERAL && getDistance(u.position, attacker.position) <= 2);
    const nearbyDefenderGeneral = gameState.units.find(u => u.faction === defender.faction && u.type === UnitType.GENERAL && getDistance(u.position, defender.position) <= 2);

    if (nearbyAttackerGeneral?.traits?.includes('Elan')) attackPower += 1; 
    if (nearbyDefenderGeneral?.traits?.includes('Iron Duke')) defensePower += 1; 

    // REARGUARD TRAIT LOGIC (Sir John Moore)
    if (nearbyDefenderGeneral?.traits?.includes('Rearguard')) {
        defensePower += 2; // Significant defense buff
        willSuppress = false; // Immune to suppression
        addFloatingText(defender.position.x, defender.position.y, "Rearguard!", "#fbbf24");
    }

    if (attacker.modifiers.isCharging) attackPower += 3;

    if (attacker.formation === 'column') attackPower += 1; 
    if (attacker.formation === 'skirmish') attackPower -= 1; 
    if (attacker.formation === 'cover') attackPower -= 2; // Penalty for firing from prone

    if (defender.formation === 'column') {
        defensePower -= 1; 
        if (attacker.type === UnitType.ARTILLERY && !artilleryResisted) { defensePower -= 2; addLog("Column devastated by artillery!", "combat"); }
    }
    if (defender.formation === 'skirmish') {
        defensePower += 1; 
        if (attacker.type === UnitType.CAVALRY) { defensePower -= 2; addLog("Cavalry runs down skirmishers!", "combat"); }
    }

    const dist = getDistance(attacker.position, defender.position);
    if (attacker.type === UnitType.ARTILLERY && dist === 1) { attackPower += 4; addLog("Canister shot!", "combat"); }

    if (defender.formation === 'square') {
        if (attacker.type === UnitType.CAVALRY) {
            attackPower = 0;
            const recoil = 3;
            addFloatingText(attacker.position.x, attacker.position.y, `-${recoil}`, "#ef4444");
            updateUnitState(attackerId, { currentHealth: Math.max(0, attacker.currentHealth - recoil) });
        } else if (attacker.type === UnitType.ARTILLERY) { defensePower -= 4; }
    }

    const isFlanking = gameState.units.some(u => 
        u.faction === attacker.faction && u.id !== attacker.id && u.currentHealth > 0 &&
        getDistance(u.position, defender.position) === 1
    );
    if (isFlanking) { attackPower += 2; addLog(`${attacker.name} flanks!`, 'info'); }
    if (attacker.type === UnitType.SKIRMISHER && defender.type === UnitType.GENERAL) attackPower += 2;

    // ISOLATED GENERAL PENALTY
    if (defender.type === UnitType.GENERAL) {
         const friends = gameState.units.filter(u => 
             u.faction === defender.faction && 
             u.currentHealth > 0 && 
             u.id !== defender.id && 
             getDistance(u.position, defender.position) <= 2
         );
         if (friends.length === 0) {
             defensePower = Math.floor(defensePower / 2);
             addLog(`${defender.name} is isolated! Defense reduced.`, 'combat');
         }
    }

    let damage = Math.max(1, Math.floor(attackPower - defensePower));

    // CRITICAL HIT (Fun Factor)
    let isCrit = Math.random() < 0.1;
    if (isCrit) {
        damage = Math.floor(damage * 1.5) + 1;
        addFloatingText(defender.position.x, defender.position.y, "CRITICAL!", "#fbbf24");
    }

    if (defender.type === UnitType.GENERAL) {
        const hasGuard = gameState.units.some(u => 
            u.faction === defender.faction && u.id !== defender.id && u.currentHealth > 0 &&
            (u.type === UnitType.INFANTRY || u.type === UnitType.CAVALRY) && getDistance(u.position, defender.position) === 1
        );
        if (hasGuard) { damage = Math.ceil(damage / 2); addFloatingText(defender.position.x, defender.position.y, "Guard!", "#fbbf24"); }
    }
    
    const actualDamageTaken = Math.min(defender.currentHealth, damage);
    const newDefenderHealth = defender.currentHealth - actualDamageTaken;
    
    let killMsg = newDefenderHealth === 0 ? ` ${defender.name} Destroyed!` : '';
    if (newDefenderHealth === 0 && attacker.faction === Faction.COALITION) addEvent(`${attacker.name} destroyed ${defender.name}!`, 'high');

    addFloatingText(defender.position.x, defender.position.y, `-${damage}`, '#ef4444');

    let retaliationDmg = 0;
    if (dist === 1 && newDefenderHealth > 0 && defender.type !== UnitType.ARTILLERY && attacker.type !== UnitType.ARTILLERY && !defender.modifiers.suppressed) {
        let retPower = Math.floor(defender.attack / 2);
        if (isFlanking) retPower = Math.max(0, retPower - 1);
        if (defender.formation === 'square' && attacker.type === UnitType.CAVALRY) retPower += 2;
        if (defender.formation === 'cover') retPower = Math.max(0, retPower - 2); // Penalize retaliation from cover
        
        retaliationDmg = Math.max(0, retPower - Math.floor(attacker.defense / 2));
    }
    
    if (retaliationDmg > 0) addFloatingText(attacker.position.x, attacker.position.y, `-${retaliationDmg}`, '#ef4444');

    await delay(400);

    setGameState(prev => {
        const newUnits = prev.units.map(u => {
            if (u.id === defenderId) {
                const newMods = { ...u.modifiers };
                if (willSuppress) newMods.suppressed = true;
                return { ...u, currentHealth: newDefenderHealth, animationState: 'idle' as const, modifiers: newMods };
            }
            if (u.id === attackerId) {
                const mods = { ...u.modifiers, isCharging: false, rangeBoost: 0 };
                const healthAfterRetaliation = Math.max(0, u.currentHealth - retaliationDmg);
                return { ...u, currentHealth: healthAfterRetaliation, modifiers: mods, hasAttacked: true, hasMoved: true, animationState: 'idle' as const }; 
            }
            return u;
        });

        const updatedCasualties = { ...prev.statistics.casualties };
        updatedCasualties[defender.faction] = { ...updatedCasualties[defender.faction], [defender.type]: (updatedCasualties[defender.faction][defender.type] || 0) + actualDamageTaken };
        if (retaliationDmg > 0) {
            updatedCasualties[attacker.faction] = { ...updatedCasualties[attacker.faction], [attacker.type]: (updatedCasualties[attacker.faction][attacker.type] || 0) + retaliationDmg };
        }
        
        return { 
          ...prev, units: newUnits, selectedUnitId: null,
          statistics: { ...prev.statistics, casualties: updatedCasualties },
          logs: [...prev.logs, { turn: prev.turn, message: `${attacker.name} hits ${defender.name} for ${damage}.${killMsg}`, type: 'combat' }]
        };
    });
    setValidMoves([]);
    setValidTargets([]);
    checkWinCondition();
  };

  const calculateMorale = (faction: Faction, currentUnits: Unit[]) => {
    const dead = currentUnits.filter(u => u.faction === faction && u.currentHealth <= 0);
    let morale = 100;
    morale -= (dead.length * 15);
    if (dead.some(u => u.type === UnitType.GENERAL)) morale -= 40;
    return Math.max(0, morale);
  };

  const checkWinCondition = () => {
    setTimeout(() => {
      setGameState(prev => {
        const frenchLiving = prev.units.filter(u => u.faction === Faction.FRANCE && u.currentHealth > 0);
        const coalitionLiving = prev.units.filter(u => u.faction === Faction.COALITION && u.currentHealth > 0);
        
        const frenchCombat = frenchLiving.filter(u => u.type !== UnitType.GENERAL && u.type !== UnitType.ENGINEER).length;
        const coalitionCombat = coalitionLiving.filter(u => u.type !== UnitType.GENERAL && u.type !== UnitType.ENGINEER).length;

        let newWinner: Faction | null = null;
        let type = 'Annihilation';

        if (frenchLiving.length === 0) newWinner = Faction.COALITION;
        else if (coalitionLiving.length === 0) newWinner = Faction.FRANCE;
        else if (frenchCombat === 0 && coalitionCombat > 0) { newWinner = Faction.COALITION; type = 'Surrender'; }
        else if (coalitionCombat === 0 && frenchCombat > 0) { newWinner = Faction.FRANCE; type = 'Surrender'; }
        else {
            const frenchMorale = calculateMorale(Faction.FRANCE, prev.units);
            const coalitionMorale = calculateMorale(Faction.COALITION, prev.units);
            if (frenchMorale <= 0) { newWinner = Faction.COALITION; type = 'Rout'; }
            if (coalitionMorale <= 0) { newWinner = Faction.FRANCE; type = 'Rout'; }
        }

        if (newWinner) {
             let unlocked = prev.unlockedScenarios;
             if (newWinner === Faction.COALITION && prev.selectedScenario) {
                 const currentIndex = SCENARIOS.findIndex(s => s.id === prev.selectedScenario);
                 if (currentIndex >= 0 && currentIndex < SCENARIOS.length - 1) {
                     const nextId = SCENARIOS[currentIndex + 1].id;
                     if (!unlocked.includes(nextId)) {
                         unlocked = [...unlocked, nextId];
                         saveProgress(unlocked);
                     }
                 }
             }
             // endGame(newWinner, prev.selectedScenario || 'Unknown', type as any, prev.statistics);
             setShowDispatch(true); // Trigger UI logic instead of async helper
             return { ...prev, gameOver: true, winner: newWinner, victoryType: type as any, unlockedScenarios: unlocked };
        }
        return prev;
      });
    }, 500);
  };

  const endTurn = () => {
    setGameState(prev => {
        const nextFaction = prev.currentTurnFaction === Faction.FRANCE ? Faction.COALITION : Faction.FRANCE;
        const nextTurnNum = nextFaction === Faction.COALITION ? prev.turn + 1 : prev.turn;

        const resetUnits = prev.units.map(u => {
            let newMods = { 
                ...u.modifiers, 
                defenseDebuff: 0, 
                // Reset temporary bonuses on turn end
                defenseBonus: 0,
                attackBonus: 0,
                moveBonus: 0
            };
            
            if (u.faction === prev.currentTurnFaction) {
                 newMods.suppressed = false;
            }

            return {
                ...u, hasMoved: false, hasAttacked: false, animationState: 'idle' as const,
                abilities: u.abilities.map(a => ({ ...a, currentCooldown: Math.max(0, a.currentCooldown - 1) })),
                modifiers: newMods
            };
        });

        let weather = prev.currentWeather;
        if (Math.random() < 0.15) weather = weather === 'Clear' ? 'Rain' : (weather === 'Rain' ? 'Mud' : 'Clear');

        return {
            ...prev, units: resetUnits, currentTurnFaction: nextFaction, turn: nextTurnNum, selectedUnitId: null,
            visualEffects: [], projectiles: [], currentWeather: weather,
            logs: [...prev.logs, { turn: prev.turn, message: `--- ${nextFaction} Phase --- Weather: ${weather}`, type: 'info' }]
        };
    });
    setValidMoves([]);
    setValidTargets([]);
  };

  // Auto-End Turn
  useEffect(() => {
    if (gameState.currentTurnFaction === Faction.COALITION && !gameState.gameOver && !gameState.isAiThinking) {
        const canAct = gameState.units.some(u => {
            if (u.faction !== Faction.COALITION || u.currentHealth <= 0) return false;
            if (u.modifiers.suppressed) return false;
            if (!u.hasAttacked && calculateValidTargets(u, gameState.units, gameState.tiles).length > 0) return true;
            if (!u.hasMoved && calculateValidMoves(u, gameState.tiles, gameState.units, gameState.currentWeather).length > 0) return true;
            return u.abilities.some(a => a.currentCooldown === 0);
        });
        if (!canAct) setTimeout(() => endTurn(), 1000);
    }
  }, [gameState.units, gameState.currentTurnFaction, gameState.gameOver, gameState.isAiThinking]);

  // AI Trigger
  useEffect(() => {
    if (gameState.currentTurnFaction === Faction.FRANCE && !gameState.gameOver) runAiSequence();
  }, [gameState.currentTurnFaction, gameState.turn]); 

  // Refs for AI
  const unitsRef = useRef<Unit[]>([]);
  useEffect(() => { unitsRef.current = gameState.units; }, [gameState.units]);
  const tilesRef = useRef<GameState['tiles']>([]);
  useEffect(() => { tilesRef.current = gameState.tiles; }, [gameState.tiles]);

  const runAiSequence = async () => {
     await delay(1200);
     
     const frenchMorale = calculateMorale(Faction.FRANCE, unitsRef.current);
     if (frenchMorale < 30) { addFloatingText(GRID_SIZE/2, GRID_SIZE/2, "Retreat!", "#fbbf24"); await delay(1000); }

     const aiUnitIds = unitsRef.current.filter(u => u.faction === Faction.FRANCE && u.currentHealth > 0 && !u.modifiers.suppressed)
        .sort((a, b) => (a.type === UnitType.ARTILLERY ? -1 : 1)).map(u => u.id);

     for (const id of aiUnitIds) {
        if (gameState.gameOver) break;
        let unit = unitsRef.current.find(u => u.id === id);
        if (!unit || unit.currentHealth <= 0 || unit.modifiers.suppressed) continue;

        // --- AI ABILITY LOGIC ---
        
        // General Commander Logic (NEW)
        if (unit.type === UnitType.GENERAL) {
            // Priority: Try special abilities first
            const specialAbilities = ['stand_fast', 'pas_de_charge', 'grand_maneuver'];
            
            for (const abilityId of specialAbilities) {
                const ability = unit.abilities.find(a => a.id === abilityId);
                if (ability && ability.currentCooldown === 0) {
                     // Basic heuristics for using ability
                     if (abilityId === 'pas_de_charge') {
                         const nearbyInfantry = unitsRef.current.filter(u => u.type === UnitType.INFANTRY && getDistance(u.position, unit!.position) <= 3);
                         if (nearbyInfantry.length > 0) {
                             executeAbilityEffect(unit.id, abilityId);
                             playSfx('select'); await delay(500); unit = unitsRef.current.find(u => u.id === id)!;
                         }
                     } else if (abilityId === 'stand_fast') {
                         const threatenedAllies = unitsRef.current.filter(u => u.faction === Faction.FRANCE && u.currentHealth < u.maxHealth * 0.7 && getDistance(u.position, unit!.position) <= 3);
                         if (threatenedAllies.length > 0) {
                             executeAbilityEffect(unit.id, abilityId);
                             playSfx('select'); await delay(500); unit = unitsRef.current.find(u => u.id === id)!;
                         }
                     } else if (abilityId === 'grand_maneuver') {
                          executeAbilityEffect(unit.id, abilityId);
                          playSfx('select'); await delay(500); unit = unitsRef.current.find(u => u.id === id)!;
                     }
                }
            }
        }

        // 1. General Rally
        if (unit.type === UnitType.GENERAL) {
             const rallyAbility = unit.abilities.find(a => a.id === 'rally');
             if (rallyAbility && rallyAbility.currentCooldown === 0 && !unit.hasAttacked) {
                 const damagedAllies = unitsRef.current.filter(u => 
                     u.faction === unit!.faction && 
                     getDistance(u.position, unit!.position) <= 2 && 
                     (u.currentHealth < u.maxHealth || u.modifiers.suppressed)
                 );
                 
                 if (damagedAllies.length > 0) {
                     executeAbilityEffect(unit.id, 'rally');
                     playSfx('select');
                     await delay(500);
                     unit = unitsRef.current.find(u => u.id === id)!; // Refresh state
                 }
             }
        }

        // 2. Cavalry Charge
        if (unit.type === UnitType.CAVALRY) {
             const chargeAbility = unit.abilities.find(a => a.id === 'charge');
             if (chargeAbility && chargeAbility.currentCooldown === 0) {
                 const enemies = unitsRef.current.filter(u => u.faction === Faction.COALITION && u.currentHealth > 0);
                 if (enemies.length > 0) {
                     const closest = enemies.sort((a, b) => getDistance(unit!.position, a.position) - getDistance(unit!.position, b.position))[0];
                     // Check if an enemy is within range (move + 1 for attack)
                     if (getDistance(unit.position, closest.position) <= unit.movement + 1) {
                          executeAbilityEffect(unit.id, 'charge');
                          playSfx('select');
                          await delay(300);
                          unit = unitsRef.current.find(u => u.id === id)!;
                     }
                 }
             }
        }

        // 3. Skirmisher Snipe
        if (unit.type === UnitType.SKIRMISHER) {
             const snipeAbility = unit.abilities.find(a => a.id === 'snipe');
             if (snipeAbility && snipeAbility.currentCooldown === 0) {
                 const enemies = unitsRef.current.filter(u => u.faction === Faction.COALITION && u.currentHealth > 0);
                 const validTarget = enemies.some(e => {
                     const d = getDistance(unit!.position, e.position);
                     return d > unit!.range && d <= unit!.range + 1; // Only use if normal range isn't enough
                 });
                 if (validTarget) {
                     executeAbilityEffect(unit.id, 'snipe');
                     await delay(300);
                     unit = unitsRef.current.find(u => u.id === id)!;
                 }
             }
        }

        // Morale Rout
        if (frenchMorale < 25 && unit.type !== UnitType.GENERAL && Math.random() < 0.3) {
            addLog(`${unit.name} panics!`, 'morale'); updateUnitState(unit.id, { currentHealth: 0 }); await delay(600); continue;
        }

        const enemies = unitsRef.current.filter(u => u.faction === Faction.COALITION && u.currentHealth > 0);
        if (enemies.length === 0) break;

        // Simplified Move Logic for AI:
        let target = enemies.sort((a, b) => getDistance(unit!.position, a.position) - getDistance(unit!.position, b.position))[0];
        
        if (target && unit.type !== UnitType.ARTILLERY) { 
             const path = findNextStep(unit.position, target.position, unitsRef.current, tilesRef.current);
             if (path) {
                 updateUnitState(unit.id, { position: path, animationState: 'moving' });
                 playSfx('move'); 
                 unit = { ...unit, position: path };
                 await delay(400);
                 updateUnitState(unit.id, { animationState: 'idle' });
             }
        }

        // Attack Logic
        let effectiveRange = unit.range + (unit.modifiers.rangeBoost || 0);
        if (unit.type === UnitType.ARTILLERY && ['hill','mountain'].includes(tilesRef.current[unit.position.y][unit.position.x].terrain)) effectiveRange++;
        
        const attackTarget = enemies.find(e => getDistance(unit!.position, e.position) <= effectiveRange);
        if (attackTarget && unit.type !== UnitType.GENERAL) {
             updateUnitState(unit.id, { animationState: 'attacking', attackTarget: attackTarget.position });
             playSfx(unit.type === UnitType.ARTILLERY ? 'cannon' : 'musket');
             await delay(400);
             updateUnitState(attackTarget.id, { animationState: 'hit' });
             playSfx('hit');
             
             // AI Damage
             let attackPower = unit.attack + (unit.modifiers.attackBonus || 0);
             // Add charge bonus for AI if applicable
             if (unit.modifiers.isCharging) attackPower += 3;
             if (unit.type === UnitType.SKIRMISHER && attackTarget.type === UnitType.GENERAL) attackPower += 2;

             // AI Flanking check
             const isFlanking = unitsRef.current.some(u => u.faction === unit!.faction && u.id !== unit!.id && getDistance(u.position, attackTarget.position) === 1);
             if (isFlanking) attackPower += 2;

             let defensePower = attackTarget.defense;
             const targetTile = tilesRef.current[attackTarget.position.y][attackTarget.position.x];
             defensePower += targetTile.defenseBonus + (attackTarget.modifiers.defenseBonus || 0);
             
             // Formation mods
             if (attackTarget.formation === 'column') defensePower -= 1;
             if (attackTarget.formation === 'square' && unit.type === UnitType.CAVALRY) attackPower = 0; // AI hits square = bad

             let dmg = Math.max(1, attackPower - defensePower);
             
             if (unit.type === UnitType.ARTILLERY) {
                  // AI Artillery suppresses
                  addFloatingText(attackTarget.position.x, attackTarget.position.y, "Suppressed!", "#9ca3af");
                  updateUnitState(attackTarget.id, { modifiers: { ...attackTarget.modifiers, suppressed: true } });
             }
             
             if (attackTarget.formation === 'square' && unit.type === UnitType.CAVALRY) {
                 dmg = 0;
                 // Recoil damage to AI
                 addFloatingText(unit.position.x, unit.position.y, "-3", "#ef4444");
                 updateUnitState(unit.id, { currentHealth: Math.max(0, unit.currentHealth - 3) });
             } else {
                 addFloatingText(attackTarget.position.x, attackTarget.position.y, `-${dmg}`, '#ef4444');
                 const newHp = Math.max(0, attackTarget.currentHealth - dmg);
                 updateUnitState(attackTarget.id, { currentHealth: newHp, animationState: 'idle' });
                 if (newHp === 0) addEvent(`${unit.name} killed ${attackTarget.name}`, 'medium');
             }
             
             // Clear charge buff after attack
             if (unit.modifiers.isCharging) {
                 updateUnitState(unit.id, { modifiers: { ...unit.modifiers, isCharging: false, defenseDebuff: 100 } });
             }
             
             updateUnitState(unit.id, { animationState: 'idle', hasAttacked: true });
             await delay(400);
        }
     }
     checkWinCondition();
     endTurn();
  };

  const delay = (ms: number) => new Promise(res => setTimeout(res, ms));
  const updateUnitState = (id: string, updates: Partial<Unit>) => {
      setGameState(prev => {
          const nextUnits = prev.units.map(u => u.id === id ? { ...u, ...updates } : u);
          unitsRef.current = nextUnits; 
          return { ...prev, units: nextUnits };
      });
  };

  // Initializers
  const startScenario = async (scenario: Scenario) => {
    const { units, tiles } = scenario.setup(GRID_SIZE);
    playSfx('start'); 
    
    setGameState(prev => ({
      ...prev,
      selectedScenario: scenario.id,
      turn: 1,
      currentTurnFaction: Faction.COALITION,
      units, tiles, selectedUnitId: null, logs: [{ turn: 1, message: `Scenario: ${scenario.name} started.`, type: 'info' }],
      recentEvents: [], gameOver: false, winner: null, victoryType: undefined,
      aiAdvisorMessage: "Intelligence reports coming in...", isAiThinking: true,
      floatingTexts: [], visualEffects: [], projectiles: [],
      initialFrenchCount: units.filter(u => u.faction === Faction.FRANCE).length,
      initialCoalitionCount: units.filter(u => u.faction === Faction.COALITION).length,
      statistics: initialStats, currentWeather: scenario.weather as any
    }));
    setShowScenarioSelect(false);
    setShowDispatch(false);
    try {
        const fact = await getHistoricalContext(scenario.name);
        setGameState(prev => ({ ...prev, aiAdvisorMessage: fact, isAiThinking: false }));
    } catch (e) { setGameState(prev => ({ ...prev, isAiThinking: false })); }
  };
  
  const continueGame = () => {
      const saved = loadSavedGame();
      if (saved) { setGameState(saved); setShowScenarioSelect(false); setGameStarted(true); }
  };

  const handleConsultAdvisor = async () => {
    if (gameState.isAiThinking) return;
    setGameState(prev => ({ ...prev, isAiThinking: true }));
    try {
        const advice = await getTacticalAdvice(gameState);
        setGameState(prev => ({ ...prev, aiAdvisorMessage: advice, isAiThinking: false }));
        setIsReportOpen(true);
    } catch (e) { setGameState(prev => ({ ...prev, aiAdvisorMessage: "Advisor unavailable.", isAiThinking: false })); }
  };

  if (!gameStarted) return <StartScreen onStart={() => { setGameStarted(true); startMusic(); }} onContinue={() => { continueGame(); startMusic(); }} hasSave={hasSavedGame()} />;
  if (showScenarioSelect) return <CampaignMap scenarios={SCENARIOS} onSelectScenario={startScenario} unlockedScenarios={gameState.unlockedScenarios} />;

  const selectedUnit = gameState.selectedUnitId ? gameState.units.find(u => u.id === gameState.selectedUnitId) : null;
  const currentScenario = SCENARIOS.find(s => s.id === gameState.selectedScenario);

  return (
    <div className="h-[100dvh] w-screen bg-[#1c1917] flex flex-col overflow-hidden font-serif select-none">
      <SettingsModal 
        isOpen={isSettingsOpen} 
        onClose={() => setIsSettingsOpen(false)} 
        volumes={volumes} 
        onVolumeChange={(type, val) => setVolumesState(prev => ({ ...prev, [type]: val }))} 
      />

      {isReportOpen && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in" onClick={() => setIsReportOpen(false)}>
              <div className="bg-[#e6dcc3] border-[8px] border-double border-[#5c4d3c] p-6 max-w-lg w-full m-4 shadow-2xl relative" onClick={e => e.stopPropagation()}>
                  <h3 className="text-[#8b0000] text-2xl font-bold uppercase tracking-widest text-center border-b-2 border-[#5c4d3c] pb-4 mb-4 serif-font">
                      Intelligence Report
                  </h3>
                  <div className="font-serif text-[#1c1917] text-lg leading-relaxed italic text-center">
                      "{gameState.aiAdvisorMessage}"
                  </div>
                  <div className="mt-6 flex justify-center">
                      <button onClick={() => setIsReportOpen(false)} className="bg-[#2b241b] text-[#f3e5d0] px-6 py-2 rounded-sm font-bold uppercase tracking-widest hover:bg-[#4a3f33]">
                          Dismiss
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* Main Game Container */}
      <div className="flex-1 flex flex-col items-center bg-[#2a2520] relative w-full h-full">
        
        {/* Top HUD */}
        <div className="w-full shrink-0 px-2 py-2 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] bg-[#1c1917] border-b border-[#3e342b] shadow-md z-20 flex justify-between items-center text-[10px] md:text-xs min-h-[44px]">
             <div className="flex items-center gap-2 md:gap-4 overflow-hidden">
                <div className="flex flex-col">
                    <span className="text-[#8b7355] uppercase tracking-widest font-bold mb-0.5 truncate max-w-[100px] sm:max-w-none">
                        {currentScenario ? currentScenario.name : ''}
                    </span>
                    <div className="flex items-baseline gap-2 whitespace-nowrap">
                        <span className="text-[#d6cbb6] uppercase tracking-widest font-bold">Turn {gameState.turn}</span>
                        <span className={`font-bold ${gameState.currentTurnFaction === Faction.COALITION ? 'text-[#ef4444]' : 'text-blue-400'}`}>
                            {gameState.currentTurnFaction === Faction.COALITION ? "YOUR TURN" : "ENEMY TURN"}
                        </span>
                    </div>
                </div>
             </div>
             
             <div className="flex gap-1 md:gap-2 items-center">
                <button 
                    onClick={handleConsultAdvisor}
                    disabled={gameState.isAiThinking}
                    className="bg-[#b91c1c] text-white hover:bg-[#991b1b] active:bg-[#7f1d1d] border border-[#7f1d1d] uppercase font-bold tracking-widest px-2 py-2 md:px-3 md:py-1.5 rounded-sm shadow-sm flex items-center justify-center min-w-[44px] md:min-w-[60px] h-[36px]"
                    title="Consult Advisor"
                >
                    <span className="md:hidden text-lg">📜</span>
                    <span className="hidden md:inline">{gameState.isAiThinking ? "..." : "Advisor"}</span>
                </button>
                <button 
                    onClick={() => setIsSettingsOpen(true)} 
                    className="bg-[#2b241b] text-[#d6cbb6] hover:bg-[#3e342b] border border-[#5c4d3c] uppercase font-bold tracking-widest px-2 py-2 md:px-3 md:py-1.5 rounded-sm shadow-sm min-w-[44px] h-[36px] flex items-center justify-center"
                    title="Settings"
                >
                    <span className="md:hidden text-lg">⚙️</span>
                    <span className="hidden md:inline">Settings</span>
                </button>
                <button 
                    onClick={() => setShowScenarioSelect(true)} 
                    className="bg-[#2b241b] text-[#d6cbb6] hover:bg-[#3e342b] border border-[#5c4d3c] uppercase font-bold tracking-widest px-2 py-2 md:px-3 md:py-1.5 rounded-sm shadow-sm min-w-[44px] h-[36px] flex items-center justify-center"
                    title="Exit Campaign"
                >
                    <span className="md:hidden text-lg">❌</span>
                    <span className="hidden md:inline">Exit</span>
                </button>
                {gameState.currentTurnFaction === Faction.COALITION && !gameState.gameOver && (
                    <button onClick={endTurn} className="bg-[#fbbf24] text-[#451a03] hover:bg-[#d97706] px-2 py-2 md:px-4 md:py-1.5 rounded-sm border border-[#b45309] font-bold shadow transition-all uppercase tracking-widest ml-1 md:ml-2 min-w-[50px] h-[36px] flex items-center justify-center">
                        <span className="md:hidden text-lg">End</span>
                        <span className="hidden md:inline">End Turn</span>
                    </button>
                )}
             </div>
        </div>

        {/* Map Area - Grows to fill available space, centers square map */}
        <div className="flex-1 w-full flex items-center justify-center bg-[#1a1614] shadow-inner overflow-hidden relative">
            {/* The wrapper ensures the aspect ratio is maintained but maximized */}
            <div className="flex items-center justify-center w-full h-full p-1 md:p-4">
                 <div className="aspect-square w-full h-full max-w-[80vh] max-h-full mx-auto">
                    <Battlefield gameState={gameState} onTileClick={handleTileClick} validMoves={validMoves} validTargets={validTargets} />
                 </div>
            </div>
        </div>
        
        {/* Bottom Panel - Fixed Height for Controls */}
        <div className="w-full shrink-0 min-h-[120px] md:min-h-[140px] bg-[#1c1917] border-t border-[#3e342b] z-30 flex items-center justify-center px-2 py-1 md:px-4 md:py-2 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
            {selectedUnit ? (
                <div className="flex gap-2 w-full max-w-4xl items-stretch h-full overflow-x-auto snap-x">
                     {/* Unit Info Card - Optimized for space */}
                     <div className="flex-[3] sm:flex-[2] bg-[#2b241b] border border-[#5c4d3c] p-1.5 md:p-2 rounded-sm text-[#f3e5d0] shadow-lg flex gap-2 items-center min-w-[180px] snap-center">
                        <div className="bg-[#1c1917] p-1 rounded-sm border border-[#443a2f] shrink-0">
                            <UnitIcon type={selectedUnit.type} faction={selectedUnit.faction} size={window.innerWidth < 640 ? 40 : 54} />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col justify-center">
                            <h4 className="font-bold text-sm md:text-lg serif-font text-[#fbbf24] truncate leading-tight">{selectedUnit.name}</h4>
                            <div className="text-[10px] md:text-[11px] text-[#a8a29e] grid grid-cols-2 gap-x-1 mt-1 leading-tight w-full">
                                <div className="whitespace-nowrap"><span className="text-[#665c4e] font-bold">HP</span> {selectedUnit.currentHealth}</div>
                                <div className="whitespace-nowrap"><span className="text-[#665c4e] font-bold">MV</span> {selectedUnit.movement}</div>
                                <div className="whitespace-nowrap"><span className="text-[#665c4e] font-bold">ATK</span> {selectedUnit.attack}</div>
                                <div className="whitespace-nowrap"><span className="text-[#665c4e] font-bold">RNG</span> {selectedUnit.range}</div>
                            </div>
                            <div className="flex gap-1 mt-1 flex-wrap">
                                {selectedUnit.formation !== 'line' && <div className="text-[8px] text-yellow-500 uppercase border border-yellow-900 px-1 rounded bg-yellow-900/20 whitespace-nowrap">{selectedUnit.formation}</div>}
                                {selectedUnit.modifiers.suppressed && <div className="text-[8px] text-red-400 uppercase font-bold animate-pulse whitespace-nowrap">SUPPRESSED</div>}
                            </div>
                        </div>
                    </div>

                    {/* Ability Bar - Improved touch targets */}
                    {selectedUnit.faction === Faction.COALITION && !selectedUnit.hasAttacked && !selectedUnit.modifiers.suppressed && (
                        <div className="flex-[4] flex gap-1 items-center bg-[#2b241b] border border-[#5c4d3c] p-1 rounded-sm shadow-lg overflow-x-auto scrollbar-thin snap-center min-w-0">
                            {selectedUnit.abilities.map(ability => (
                                <button 
                                    key={ability.id} 
                                    onClick={() => handleAbilityClick(selectedUnit.id, ability.id)} 
                                    disabled={ability.currentCooldown > 0} 
                                    className={`
                                        group relative flex flex-col items-center justify-center p-1 rounded 
                                        min-w-[56px] md:min-w-[64px] h-full shrink-0 border transition-all active:scale-95 
                                        ${ability.isActive ? 'bg-yellow-900/50 border-yellow-500' : 'bg-[#1c1917] border-[#443a2f] active:bg-[#3e342b] hover:bg-[#3e342b]'}
                                        ${ability.currentCooldown > 0 ? 'opacity-50 cursor-not-allowed' : ''}
                                    `}
                                >
                                    <span className="text-xl md:text-2xl mb-1">{ability.icon}</span>
                                    <span className="text-[8px] uppercase font-bold text-[#d6cbb6] text-center leading-tight w-full truncate px-0.5">{ability.name}</span>
                                    {ability.currentCooldown > 0 && <span className="text-[8px] text-red-400 font-bold">{ability.currentCooldown}T</span>}
                                    
                                    {/* Tooltip */}
                                    <div className="absolute bottom-full mb-2 hidden group-hover:block w-32 bg-[#1c1917] border border-[#5c4d3c] text-[#d6cbb6] text-[10px] p-2 rounded shadow-xl z-50 pointer-events-none">
                                        <div className="font-bold text-[#fbbf24] mb-1">{ability.name}</div>
                                        {ability.description}
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            ) : (
                <div className="text-[#5c4d3c] text-xs md:text-sm uppercase tracking-widest italic font-bold">Select a unit to command</div>
            )}
        </div>
      </div>

      {gameState.gameOver && showDispatch && (
         <Dispatch 
           winner={gameState.winner!} 
           scenarioName={currentScenario?.name || 'Unknown'}
           battleDate={currentScenario?.date || 'Unknown Date'} 
           stats={gameState.statistics} 
           victoryType={gameState.victoryType || 'Conclusion'}
           onClose={() => setShowScenarioSelect(true)}
         />
      )}
    </div>
  );
};
