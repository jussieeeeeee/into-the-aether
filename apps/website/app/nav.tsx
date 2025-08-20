'use client'
import Link from 'next/link'
import { useState } from 'react'

function Menu({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button onClick={() => setOpen(o => !o)} className="px-3 py-1 hover:text-cyan-300">
        {label} ▾
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-56 rounded-lg border border-slate-800 bg-slate-900 shadow-lg p-2">
          {children}
        </div>
      )}
    </div>
  )
}

export function Nav() {
  return (
    <nav className="flex items-center gap-2">
      <Menu label="Game Rules">
        <Link className="block rounded px-3 py-2 hover:bg-slate-800" href="/rules/players">Player’s Guide</Link>
        <Link className="block rounded px-3 py-2 hover:bg-slate-800" href="/rules/gm">GM Guide</Link>
      </Menu>
      <Menu label="Sources">
        <Link className="block rounded px-3 py-2 hover:bg-slate-800" href="/sources/campaigns">Campaigns</Link>
        <Link className="block rounded px-3 py-2 hover:bg-slate-800" href="/sources/extras">Extras</Link>
      </Menu>
      <Menu label="Tools">
        <Link className="block rounded px-3 py-2 hover:bg-slate-800" href="/tools/character">Character Sheet</Link>
        <Link className="block rounded px-3 py-2 hover:bg-slate-800" href="/tools/map">Map Builder</Link>
      </Menu>
      <Menu label="MarketPlace">
        <Link className="block rounded px-3 py-2 hover:bg-slate-800" href="/market">Open Marketplace</Link>
      </Menu>
    </nav>
  )
}