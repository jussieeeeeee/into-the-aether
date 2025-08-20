import { WEAPONS } from '../data/weapons'
import { useStore } from '../state/store'
import { upgradeDieBySurges, computeMeleeFlatBonus, computeArcaneBonus } from '../logic/scaling'

export default function WeaponsPage() {
  const { characters, activeId } = useStore()
  const activeEntry = characters.find(e => e.id === (activeId ?? characters[0]?.id)) ?? characters[0]
  const chr = activeEntry?.data
  if (!chr) return (<div className="panel"><h2>No character selected</h2></div>)

  return (
    <div className="panel">
      <h2>Weapons Library</h2>
      <div className="list">
        {WEAPONS.map(w => {
          const physicalDie = upgradeDieBySurges(w.baseDie, chr.stats.STR)
          const physicalFlat = computeMeleeFlatBonus(physicalDie, chr.stats.STR)
          const arcaneExtra = w.isMagical ? computeArcaneBonus(w.baseDie, chr.stats.ARC) : 0
          return (
            <div key={w.id} className="row" style={{ justifyContent:'space-between' }}>
              <div>
                <strong>{w.name}</strong> {w.isMagical && <span className="badge">Magical</span>}
                <div className="small">{w.notes}</div>
              </div>
              <div className="row">
                <span className="tag">Base {w.baseDie}</span>
                <span className="tag">{w.damageType}</span>
                {w.tags?.map(t => <span key={t} className="tag">{t}</span>)}
              </div>
              <div className="dmg">
                {physicalDie} + {physicalFlat}{w.isMagical && <> + {arcaneExtra} {w.element ?? 'arcane'}</>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}