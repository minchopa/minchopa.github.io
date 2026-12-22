// 릴리스 시각은 UTC로 오므로 한국 날짜로 바꿔 표시합니다. 자정(UTC)으로 적은
// 프런트매터 날짜는 같은 날 오전 9시(KST)가 되어 날짜가 바뀌지 않습니다.
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function toKst(date: Date): Date {
  return new Date(date.valueOf() + KST_OFFSET_MS);
}

export function formatDate(value: Date): string {
  const date = toKst(value);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  return `${year}. ${month}. ${day}.`;
}

export function isoDate(date: Date): string {
  return toKst(date).toISOString().slice(0, 10);
}

export function kindLabel(kind: 'note' | 'release'): string {
  return kind === 'release' ? '릴리스' : '노트';
}
