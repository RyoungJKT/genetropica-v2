export function StatStrip({ items }: { items: { num: number; label: string }[] }) {
  return (
    <dl className="metrics">
      {items.map((it) => (
        <div key={it.label}>
          <dt>{it.label}</dt>
          <dd>{it.num.toLocaleString('en-US')}</dd>
        </div>
      ))}
    </dl>
  )
}
