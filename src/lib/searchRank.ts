import { skillInput } from './skillInput';

/** Keep an exact command ahead of descriptions that mention it. */
export function searchRank(query: string, name: string, portable: string | undefined, text: string) {
  if (!query) return 1;
  const aliases = [name.toLowerCase()];
  if (name.startsWith('/')) {
    const command = aliases[0].slice(1);
    aliases.push(command, command.split(':').at(-1)!, command.replace(':', ': '), command.replace(':', ' '));
  } else if (query.startsWith('use ')) {
    aliases.push(`use ${aliases[0]}`);
  }
  if (portable) {
    aliases.push(portable);
    if (query.startsWith('/')) aliases.push(skillInput('pi', name, portable), skillInput('dsh', name, portable));
    if (query.startsWith('$')) aliases.push(skillInput('codex', name, portable));
  }
  if (aliases.includes(query)) return 4;
  if (aliases.some(alias => alias.startsWith(query))) return 3;
  if (aliases.some(alias => alias.includes(query))) return 2;
  return text.toLowerCase().includes(query) ? 1 : 0;
}
