export function Stars({ count }: { count: number }) {
  return <span className="stars" role="img" aria-label={`Difficulty ${count} out of 5`}>
    {'★'.repeat(count)}<span>{'☆'.repeat(5-count)}</span>
  </span>;
}
