import { useState } from 'react'
import { useStore } from '../state/store'
import type { Stats } from '../types'
import { ITEMS } from '../data/items'
import {
  xpToNext,
  maxHP,
  movementFeet,
  spellSlots,
  equipLoadKg,
  damageNegationPct,
  knowledgeBonus,
  applyItemStatBonuses,
  applyBuffStatBonuses,
  itemSlotsCount,
  extraSpellSlotsFromItems,
  extraDRPctFromItems,
  extraDRPctFromBuffs,
  knowledgeMultiplierFromBuffs,
  armorClass,
  sumArmorACFromItems,
  movementPenaltyFeetForLoad,
} from '../logic/scaling'

export default function PlayerStatsPage() {
  const { characters, activeId, allocate, addXP, levelUpIfPossible, takeDamage, heal, setCurrentSpellSlots } = useStore()
  const activeEntry = characters.find(e => e.id === (activeId ?? characters[0]?.id)) ?? characters[0]
  const chr = activeEntry?.data

  const [dmgIn, setDmgIn] = useState(10)
  const [healIn, setHealIn] = useState(10)

  if (!chr) {
    return (
      <div className="panel">
        <h2>No character selected</h2>
        <p className="small">Create or select one on the <strong>Characters</strong> page.</p>
      </div>
    )
  }

  const nextXP = xpToNext(chr.level)

  // Equipped items (limited by current MND slots)
  const equippedItems = chr.itemSlots
    .slice(0, itemSlotsCount(chr.stats.MND))
    .map((id: string | null) => (id ? ITEMS.find(i => i.id === id) ?? null : null))
    .filter((x): x is NonNullable<typeof x> => Boolean(x))

  const activeBuffs = chr.activeEffects ?? []

  // Effective stats: base -> items -> buffs
  const effStats: Stats = applyBuffStatBonuses(
    applyItemStatBonuses(chr.stats, equippedItems),
    activeBuffs
  )
  const armorFromItems = sumArmorACFromItems(equippedItems)
  const ac = armorClass(effStats.END, (chr.armorBonus ?? 0) + armorFromItems)

  // Derived values (buff/item aware)
  const mxHP = maxHP(effStats.VIG)
  const moveFt = movementFeet(effStats.DEX)
  const loadKg = equipLoadKg(effStats.END)
  const know = Math.floor(knowledgeBonus(effStats.INT) * knowledgeMultiplierFromBuffs(activeBuffs))
  const drPct = damageNegationPct(effStats.END) + extraDRPctFromItems(equippedItems) + extraDRPctFromBuffs(activeBuffs)

  const baseSlots = spellSlots(effStats.MND)
  const slotBonus = extraSpellSlotsFromItems(equippedItems)
  const maxSlots = baseSlots + slotBonus

  const carriedItemsKg = Object.entries(chr.inventoryItems ?? {}).reduce((sum, [id, count]) => {
    const it = ITEMS.find(x => x.id === id)
    return sum + ((it?.weightKg ?? 0) * count)
  }, 0)
  const carriedWeaponsKg = (chr.inventoryWeapons ?? []).reduce((sum, wid) => {
    const w = (WEAPONS as any)?.find?.((x: any) => x.id === wid)
    return sum + (w?.weightKg ?? 0)
  }, 0)
  const carriedKg = Math.round((carriedItemsKg + carriedWeaponsKg) * 10) / 10
  const movePenalty = movementPenaltyFeetForLoad(carriedKg, loadKg)
  const moveFtAdj = Math.max(0, moveFt - movePenalty)

  return (
    <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
      <div className="panel">
        <h2>Level & XP</h2>
        <div className="kv">
          <div>Level</div><div>{chr.level}</div>
          <div>XP</div><div>{chr.xp} / {nextXP}</div>
          <div>Unspent Points</div><div>{chr.availablePoints}</div>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button onClick={() => addXP(300)}>+300 XP</button>
          <button onClick={() => addXP(1000)}>+1000 XP</button>
          <button onClick={levelUpIfPossible}>Level Up</button>
        </div>
      </div>

      <div className="panel">
        <h2>Derived</h2>
        <div className="kv">
          <div>Current HP</div><div>{chr.currentHP} / {mxHP}</div>
          <div>Armor Class (AC)</div><div>{ac}</div>
          <div>Movement</div><div>{moveFtAdj} ft {movePenalty ? <span className="small">(-{movePenalty} ft load)</span> : null}</div>
          <div>Spell Slots</div><div>{chr.currentSpellSlots} / {maxSlots}</div>
          <div>Equip Load</div><div>{carriedKg} / {loadKg} kg</div>
          <div>Damage Negation</div><div>{drPct}%</div>
          <div>Knowledge Bonus</div><div>+{know}</div>
          <div>Attack Bonus</div><div>+{chr.attackBonus}</div>
          <div>Spellcasting Bonus</div><div>+{chr.spellcastingBonus}</div>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button onClick={() => setCurrentSpellSlots(maxSlots)}>Rest (Refill Slots)</button>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <label className="small" htmlFor="incoming-dmg" style={{ marginRight: 8 }}>Incoming Damage</label>
          <input id="incoming-dmg" className="input" type="number" value={dmgIn} onChange={e => setDmgIn(parseInt(e.target.value || '0', 10))} style={{ width: 120 }} />
          <button onClick={() => takeDamage(dmgIn)}>Apply</button>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <label className="small" htmlFor="incoming-heal" style={{ marginRight: 8 }}>Heal Amount</label>
          <input id="incoming-heal" className="input" type="number" value={healIn} onChange={e => setHealIn(parseInt(e.target.value || '0', 10))} style={{ width: 120 }} />
          <button onClick={() => heal(healIn)}>Apply</button>
        </div>
      </div>

      <div className="panel" style={{ gridColumn: '1 / -1' }}>
        <h2>Allocate Stats</h2>
        {(Object.entries(chr.stats) as [keyof Stats, number][])?.map(([k, v]) => (
          <div key={k} className="stat">
            <div>{k}</div>
            <div>
              <button onClick={() => allocate(k, -1)}>-</button>
              <span style={{ padding: '0 8px' }}>{v}</span>
              <button onClick={() => allocate(k, 1)}>+</button>
            </div>
            <div className="small">Points left: {chr.availablePoints}</div>
          </div>
        ))}
      </div>
    </div>
  )
}