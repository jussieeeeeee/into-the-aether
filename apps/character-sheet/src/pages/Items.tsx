import { ITEMS } from '../data/items'

export default function ItemsPage() {
  return (
    <div className="panel">
      <h2>Items Library</h2>
      <div className="list">
        {ITEMS.map(i => (
          <div key={i.id} className="row" style={{ justifyContent:'space-between' }}>
            <div>
              <strong>{i.name}</strong>
              <div className="small">{i.description}</div>
            </div>
            <div className="row">
              {i.tags?.map(t => <span key={t} className="tag">{t}</span>)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}