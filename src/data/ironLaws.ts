import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';

const source = fs.readFileSync(path.join(process.cwd(), 'plugin-source', 'CLAUDE.md'), 'utf-8');
export const section = source.split(/(?=^## )/m).find(part => part.startsWith('## Iron Laws Enforcement')) ?? '';

// Upstream appends laws chronologically. Merge repeated categories without
// changing the original numbers used for permalinks and homepage previews.
interface Law { n: number; titleHtml: string; bodyHtml: string }
const byCategory = new Map<string, Law[]>();
export let violationSrc = '';
for (const group of section.split(/^### /m).slice(1)) {
  const [heading, ...lines] = group.split('\n');
  if (/violation response/i.test(heading)) {
    violationSrc = lines.join('\n').trim();
    continue;
  }
  const label = heading.replace(/\(continued\)/i, '').replace(/iron laws?/i, '').trim();
  const laws = byCategory.get(label) ?? [];
  for (const line of lines) {
    const match = line.match(/^(\d+)\.\s+\*\*(.+?)\*\*\s*[-–—]?\s*(.*)$/);
    if (!match) continue;
    laws.push({
      n: Number(match[1]),
      titleHtml: marked.parseInline(match[2].trim(), { async: false }),
      bodyHtml: marked.parseInline(match[3].trim(), { async: false }),
    });
  }
  if (laws.length) byCategory.set(label, laws);
}

export const categories = Array.from(byCategory, ([label, laws]) => ({
  label,
  slug: label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  laws,
}));
