import picocolors from 'picocolors';

const { bold, cyan, yellow, red, green, dim, reset } = picocolors;

export const colors = { bold, cyan, yellow, red, green, dim };

export const ICONS = {
  warn: yellow('⚠'),
  update: cyan('🔄'),
  ok: green('✓'),
};

export function statusIcon(status: string): string {
  switch (status) {
    case 'up-to-date': return green('up-to-date');
    case 'update-available': return cyan('UPDATE');
    case 'rate-limited': return yellow('RATE-LIMIT');
    case 'repo-not-found': return red('DELETED');
    case 'manual': return dim('manual');
    default: return dim(status);
  }
}

export function humanSize(bytes: number): string {
  return bytes > 1024 ? `${Math.round(bytes / 1024)}KB` : `${bytes}B`;
}

export function truncate(str: string, maxLen: number): string {
  return str.length > maxLen ? str.slice(0, maxLen - 2) + '..' : str;
}

interface ColDef {
  header: string;
  width: number;
  value: string;
}

export function printTable(rows: ColDef[][]) {
  if (rows.length === 0) return;

  const colCount = rows[0].length;
  const widths = Array.from({ length: colCount }, (_, i) =>
    Math.max(...rows.map(r => r[i].header.length), ...rows.map(r => r[i].value.length))
  );

  const headerLine = rows[0].map((c, i) =>
    bold(c.header.padEnd(widths[i]))
  ).join('  ');
  console.log(headerLine);

  const sepLine = widths.map(w => '─'.repeat(w)).join('  ');
  console.log(dim(sepLine));

  for (const row of rows) {
    const line = row.map((c, i) =>
      c.value.padEnd(widths[i])
    ).join('  ');
    console.log(line);
  }
}

export function sectionHeader(title: string, count: number): void {
  console.log('');
  console.log(bold(cyan(`── ${title} (${count}) ───────────────────────────────────────────`)));
}
