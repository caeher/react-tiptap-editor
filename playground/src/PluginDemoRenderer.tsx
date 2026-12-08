export default function PluginDemoRenderer({ source }: { source: string }) {
  return <div className="plugin-demo__rendered" aria-label="Loaded demo renderer">Rendered view: {source}</div>
}
