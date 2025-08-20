import { useState } from 'react'
import { useStore } from '../state/store'

export default function CharactersPage() {
  const {
    characters, activeId, setActive, createCharacter, duplicateCharacter,
    deleteCharacter, renameCharacter, exportActive, importCharacter
  } = useStore()

  const [newName, setNewName] = useState('')
  const [rename, setRename] = useState<Record<string,string>>({})

  function downloadJSON() {
    const json = exportActive()
    if (!json) return
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'character.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    const res = importCharacter(text)
    if (!res.ok) alert(res.error ?? 'Import failed')
    e.target.value = ''
  }

  return (
    <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
      <div className="panel">
        <h2>Roster</h2>
        <div className="list">
          {characters.map(c => (
            <div key={c.id} className="row" style={{ justifyContent: 'space-between' }}>
              <div>
                <strong>{c.label}</strong>
                <div className="small">Updated: {new Date(c.updatedAt).toLocaleString()}</div>
              </div>
              <div className="row">
                <button onClick={() => setActive(c.id)} disabled={activeId === c.id}>
                  {activeId === c.id ? 'Active' : 'Set Active'}
                </button>
                <button onClick={() => duplicateCharacter(c.id)}>Duplicate</button>
                <button onClick={() => deleteCharacter(c.id)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="panel">
        <h2>Create / Rename / Backup</h2>

        <div className="row">
          <input
            className="input" placeholder="New character name"
            value={newName} onChange={e => setNewName(e.target.value)}
          />
          <button onClick={() => { createCharacter(newName.trim() || undefined); setNewName('') }}>
            Create
          </button>
        </div>

        <hr />

        <h3>Rename</h3>
        <div className="list">
          {characters.map(c => (
            <div key={c.id} className="row" style={{ justifyContent: 'space-between' }}>
              <input
                className="input"
                placeholder={c.label}
                value={rename[c.id] ?? ''}
                onChange={e => setRename(prev => ({ ...prev, [c.id]: e.target.value }))}
              />
              <button
                onClick={() => {
                  const val = (rename[c.id] ?? '').trim()
                  if (val) renameCharacter(c.id, val)
                  setRename(prev => ({ ...prev, [c.id]: '' }))
                }}
              >
                Apply
              </button>
            </div>
          ))}
        </div>

        <hr />

        <h3>Export / Import</h3>
        <div className="row">
          <button onClick={downloadJSON}>Export Active as JSON</button>
          <label className="button" style={{ display: 'inline-block' }}>
            Import JSON
            <input type="file" accept="application/json" style={{ display: 'none' }} onChange={handleImport} />
          </label>
        </div>
      </div>
    </div>
  )
}