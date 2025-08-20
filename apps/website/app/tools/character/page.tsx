export default function CharacterTool() {
    const url = process.env.TOOL_CHARACTER_URL || 'http://localhost:5173'
    return (
      <div className="rounded-xl border border-slate-800 overflow-hidden">
        <iframe src={url} className="w-full h-[80vh]" />
      </div>
    )
  }