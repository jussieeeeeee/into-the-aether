export default function MapTool() {
    const url = process.env.TOOL_MAP_URL || 'http://localhost:5174'
    return (
      <div className="rounded-xl border border-slate-800 overflow-hidden">
        <iframe src={url} className="w-full h-[80vh]" />
      </div>
    )
  }