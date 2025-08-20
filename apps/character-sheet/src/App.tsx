import { NavLink } from 'react-router-dom'
import { useTheme } from './theme'

export default function App({ children }: { children: React.ReactNode }) {
  const { theme, setTheme } = useTheme()
  const themes = ['arcane', 'obsidian', 'royal', 'ember', 'verdant', 'parchment']

  return (
    <div className="layout">
      <header className="topbar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>⚔️ Into the Aether</h1>
        <nav style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div>
            <NavLink to="/" end>PlayerSheet</NavLink>
            <NavLink to="/player"> Overview</NavLink> 
            <NavLink to="/characters">Characters</NavLink>
          </div>
          <select
            value={theme}
            onChange={e => setTheme(e.target.value)}
            style={{
              background: 'var(--background)',
              color: 'var(--foreground)',
              border: '1px solid var(--border)',
              borderRadius: '4px',
              padding: '0.25rem 0.5rem',
            }}
          >
            {themes.map(t => (
              <option key={t} value={t}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </option>
            ))}
          </select>
        </nav>
      </header>
      <main className="content">{children}</main>
      <footer className="footer">v0.7 - Spell implementation and bug fixes</footer>
    </div>
  )
}