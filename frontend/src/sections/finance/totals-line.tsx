/** The sums of everything the filters let through, not only of the page in sight. */
export function TotalsLine({ items }: { items: readonly (readonly [string, string])[] }) {
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-2 border-b border-line bg-canvas px-4 py-3 md:px-6">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-caption text-ink-secondary">{label}</dt>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
