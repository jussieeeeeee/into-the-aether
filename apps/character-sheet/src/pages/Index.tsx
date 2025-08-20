import { useState } from 'react'
import { useStore } from '../state/store'
import { WEAPONS } from '../data/weapons'
import { ITEMS } from '../data/items'
import type { Stats } from '../types'
import { SPELLS } from '../data/spells'
import { spellLevelCapFromMind, computeSpellFlatBonus } from '../logic/scaling'
import {
  upgradeDieBySurges,
  computeMeleeFlatBonus,
  computeArcaneBonus,
  xpToNext,
  maxHP,
  movementFeet,
  spellSlots,
  equipLoadKg,
  damageNegationPct,
  knowledgeBonus,
  weaponSlotsCount,
  itemSlotsCount,
  applyItemStatBonuses,
  extraSpellSlotsFromItems,
  extraDRPctFromItems,
  armorClass,
  sumArmorACFromItems,
  movementPenaltyFeetForLoad,
} from '../logic/scaling'

export default function IndexPage() {
  const store = useStore()
  const { characters, activeId, setName, addXP, levelUpIfPossible, allocate, equipWeapon, takeDamage } = store
  const activeEntry =
    characters.find((e) => e.id === (activeId ?? characters[0]?.id)) ?? characters[0]
  const chr = activeEntry?.data || null

  // local UI state
  const [xpAdd, setXpAdd] = useState(300)
  const [dmgIn, setDmgIn] = useState(10)
  const [healIn, setHealIn] = useState(10)
  const [spellLevels, setSpellLevels] = useState<Record<string, number>>({})

  if (!chr) {
    return (
      <div className="panel">
        <h2>No character selected</h2>
        <p className="small">
          Go to <strong>Characters</strong> to create or select one.
        </p>
      </div>
    )
  }

  // derived from stats + items only (buffs are informational)
  const nextXP = xpToNext(chr.level)
  const slotWeapons = chr.weaponSlots.map(
    (id: string | null) => WEAPONS.find((w) => w.id === id) || null
  )
  const equippedItems = chr.itemSlots
    .slice(0, itemSlotsCount(chr.stats.MND))
    .map((id: string | null) => ITEMS.find((i) => i.id === id) || null)
    .filter((x): x is NonNullable<typeof x> => Boolean(x))

  const effStats: Stats = applyItemStatBonuses(chr.stats, equippedItems)

  const baseSlots = spellSlots(effStats.MND)
  const slotBonus = extraSpellSlotsFromItems(equippedItems)
  const maxSlots = baseSlots + slotBonus

  const hp = maxHP(effStats.VIG)
  const armorFromItems = sumArmorACFromItems(equippedItems)
const ac = armorClass(effStats.END, (chr.armorBonus ?? 0) + armorFromItems)
  const move = movementFeet(effStats.DEX)
  const load = equipLoadKg(effStats.END)
  const know = knowledgeBonus(effStats.INT)
  const dr = damageNegationPct(effStats.END) + extraDRPctFromItems(equippedItems)

  // Carried weight (inventory items and weapons)
  const carriedItemsKg = Object.entries(chr.inventoryItems ?? {}).reduce((sum, [id, count]) => {
    const it = ITEMS.find(x => x.id === id)
    return sum + ((it?.weightKg ?? 0) * count)
  }, 0)
  const carriedWeaponsKg = (chr.inventoryWeapons ?? []).reduce((sum, wid) => {
    const w = WEAPONS.find(x => x.id === wid)
    return sum + (w?.weightKg ?? 0)
  }, 0)
  const carriedKg = Math.round((carriedItemsKg + carriedWeaponsKg) * 10) / 10
  const movePenalty = movementPenaltyFeetForLoad(carriedKg, load)
  const moveAdj = Math.max(0, move - movePenalty)

  return (
    <div className="grid" style={{ gridTemplateColumns: '1.1fr 1fr' }}>
      {/* Character */}
      <div className="panel">
        <h2>Character</h2>
        <div className="kv">
          <div>Name</div>
          <div className="row">
            <input className="input" value={chr.name} onChange={(e) => setName(e.target.value)} />
            <button onClick={() => addXP(xpAdd)}>+ Add XP</button>
            <input
              className="input"
              type="number"
              value={xpAdd}
              onChange={(e) => setXpAdd(parseInt(e.target.value || '0', 10))}
              style={{ width: 100 }}
            />
            <button onClick={levelUpIfPossible}>Level Up</button>
          </div>

          <div>Level</div><div>{chr.level}</div>
          <div>XP</div><div>{chr.xp} / {nextXP} (to {chr.level + 1})</div>
          <div>Unspent Points</div><div>{chr.availablePoints}</div>
        </div>

        <hr />

        <h2>Stats</h2>
        {(
          [
            ['STR', 'Strength'],
            ['DEX', 'Dexterity'],
            ['INT', 'Intelligence'],
            ['ARC', 'Arcane'],
            ['FTH', 'Faith'],
            ['VIG', 'Vigor'],
            ['MND', 'Mind'],
            ['END', 'Endurance'],
          ] as const
        ).map(([key, label]) => (
          <div className="stat" key={key}>
            <div>{label}</div>
            <div>
              <button onClick={() => allocate(key as keyof Stats, -1)}>-</button>
              <span style={{ padding: '0 8px' }}>{chr.stats[key]}</span>
              <button onClick={() => allocate(key as keyof Stats, 1)}>+</button>
            </div>
            <div className="small">
              {key === 'STR' && <>Melee die upgrades @ 30/60/80</>}
              {key === 'DEX' && <>Speed &amp; stealth; +5 ft per 10 DEX (+1 per surge)</>}
              {key === 'INT' && <>Knowledge bonus +{Math.floor(chr.stats.INT / 2)}</>}
              {key === 'ARC' && <>Magical weapon bonus; die upgrades @ 30/60/80</>}
              {key === 'FTH' && <>Spell power multiplier; die upgrades for spells</>}
              {key === 'VIG' && <>Max HP scaling</>}
              {key === 'MND' && <>Spell slots +1 per 10; spell die upgrades</>}
              {key === 'END' && <>Carry &amp; damage negation</>}
            </div>
          </div>
        ))}

        <hr />

        <h2>Derived</h2>
        <div className="kv">
          <div>Current HP</div><div>{chr.currentHP} / {hp}</div>
          <div>Max HP</div><div>{hp}</div>
          <div>Armor Class (AC)</div><div>{ac}</div>
          <div>Movement</div><div>{moveAdj} ft {movePenalty ? <span className="small">(-{movePenalty} ft load)</span> : null}</div>
          <div>Equip Load</div><div>{carriedKg} / {load} kg</div>
          <div>Damage Negation</div><div>{dr}%</div>
          <div>Knowledge Bonus</div><div>+{know}</div>
          <div>Attack Bonus</div><div>+{chr.attackBonus}</div>
          <div>Spellcasting Bonus</div><div>+{chr.spellcastingBonus}</div>
          <div>Spell Slots</div><div>{chr.currentSpellSlots} / {maxSlots}</div>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button onClick={() => useStore.getState().setCurrentSpellSlots(maxSlots)}>
            Rest (Refill Slots)
          </button>
        </div>
        <div style={{ gridColumn: '1 / -1', marginTop: 8 }}>
          <div className="row">
            <label className="small" htmlFor="incoming-dmg" style={{ marginRight: 8 }}>
              Incoming Damage
            </label>
            <input
              id="incoming-dmg"
              className="input"
              type="number"
              value={dmgIn}
              onChange={(e) => setDmgIn(parseInt(e.target.value || '0', 10))}
              style={{ width: 120 }}
            />
            <button onClick={() => takeDamage(dmgIn)}>Apply</button>
          </div>
        </div>
        <div style={{ gridColumn: '1 / -1', marginTop: 8 }}>
          <div className="row">
            <label className="small" htmlFor="incoming-heal" style={{ marginRight: 8 }}>
              Heal Amount
            </label>
            <input
              id="incoming-heal"
              className="input"
              type="number"
              value={healIn}
              onChange={(e) => setHealIn(parseInt(e.target.value || '0', 10))}
              style={{ width: 120 }}
            />
            <button onClick={() => useStore.getState().heal(healIn)}>Apply</button>
          </div>
        </div>
      </div>

      {/* Loadout */}
      <div className="panel">
        <h2>Loadout</h2>

        {Array.from({ length: weaponSlotsCount(chr.stats.END) }).map((_, i: number) => {
          const w = slotWeapons[i] ?? null
          const stats = effStats
          const physicalDie = w ? upgradeDieBySurges(w.baseDie, stats.STR) : null
          const physicalFlat = w ? computeMeleeFlatBonus(physicalDie!, stats.STR) : 0
          const arcaneExtra = w && w.isMagical ? computeArcaneBonus(w.baseDie, stats.ARC) : 0

          return (
            <div key={i} className="panel" style={{ marginBottom: 12 }}>
              {w ? (
                <>
                  {/* Line 1: Name of weapon - dx + x (+ x magic type) aligned with Unequip on the right */}
                  <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <div>
                      <strong>{w.name}</strong> — <span className="dmg">{physicalDie} + {physicalFlat}</span>
                      {w.isMagical && <>
                        {' '}(<span className="dmg">+ {arcaneExtra}</span> {w.element ?? 'arcane'})
                      </>}
                    </div>
                    <button onClick={() => equipWeapon(i, null)}>Unequip</button>
                  </div>

                  {/* Line 2: Type: Ranged/Melee/Thrown x ft */}
                  <div className="small" style={{ marginTop: 4 }}>
                    {(() => {
                      const typeLabel = w.weaponType
                        ? w.weaponType.charAt(0).toUpperCase() + w.weaponType.slice(1)
                        : (w.tags?.includes('ranged') ? 'Ranged' : 'Melee')
                      const range = w.rangeFt ?? (w.tags?.includes('reach') ? 10 : 5)
                      return <>Type: {typeLabel} {range} ft</>
                    })()}
                  </div>
                </>
              ) : (
                <>
                  {/* Empty slot shows label but no Unequip */}
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <strong>Weapon Slot {i + 1}</strong>
                  </div>
                  <div className="small">No weapon equipped.</div>
                </>
              )}
            </div>
          )
        })}

        <hr />
        <h2>Item Slots</h2>
        {Array.from({ length: itemSlotsCount(chr.stats.MND) }).map((_, i: number) => {
          const itId = chr.itemSlots[i] ?? null
          const it = itId ? ITEMS.find((x) => x.id === itId) ?? null : null
          return (
            <div key={i} className="row" style={{ justifyContent: 'space-between' }}>
              <div><strong>Item Slot {i + 1}</strong> – {it ? it.name : <span className="small">Empty</span>}</div>
              <div className="row">
                <button onClick={() => useStore.getState().equipItem(i, null)}>Unequip</button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Spells */}
      <div className="panel" style={{ gridColumn: '1 / -1' }}>
        <h2>Spells</h2>

        <div className="row" style={{ marginBottom: 8 }}>
          <select id="add-spell-select" className="input" defaultValue="">
            <option value="" disabled>— Add spell —</option>
            {SPELLS.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
          </select>
          <button
            onClick={() => {
              const sel = document.getElementById('add-spell-select') as HTMLSelectElement | null
              const id = sel?.value || ''
              if (id) useStore.getState().addSpellToGrimoire(id)
            }}
          >
            Add Spell
          </button>
        </div>

        <div className="list">
          {chr.grimoireSpells.length === 0 && <div className="small">No spells learned.</div>}

          {chr.grimoireSpells.map((id) => {
            const sp = SPELLS.find((s) => s.id === id)
            if (!sp) return null

            // compute dice for damage/heal only
            const die  = upgradeDieBySurges(sp.baseDie, effStats.FTH)
            const flat = computeSpellFlatBonus(die, effStats.FTH)
            const cap  = Math.max(1, spellLevelCapFromMind(effStats.MND))

            const level = spellLevels[id] ?? 1
            const onChangeLevel = (n: number) => setSpellLevels((prev) => ({ ...prev, [id]: n }))

            let preview: string = ''
            let subline: string | null = null

            if (sp.kind === 'damage') {
              preview = `${die} + ${flat * level} ${sp.element ?? 'arcane'}`
              subline = sp.notes ?? null
            } else if (sp.kind === 'heal') {
              preview = `heals ${die} + ${flat * level} HP`
              subline = sp.notes ?? null
            } else {
              // SIMPLE BUFF OUTPUT
              const rounds = Math.max(1, (sp.durationBase ?? 2) * level)
              const effect = (sp as any).effectText ?? sp.notes ?? 'beneficial effect'
              const range  = (sp as any).range ?? 'touch'
              preview = effect
              subline = `Duration: ${rounds} rounds, Range: ${range}`
            }

            return (
              <div key={id} className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <strong>{sp.name}</strong> — {preview}
                  {subline && <div className="small">{subline}</div>}
                </div>
                <div className="row">
                  <select
                    className="input"
                    value={String(level)}
                    onChange={(e) => onChangeLevel(parseInt(e.target.value, 10))}
                  >
                    {Array.from({ length: cap }).map((_, i) => (
                      <option key={i + 1} value={String(i + 1)}>Lv {i + 1}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => {
                      if (level <= chr.currentSpellSlots) {
                        useStore.getState().castSpell(id, level)
                      }
                    }}
                  >
                    Cast
                  </button>
                  <button
                    onClick={() => useStore.getState().removeSpellFromGrimoire(id)}
                    style={{ marginLeft: 6 }}
                  >
                    Remove
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Inventory */}
      <div className="panel" style={{ gridColumn: '1 / -1' }}>
        <h2>Inventory</h2>

        <h3>Items</h3>
        <div className="row" style={{ marginBottom: 8 }}>
          <select id="add-item-select" className="input" defaultValue="">
            <option value="" disabled>— Add item —</option>
            {ITEMS.map((i) => (<option key={i.id} value={i.id}>{i.name}</option>))}
          </select>
          <button
            onClick={() => {
              const sel = document.getElementById('add-item-select') as HTMLSelectElement | null
              const id = sel?.value || ''
              if (id) useStore.getState().addItemToInventory(id, 1)
            }}
          >
            Add Item
          </button>
        </div>

        <div className="list">
          {Object.entries(chr.inventoryItems ?? {}).length === 0 && (
            <div className="small">No items in inventory.</div>
          )}
          {(Object.entries(chr.inventoryItems ?? {}) as [string, number][])?.map(([id, count]) => {
            const it = ITEMS.find((x) => x.id === id)
            if (!it) return null
            const isConsumable = it.tags?.includes('consumable')
            return (
              <div key={id} className="row" style={{ justifyContent: 'space-between' }}>
                <div><strong>{it.name}</strong> × {count}</div>
                <div className="row">
                  {isConsumable ? (
                    <>
                      <button onClick={() => useStore.getState().useConsumable(id)}>Use</button>
                      <button
                        onClick={() => {
                          useStore.getState().removeItemFromInventory(id, 1)
                        }}
                        style={{ marginLeft: 6 }}
                      >
                        Remove
                      </button>
                    </>
                  ) : (
                    <>
                      <select id={`equip-item-slot-${id}`} className="input" defaultValue={'0'} style={{ marginLeft: 8 }}>
                        {Array.from({ length: itemSlotsCount(chr.stats.MND) }).map((_, idx) => (
                          <option key={idx} value={String(idx)}>Slot {idx + 1}</option>
                        ))}
                      </select>
                      <button
                        onClick={() => {
                          const sel = document.getElementById(`equip-item-slot-${id}`) as HTMLSelectElement | null
                          const slot = sel ? parseInt(sel.value, 10) : 0
                          useStore.getState().equipItem(slot, id)
                        }}
                        style={{ marginLeft: 6 }}
                      >
                        Equip
                      </button>
                      <button
                        onClick={() => {
                          useStore.getState().removeItemFromInventory(id, 1)
                        }}
                        style={{ marginLeft: 6 }}
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <hr />

        <h3>Weapons</h3>
        <div className="row" style={{ marginBottom: 8 }}>
          <select id="add-weapon-select" className="input" defaultValue="">
            <option value="" disabled>— Add weapon —</option>
            {WEAPONS.map((w) => (<option key={w.id} value={w.id}>{w.name}</option>))}
          </select>
          <button
            onClick={() => {
              const sel = document.getElementById('add-weapon-select') as HTMLSelectElement | null
              const id = sel?.value || ''
              if (id) useStore.getState().addWeaponToInventory(id)
            }}
          >
            Add Weapon
          </button>
        </div>

        <div className="list">
          {(chr.inventoryWeapons ?? []).length === 0 && (
            <div className="small">No weapons in inventory.</div>
          )}
          {(chr.inventoryWeapons ?? []).map((id: string) => {
            const w = WEAPONS.find((x) => x.id === id)
            if (!w) return null
            return (
              <div key={id} className="row" style={{ justifyContent: 'space-between' }}>
                <div><strong>{w.name}</strong> ({w.baseDie})</div>
                <div className="row">
                  <select id={`equip-slot-${id}`} className="input" defaultValue={'0'}>
                    {Array.from({ length: weaponSlotsCount(chr.stats.END) }).map((_, idx) => (
                      <option key={idx} value={String(idx)}>Slot {idx + 1}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => {
                      const sel = document.getElementById(`equip-slot-${id}`) as HTMLSelectElement | null
                      const slot = sel ? parseInt(sel.value, 10) : 0
                      equipWeapon(slot, id)
                    }}
                  >
                    Equip
                  </button>
                  <button
                    onClick={() => {
                      useStore.getState().removeWeaponFromInventory(id)
                    }}
                    style={{ marginLeft: 6 }}
                  >
                    Remove
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}