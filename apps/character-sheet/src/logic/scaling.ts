import type { Die, ActiveEffect, Stats as _Stats, Item as _Item } from '../types'

export const LEVEL_CAP = 200
export const STAT_CAP = 99

// ===== XP curve =====
export function xpToNext(level: number): number {
  return 300 * level
}

// ===== Dice helpers =====
const DIE_ORDER: Die[] = ['d4', 'd6', 'd8', 'd10', 'd12']

export function dieAvg(d: Die): number {
  switch (d) {
    case 'd4': return 2.5
    case 'd6': return 3.5
    case 'd8': return 4.5
    case 'd10': return 5.5
    case 'd12': return 6.5
  }
}

export function nextDie(d: Die): Die {
  const i = DIE_ORDER.indexOf(d)
  return DIE_ORDER[Math.min(i + 1, DIE_ORDER.length - 1)]
}

export function surgeCount(statValue: number): number {
  return (statValue >= 80) ? 3 : (statValue >= 60) ? 2 : (statValue >= 30) ? 1 : 0
}

export function upgradeDieBySurges(base: Die, statValue: number): Die {
  let surges = 0
  if (statValue >= 30) surges++
  if (statValue >= 60) surges++
  if (statValue >= 80) surges++
  let result = base
  for (let i = 0; i < surges; i++) result = nextDie(result)
  return result
}

// ===== Core multipliers =====
export function statMultiplier(statValue: number): number {
  return 1 + (statValue / 50)
}

// ===== Weapons / Melee =====
export function computeMeleeFlatBonus(physicalDie: Die, STR: number): number {
  return Math.floor(dieAvg(physicalDie) * statMultiplier(STR))
}

export function computeArcaneBonus(baseDie: Die, ARC: number): number {
  // ARC bonus uses ARC-upgraded die for flavor parity.
  const arcDie = upgradeDieBySurges(baseDie, ARC)
  return Math.floor(dieAvg(arcDie) * (ARC / 50))
}

// ===== Derived Systems =====
export const BASE_HP = 10
export const HP_PER_VIG = 1
export const SURGE_HP_BONUS = 20

export function maxHP(VIG: number): number {
  const surges = surgeCount(VIG)
  return BASE_HP + (VIG * HP_PER_VIG) + (surges * SURGE_HP_BONUS)
}

export const FEET_PER_TILE = 5
export const BASE_MOVEMENT_FEET = 6 * FEET_PER_TILE // 30 ft base (6 tiles)

/**
 * Movement in feet. Always increases in 5 ft increments (1 tile = 5 ft).
 * +1 tile per 10 DEX, plus +1 tile per DEX surge (30/60/80).
 */
export function movementFeet(DEX: number): number {
  const bonusTiles = Math.floor(DEX / 10) + surgeCount(DEX)
  return BASE_MOVEMENT_FEET + (bonusTiles * FEET_PER_TILE)
}

/** Backward-compat: movement expressed in tiles (rounded down). */
export function movementTiles(DEX: number): number {
  return Math.floor(movementFeet(DEX) / FEET_PER_TILE)
}

export const BASE_SPELL_SLOTS = 3
export function spellSlots(MND: number): number {
  return BASE_SPELL_SLOTS + Math.floor(MND / 10)
}

export function spellDieFromMind(base: Die, MND: number): Die {
  return upgradeDieBySurges(base, MND)
}

export function spellFlatFromFaith(spellDie: Die, FTH: number): number {
  return Math.floor(dieAvg(spellDie) * statMultiplier(FTH))
}

export const BASE_LOAD_KG = 30
export function equipLoadKg(END: number): number {
  return BASE_LOAD_KG + (END * 2)
}

export function damageNegationPct(END: number): number {
  return Math.floor(END / 5) + (surgeCount(END) * 5)
}

export function knowledgeBonus(INT: number): number {
  return Math.floor(INT / 2)
}

export const HEALTH_FLASK_HEAL_PCT = 0.20
export function healPercent(current: number, max: number, pct: number): number {
  const amount = Math.floor(max * pct)
  return Math.min(max, current + amount)
}

/** Weapon slots scale with Endurance: 2 base, +1 at 30 END, +1 at 60 END (max 4). */
export function weaponSlotsCount(endurance: number): number {
  const extra = Math.floor(Math.max(0, endurance) / 30)
  return Math.min(4, 2 + extra)
}

/** Item slots scale with Mind: start 1, up to 6 at MND 99. */
export function itemSlotsCount(mind: number): number {
  // 1 at 0..19, 2 at 20..39, 3 at 40..59, 4 at 60..79, 5 at 80..98, 6 at 99
  return Math.min(6, 1 + Math.floor((Math.max(0, mind) + 1) / 20))
}

// ------- Item-derived bonuses (Stat / Spell Slots / DR) -------
export function applyItemStatBonuses(base: _Stats, equippedItems: _Item[]): _Stats {
  const acc: _Stats = { ...base }
  for (const it of equippedItems) {
    if (it?.bonusStats) {
      for (const k of Object.keys(it.bonusStats) as (keyof _Stats)[]) {
        acc[k] = (acc[k] ?? 0) + (it.bonusStats[k] ?? 0)!
      }
    }
  }
  return acc
}

/** Extra spell slots granted by equipped items. */
export function extraSpellSlotsFromItems(equippedItems: _Item[]): number {
  return equippedItems.reduce((n, it) => n + (it.bonusSpellSlots ?? 0), 0)
}

/** Extra Damage Negation % granted by equipped items (armor, etc.). */
export function extraDRPctFromItems(equippedItems: _Item[]): number {
  return equippedItems.reduce((n, it) => n + (it.bonusDamageNegationPct ?? 0), 0)
}

// ------- Spell helpers -------
/** Mind gates spell level: 10→Lv1, 20→Lv2, ... (caps at 9). */
export function spellLevelCapFromMind(mind: number): number {
  return Math.max(0, Math.min(9, Math.floor(mind / 10)))
}

/** Flat spell bonus from Faith: simple +1 per 10 FTH plus +surge bonus. */
export function computeSpellFlatBonus(_die: Die, faith: number): number {
  const tiers = Math.floor(faith / 10) // +1 per 10 FTH baseline
  const surges = (faith >= 80 ? 3 : faith >= 60 ? 2 : faith >= 30 ? 1 : 0)
  return Math.max(0, tiers + surges)
}

// ------- Active effect helpers (buffs/shields) -------
export function applyBuffStatBonuses(base: _Stats, effects: ActiveEffect[]): _Stats {
  let acc: _Stats = { ...base }
  for (const e of effects) {
    if (e.statBonus) {
      for (const k of Object.keys(e.statBonus) as (keyof _Stats)[]) {
        acc[k] = (acc[k] ?? 0) + (e.statBonus[k] ?? 0)!
      }
    }
  }
  return acc
}

export function extraDRPctFromBuffs(effects: ActiveEffect[]): number {
  return effects.reduce((n, e) => n + (e.drBonusPct ?? 0), 0)
}

export function extraMovementTilesFromBuffs(effects: any[]): number {
  try {
    return (effects as any[]).reduce((n, e) => n + (e?.movementBonusTiles ?? 0), 0)
  } catch {
    return 0
  }
}

export function extraDieUpgradesFromBuffs(effects: any[]): number {
  try {
    return (effects as any[]).reduce((n, e) => n + (e?.extraDieUpgrades ?? 0), 0)
  } catch {
    return 0
  }
}

export function knowledgeMultiplierFromBuffs(effects: any[]): number {
  try {
    return (effects as any[]).reduce((mul, e) => mul * (e?.knowledgeMultiplier ?? 1), 1)
  } catch {
    return 1
  }
}

export function armorClass(END: number, armorBonus: number): number {
  return 8 + Math.floor(END / 10) + armorBonus
}

export function sumArmorACFromItems(equippedItems: _Item[]): number {
  return equippedItems.reduce((n, it) => n + (it.bonusArmorClass ?? 0), 0)
}

export function movementPenaltyFeetForLoad(currentKg: number, capacityKg: number): number {
  if (capacityKg <= 0) return 0
  const ratio = currentKg / capacityKg
  if (ratio >= 1) return 15
  if (ratio >= 0.8) return 10
  if (ratio >= 0.6) return 5
  return 0
}