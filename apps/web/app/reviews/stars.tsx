/** ★★★★☆ 4.2 : the stars are decoration, the label is what screen readers read. */
export function Stars({ value, className = '' }: { value: number; className?: string }) {
  const full = Math.round(value);
  return (
    <span className={className} aria-label={`${value.toFixed(1)} out of 5`}>
      <span aria-hidden="true" className="tracking-wider text-amber-500">
        {'★'.repeat(full)}
        <span className="opacity-30">{'★'.repeat(5 - full)}</span>
      </span>{' '}
      <span className="font-medium">{value.toFixed(1)}</span>
    </span>
  );
}
