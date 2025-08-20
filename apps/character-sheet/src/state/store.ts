import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { nanoid } from 'nanoid'
import type { Character, CharacterEntry, Stats, ActiveEffect } from '../types'
import {
  xpToNext, LEVEL_CAP, STAT_CAP, maxHP, HEALTH_FLASK_HEAL_PCT, healPercent,
  weaponSlotsCount, itemSlotsCount, damageNegationPct, spellSlots,
  upgradeDieBySurges, computeSpellFlatBonus,
  applyItemStatBonuses, applyBuffStatBonuses,
  extraDRPctFromItems, extraDRPctFromBuffs
} from '../logic/scaling'
import { ITEMS } from '../data/items'
import { WEAPONS } from '../data/weapons'
import { SPELLS } from '../data/spells'

/* ---------- helpers to make a new character/entry ---------- */

function freshCharacter(name = 'New Adventurer'): Character {
  const baseStats: Stats = { STR: 5, DEX: 5, INT: 5, ARC: 5, FTH: 5, VIG: 5, MND: 5, END: 5 }
  const baseHP  = maxHP(baseStats.VIG)
  const health = ITEMS.find(i => i.id === 'item.health-tonic') || ITEMS.find(i => i.name === 'Health Tonic')

  return {
    name,
    level: 1,
    xp: 0,
    availablePoints: 20,
    stats: baseStats,
    weaponSlots: Array.from({ length: weaponSlotsCount(baseStats.END) }, () => null),
    itemSlots:   Array.from({ length: itemSlotsCount(baseStats.MND) }, () => null),
    currentHP: baseHP,
    armorBonus: 0,

    // Spells & runtime
    currentSpellSlots: spellSlots(baseStats.MND),
    grimoireSpells: [],
    activeEffects: [],
    currentRound: 1,
    combatLog: [],

    // Inventory
    inventoryItems: health ? { [health.id]: 3 } : {},
    inventoryWeapons: [],

    attackBonus: 2,        // NEW
    spellcastingBonus: 2   // NEW
  }
}

function wrapEntry(data: Character, label?: string): CharacterEntry {
  const now = Date.now()
  return { id: nanoid(), label: label ?? data.name, createdAt: now, updatedAt: now, data }
}

/* ---------- normalize / migrate ---------- */

function normalizeCharacter(c: unknown): Character {
  const obj = (c ?? {}) as Partial<Character> & Record<string, unknown>
  const stats: Stats = obj?.stats ?? { STR:5, DEX:5, INT:5, ARC:5, FTH:5, VIG:5, MND:5, END:5 }
  const baseSlots = spellSlots(stats.MND)
  const weaponSlots = Array.isArray(obj?.weaponSlots)
    ? (obj.weaponSlots as (string|null)[])
    : Array.from({ length: weaponSlotsCount(stats.END) }, () => null)
  const itemSlotsArr = Array.isArray(obj?.itemSlots)
    ? (obj.itemSlots as (string|null)[])
    : Array.from({ length: itemSlotsCount(stats.MND) }, () => null)
  const armorBonus = typeof obj?.armorBonus === 'number' ? obj.armorBonus : 0

  return {
    name: typeof obj?.name === 'string' ? obj.name : 'New Adventurer',
    level: typeof obj?.level === 'number' ? obj.level : 1,
    xp: typeof obj?.xp === 'number' ? obj.xp : 0,
    availablePoints: typeof obj?.availablePoints === 'number' ? obj.availablePoints : 20,
    stats,
    weaponSlots,
    itemSlots: itemSlotsArr,
    armorBonus,
    currentHP: typeof obj?.currentHP === 'number' ? obj.currentHP : maxHP(stats.VIG),

    currentSpellSlots: typeof obj?.currentSpellSlots === 'number' ? obj.currentSpellSlots : baseSlots,
    grimoireSpells: Array.isArray(obj?.grimoireSpells) ? (obj.grimoireSpells as string[]) : [],
    activeEffects: Array.isArray(obj?.activeEffects) ? (obj.activeEffects as ActiveEffect[]) : [],
    currentRound: typeof obj?.currentRound === 'number' ? obj.currentRound : 1,
    combatLog: Array.isArray(obj?.combatLog) ? (obj.combatLog as string[]) : [],

    inventoryItems: (obj && typeof obj.inventoryItems === 'object' && obj.inventoryItems) ? (obj.inventoryItems as Record<string, number>) : {},
    inventoryWeapons: Array.isArray(obj?.inventoryWeapons) ? (obj.inventoryWeapons as string[]) : [],

    attackBonus: typeof obj?.attackBonus === 'number' ? obj.attackBonus : (2 + Math.floor(stats.STR / 10)),
    spellcastingBonus: typeof obj?.spellcastingBonus === 'number' ? obj.spellcastingBonus : (2 + Math.floor(stats.FTH / 10)),
  }
}

/* ---------- store type ---------- */

type Store = {
  characters: CharacterEntry[]
  activeId: string | null

  getActive: () => Character | null

  // roster mgmt
  createCharacter: (label?: string) => void
  duplicateCharacter: (id: string) => void
  deleteCharacter: (id: string) => void
  renameCharacter: (id: string, label: string) => void
  setActive: (id: string) => void
  exportActive: () => string
  importCharacter: (json: string) => { ok: boolean; error?: string }

  // spells
  addSpellToGrimoire: (spellId: string) => void
  removeSpellFromGrimoire: (spellId: string) => void
  castSpell: (spellId: string, level: number) => void
  setCurrentSpellSlots: (n: number) => void
  resetCurrentSpellSlots: () => void

  // mutations
  setName: (name: string) => void
  addXP: (amount: number) => void
  levelUpIfPossible: () => void
  allocate: (key: keyof Stats, delta: 1 | -1) => void
  equipWeapon: (slot: number, weaponId: string | null) => void
  equipItem: (slot: number, itemId: string | null) => void

  // inventory
  addItemToInventory: (itemId: string, count?: number) => void
  addWeaponToInventory: (weaponId: string) => void
  useConsumable: (itemId: string) => void
  removeItemFromInventory: (itemId: string, count?: number) => void
  removeWeaponFromInventory: (weaponId: string) => void

  takeDamage: (amount: number) => void
  heal: (amount: number) => void
  advanceRound: () => void
  clearEffects: () => void

  resetAll: () => void
}

/* ---------- tiny helper ---------- */

function updateActive(get: () => Store, set: (p: Partial<Store>) => void, fn: (c: Character) => void) {
  const state = get()
  const id = state.activeId ?? state.characters[0]?.id ?? null
  const idx = id ? state.characters.findIndex(e => e.id === id) : -1
  if (idx === -1) {
    const entry = wrapEntry(freshCharacter())
    set({ characters: [entry], activeId: entry.id })
    return
  }
  const entry = { ...state.characters[idx] }
  const data = { ...entry.data }
  fn(data)
  entry.data = data
  entry.updatedAt = Date.now()
  const next = [...state.characters]
  next[idx] = entry
  set({ characters: next })
}

/* ---------- store ---------- */

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      characters: [wrapEntry(freshCharacter())],
      activeId: null,

      getActive: () => {
        const s = get()
        const id = s.activeId ?? s.characters[0]?.id ?? null
        const entry = id ? s.characters.find(e => e.id === id) : undefined
        return entry ? entry.data : null
      },

      /* roster */

      createCharacter(label) {
        const entry = wrapEntry(freshCharacter(label ?? 'New Adventurer'), label)
        set({ characters: [...get().characters, entry], activeId: entry.id })
      },

      duplicateCharacter(id) {
        const s = get()
        const src = s.characters.find(e => e.id === id)
        if (!src) return
        const clone = wrapEntry({ ...src.data, name: `${src.data.name} (Copy)` }, `${src.label} (Copy)`)
        set({ characters: [...s.characters, clone], activeId: clone.id })
      },

      deleteCharacter(id) {
        const s = get()
        const chars = s.characters.filter(e => e.id !== id)
        if (chars.length === 0) {
          const entry = wrapEntry(freshCharacter())
          set({ characters: [entry], activeId: entry.id })
          return
        }
        let activeId = s.activeId
        if (activeId === id) activeId = chars[0].id
        set({ characters: chars, activeId })
      },

      renameCharacter(id, label) {
        const s = get()
        const idx = s.characters.findIndex(e => e.id === id)
        if (idx === -1) return
        const next = [...s.characters]
        next[idx] = { ...next[idx], label, updatedAt: Date.now() }
        set({ characters: next })
      },

      setActive(id) { set({ activeId: id }) },

      exportActive() {
        const s = get()
        const id = s.activeId ?? s.characters[0]?.id
        const entry = id ? s.characters.find(e => e.id === id) : undefined
        return entry ? JSON.stringify(entry, null, 2) : ''
      },

      importCharacter(json) {
        try {
          const parsed: unknown = JSON.parse(json)
          let entry: CharacterEntry
          if (parsed && typeof parsed === 'object' && 'data' in parsed) {
            const p = parsed as Omit<CharacterEntry, 'id' | 'createdAt' | 'updatedAt'>
            entry = { ...p, id: nanoid(), createdAt: Date.now(), updatedAt: Date.now() }
          } else {
            entry = wrapEntry(normalizeCharacter(parsed))
          }
          set({ characters: [...get().characters, entry], activeId: entry.id })
          return { ok: true }
        } catch (e) {
          const error = e instanceof Error ? e.message : 'Invalid JSON'
          return { ok: false, error }
        }
      },

      /* spells */

      addSpellToGrimoire(spellId) {
        updateActive(get, set, c => {
          if (!c.grimoireSpells.includes(spellId)) c.grimoireSpells = [...c.grimoireSpells, spellId]
        })
      },

      removeSpellFromGrimoire(spellId) {
        updateActive(get, set, c => {
          c.grimoireSpells = c.grimoireSpells.filter(id => id !== spellId)
        })
      },

      setCurrentSpellSlots(n) {
        updateActive(get, set, c => { c.currentSpellSlots = Math.max(0, Math.floor(n)) })
      },

      resetCurrentSpellSlots() {
        updateActive(get, set, c => { c.currentSpellSlots = spellSlots(c.stats.MND) })
      },

      castSpell(spellId, level) {
        updateActive(get, set, c => {
          const sp = SPELLS.find(s => s.id === spellId)
          const lvl = Math.max(1, Math.floor(level))
          if (!sp) return

          // ensure field exists for very old saves
          if (typeof c.currentSpellSlots !== 'number') c.currentSpellSlots = spellSlots(c.stats.MND)

          if (c.currentSpellSlots < lvl) return
          c.currentSpellSlots -= lvl

          const die = upgradeDieBySurges(sp.baseDie, c.stats.FTH)
          const flat = computeSpellFlatBonus(die, c.stats.FTH)

          if (sp.kind === 'heal') {
            // Manual healing: do not change HP automatically.
            // Still consumes spell slots (we already decremented above).
            const text = `${sp.name} (Lv ${lvl}) — heals ${die} + ${flat * lvl} HP (apply manually).`
            c.combatLog = [text, ...(c.combatLog ?? [])].slice(0, 50)
          } else if (sp.kind === 'shield' || sp.kind === 'buff') {
            const rounds = Math.max(1, (sp.durationBase ?? 2) * lvl)
            const range  = (sp as any).range ?? 'touch'
            const effect = (sp as any).effectText ?? sp.notes ?? 'beneficial effect'
            c.combatLog = [
              `${sp.name} (Lv ${lvl}) — ${effect}. Duration: ${rounds} rounds, Range: ${range}.`,
              ...(c.combatLog ?? []),
            ].slice(0, 50)
          
          
            // Do NOT add activeEffects anymore — buffs are manual tracking now.
          } else {
            const bonus = flat * lvl
            c.combatLog = [`Cast ${sp.name} (Lv ${lvl}): ${die} + ${bonus} ${sp.element ?? 'arcane'}`, ...(c.combatLog ?? [])].slice(0, 50)
          }
        })
      },

      /* character mutations */

      setName(name) {
        updateActive(get, set, c => { c.name = name })
      },

      addXP(amount) {
        updateActive(get, set, c => { c.xp += Math.max(0, amount) })
      },

      levelUpIfPossible() {
        updateActive(get, set, c => {
          while (c.level < LEVEL_CAP) {
            const needed = xpToNext(c.level)
            if (c.xp >= needed) {
              c.xp -= needed
              c.level += 1
              c.availablePoints += 1
            } else break
          }
        })
      },

      allocate(key, delta) {
        updateActive(get, set, c => {
          if (delta === 1) {
            if (c.availablePoints <= 0 || c.stats[key] >= STAT_CAP) return
            c.stats[key] += 1
            c.availablePoints -= 1
          } else {
            if (c.stats[key] <= 0) return
            c.stats[key] -= 1
            c.availablePoints += 1
          }

          // clamp HP to new max if VIG changed
          const mx = maxHP(c.stats.VIG)
          if (c.currentHP > mx) c.currentHP = mx

          // resize weapon slots based on END
          const desiredW = weaponSlotsCount(c.stats.END)
          if (desiredW !== c.weaponSlots.length) {
            const nextW = c.weaponSlots.slice(0, desiredW)
            while (nextW.length < desiredW) nextW.push(null)
            c.weaponSlots = nextW
          }

          // clamp current spell slots to base max (UI can refill to item-boosted)
          const baseMaxSlots = spellSlots(c.stats.MND)
          if (c.currentSpellSlots > baseMaxSlots) c.currentSpellSlots = baseMaxSlots

          // recompute attack/spellcasting bonuses from STR/FTH (start at +2)
          c.attackBonus = 2 + Math.floor(c.stats.STR / 10)
          c.spellcastingBonus = 2 + Math.floor(c.stats.FTH / 10)
        })
      },

      equipWeapon(slot, weaponId) {
        updateActive(get, set, c => {
          if (slot < 0 || slot >= c.weaponSlots.length) return
          const slots = [...c.weaponSlots]
          slots[slot] = weaponId
          c.weaponSlots = slots
        })
      },

      equipItem(slot, itemId) {
        updateActive(get, set, c => {
          if (slot < 0 || slot >= c.itemSlots.length) return
          const slots = [...c.itemSlots]
          slots[slot] = itemId
          c.itemSlots = slots
        })
      },

      /* inventory */

      addItemToInventory(itemId, count = 1) {
        updateActive(get, set, c => {
          const next = { ...c.inventoryItems }
          next[itemId] = (next[itemId] ?? 0) + Math.max(1, count)
          c.inventoryItems = next
        })
      },

      addWeaponToInventory(weaponId) {
        updateActive(get, set, c => {
          if (!WEAPONS.some(w => w.id === weaponId)) return
          if (c.inventoryWeapons.includes(weaponId)) return
          c.inventoryWeapons = [...c.inventoryWeapons, weaponId]
        })
      },

      useConsumable(itemId) {
        updateActive(get, set, c => {
          const count = c.inventoryItems[itemId] ?? 0
          if (count <= 0) return
          const it = ITEMS.find(i => i.id === itemId)
          if (!it) return

          if (it.name === 'Health Tonic') {
            const mx = maxHP(c.stats.VIG)
            c.currentHP = healPercent(c.currentHP, mx, HEALTH_FLASK_HEAL_PCT)
          }

          const next = { ...c.inventoryItems }
          next[itemId] = count - 1
          if (next[itemId] <= 0) delete next[itemId]
          c.inventoryItems = next
        })
      },

      removeItemFromInventory(itemId, count = 1) {
        updateActive(get, set, c => {
          const newCount = (c.inventoryItems[itemId] ?? 0) - Math.max(1, Math.floor(count))
          if (newCount <= 0) {
            const next = { ...c.inventoryItems }
            delete next[itemId]
            c.inventoryItems = next
            c.itemSlots = c.itemSlots.map(id => (id === itemId ? null : id))
          } else {
            c.inventoryItems = { ...c.inventoryItems, [itemId]: newCount }
          }
        })
      },

      removeWeaponFromInventory(weaponId) {
        updateActive(get, set, c => {
          const idx = c.inventoryWeapons.indexOf(weaponId)
          if (idx >= 0) {
            const next = [...c.inventoryWeapons]
            next.splice(idx, 1)
            c.inventoryWeapons = next
          }
          c.weaponSlots = c.weaponSlots.map(id => (id === weaponId ? null : id))
        })
      },

      takeDamage(amount) {
        updateActive(get, set, c => {
          const raw = Math.max(0, Math.floor(Number(amount) || 0))

          // Build equipped items list limited by current item slots
          const equippedItems = c.itemSlots
            .slice(0, itemSlotsCount(c.stats.MND))
            .map((id: string | null) => (id ? ITEMS.find(i => i.id === id) ?? null : null))
            .filter((x): x is NonNullable<typeof x> => Boolean(x))

          // Effective stats after item & buff bonuses
          const effStats = applyBuffStatBonuses(
            applyItemStatBonuses(c.stats, equippedItems),
            c.activeEffects ?? []
          )

          const drFromEnd   = damageNegationPct(effStats.END)
          const drFromItems = extraDRPctFromItems(equippedItems)
          const drFromBuffs = extraDRPctFromBuffs(c.activeEffects ?? [])
          let totalDR = drFromEnd + drFromItems + drFromBuffs

          // Clamp to avoid full immunity unless deliberately allowed later
          totalDR = Math.max(0, Math.min(90, totalDR))

          const taken = Math.ceil(raw * (1 - totalDR / 100))
          c.currentHP = Math.max(0, c.currentHP - taken)

          // Optional combat log entry
          c.combatLog = [
            `Incoming ${raw}, DR ${totalDR}% ⇒ ${taken} taken`,
            ...(Array.isArray(c.combatLog) ? c.combatLog : [])
          ].slice(0, 50)
        })
      },

      heal(amount) {
        updateActive(get, set, c => {
          const healed = Math.max(0, Math.floor(Number(amount) || 0))
          const mx = maxHP(c.stats.VIG)
          c.currentHP = Math.min(mx, c.currentHP + healed)
          c.combatLog = [
            `Healed ${healed} HP (manual heal).`,
            ...(c.combatLog ?? [])
          ].slice(0, 50)
        })
      },

      advanceRound() {
        updateActive(get, set, c => {
          c.currentRound += 1
          c.activeEffects = (c.activeEffects ?? [])
            .map(e => ({ ...e, roundsLeft: e.roundsLeft - 1 }))
            .filter(e => e.roundsLeft > 0)
        })
      },

      clearEffects() {
        updateActive(get, set, c => { c.activeEffects = [] })
      },

      resetAll() {
        const entry = wrapEntry(freshCharacter())
        set({ characters: [entry], activeId: entry.id })
      },
    }),
    {
      name: 'aether-engine-roster',
      storage: createJSONStorage(() => localStorage),
      migrate: (persisted: unknown) => {
        // very old single-character shape
        if (persisted && typeof persisted === 'object' && 'chr' in persisted && !('characters' in persisted)) {
          const old = (persisted as { chr: Character }).chr
          const entry = wrapEntry(normalizeCharacter(old))
          return { characters: [entry], activeId: entry.id }
        }
        // current roster shape: normalize every entry.data
        if (persisted && typeof persisted === 'object' && 'characters' in persisted) {
          const obj = persisted as { characters: any[]; activeId: string | null }
          const fixed = (obj.characters ?? []).map((e: any) => {
            const data = normalizeCharacter(e?.data ?? e)
            return { ...e, data }
          })
          let activeId = obj.activeId
          if (!activeId || !fixed.some(e => e.id === activeId)) activeId = fixed[0]?.id ?? null
          return { characters: fixed, activeId }
        }
        return persisted as unknown
      },
    }
  )
)