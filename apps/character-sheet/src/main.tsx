import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import App from './App'
import IndexPage from './pages/Index'
import PlayerStatsPage from './pages/Player_stats'
import WeaponsPage from './pages/Weapons'
import ItemsPage from './pages/Items'
import CharactersPage from './pages/Characters'
import { useStore } from './state/store'
import { ThemeProvider } from "./theme";
import './styles.css'

/** Wait for persisted state to be restored */
export function HydrationGate({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = React.useState(false)

  React.useEffect(() => {
    type PersistAPI = {
      hasHydrated?: () => boolean
      onFinishHydration?: (cb: () => void) => () => void
    }
    const p = (useStore as unknown as { persist?: PersistAPI }).persist

    const unsub = p?.onFinishHydration?.(() => setHydrated(true))
    if (p?.hasHydrated?.()) setHydrated(true)

    // safety fallback
    const t = setTimeout(() => setHydrated(true), 100)
    return () => { if (typeof unsub === 'function') unsub(); clearTimeout(t) }
  }, [])

  if (!hydrated) {
    return (
      <div className="content">
        <div className="panel">Loading your characters…</div>
      </div>
    )
  }
  return <>{children}</>
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <HydrationGate>
          <App>
            <Routes>
              <Route path="/" element={<IndexPage />} />
              <Route path="/player" element={<PlayerStatsPage />} />
              <Route path="/weapons" element={<WeaponsPage />} />
              <Route path="/items" element={<ItemsPage />} />
              <Route path="/characters" element={<CharactersPage />} />
            </Routes>
          </App>
        </HydrationGate>
      </BrowserRouter>
    </ThemeProvider>
  </React.StrictMode>,
)