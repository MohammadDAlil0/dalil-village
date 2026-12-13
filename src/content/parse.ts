/** Splits map.txt into rows: no trailing whitespace, no empty lines at the ends. */
export function parseMap(text: string): string[] {
  const rows = text.replace(/\r\n?/g, '\n').split('\n');
  while (rows.length && rows[rows.length - 1]!.trim() === '') rows.pop();
  while (rows.length && rows[0]!.trim() === '') rows.shift();
  return rows.map((r) => r.replace(/\s+$/, ''));
}
