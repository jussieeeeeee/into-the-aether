import Link from 'next/link'

export default function Home() {
  return (
    <div className="grid gap-10">
      <section className="rounded-2xl border border-slate-800 p-6 bg-slate-900/40">
        <h1 className="text-3xl font-extrabold mb-2">Into the Aether</h1>
        <p className="text-slate-300 mb-4">
          A modular TTRPG with deep builds, fast play, and epic tools.
        </p>
        <div className="flex gap-3">
          <Link href="/tools/character" className="rounded-lg bg-cyan-500/20 border border-cyan-400/30 px-4 py-2 hover:bg-cyan-500/30">Open Character Sheet</Link>
          <Link href="/tools/map" className="rounded-lg border border-slate-700 px-4 py-2 hover:bg-slate-800">Open Map Builder</Link>
        </div>
      </section>
    </div>
  )
}