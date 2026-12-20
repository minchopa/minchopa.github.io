export function formatDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  return `${year}. ${month}. ${day}.`;
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function kindLabel(kind: 'note' | 'release'): string {
  return kind === 'release' ? '릴리스' : '노트';
}
