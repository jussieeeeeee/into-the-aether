export type Die = 'd4' | 'd6' | 'd8' | 'd10' | 'd12';

export type DamageType =
  | 'slashing' | 'piercing' | 'bludgeoning'
  | 'fire' | 'cold' | 'lightning' | 'radiant' | 'necrotic'
  | 'acid' | 'thunder' | 'psychic';

export type WeaponType = 'melee' | 'ranged' | 'thrown';

export interface Weapon {
  id: string;
  name: string;
  baseDie: Die;
  damageType: DamageType;
  isMagical?: boolean;
  element?: Exclude<DamageType, 'slashing' | 'piercing' | 'bludgeoning'>;
  notes?: string;
  tags?: string[];
  weightKg?: number;
  weaponType?: WeaponType;   // display category: melee / ranged / thrown
  rangeFt?: number;          // effective range in feet (melee defaults to 5, reach to 10)
}

export interface Item {
  id: string;
  name: string;
  description: string;
  tags?: string[];                 // e.g., ['consumable'], ['talisman'], ['armor']

  // Optional mechanical bonuses while EQUIPPED in an item slot
  bonusStats?: Partial<Stats>;      // e.g., { STR: 5, END: 5 }
  bonusSpellSlots?: number;         // e.g., +1 from Moon Stone
  bonusDamageNegationPct?: number;  // flat % added to DR from armor
  bonusArmorClass?: number;         // <-- NEW: flat AC from armor items
  weightKg?: number;            // carry weight when in inventory or equipped
}

export interface Spell {
  id: string;
  name: string;
  baseDie: Die; // d4..d12
  element?: Exclude<DamageType, 'slashing' | 'piercing' | 'bludgeoning'>;
  notes?: string;
  tags?: string[];
  kind?: 'damage' | 'heal' | 'buff' | 'shield';
  durationBase?: number;              // rounds per level
  statBonus?: Partial<Stats>;         // per-level stat bonus
  drBonusPct?: number;                // per-level DR bonus
  effectText?: string;
  range?: string;
}

export interface ActiveEffect {
  id: string;
  sourceId: string; // spell id
  name: string;
  roundsLeft: number;
  statBonus?: Partial<Stats>;
  drBonusPct?: number;
}


export interface Stats {
  STR: number; DEX: number; INT: number; ARC: number; FTH: number; VIG: number; MND: number; END: number;
}

export interface Character {
  name: string;
  level: number;
  xp: number;
  availablePoints: number;
  stats: Stats;
  armorBonus: number // total AC bonus from armor
  weaponSlots: (string | null)[];
  itemSlots: (string | null)[];
  currentSpellSlots: number;
  grimoireSpells: string[];
  activeEffects: ActiveEffect[];
  currentRound: number;
  combatLog: string[];



  // NEW
  currentHP: number;
  inventoryItems: Record<string, number>; // itemId -> count
  inventoryWeapons: string[];   
  
  attackBonus: number          // NEW
  spellcastingBonus: number    // NEW// weapon ids
}

export interface CharacterEntry {
  id: string;
  label: string;
  createdAt: number;
  updatedAt: number;
  data: Character;
}