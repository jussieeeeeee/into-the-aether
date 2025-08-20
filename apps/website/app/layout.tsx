import './globals.css'
import { Nav } from './nav'
import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Into the Aether' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-gradient-to-b from-slate-950 to-slate-900 text-slate-100">
        <header className="border-b border-slate-800 sticky top-0 bg-slate-950/70 backdrop-blur z-50">
          <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between">
            <Link href="/" className="font-bold tracking-wide">Into the Aether</Link>
            <Nav />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-10">{children}</main>
      </body>
    </html>
  )
}