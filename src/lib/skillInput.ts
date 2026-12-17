import type { RuntimeId } from './plugins';

// Amp and OpenCode take a skill name in a tool, not a slash command.
export function skillInput(runtime: RuntimeId, claude: string, portable: string): string {
  switch (runtime) {
    case 'claude-code': return claude;
    case 'amp':
    case 'opencode': return portable;
    case 'codex': return `$elixir-phoenix:${portable}`;
    case 'pi': return `/skill:${portable}`;
    case 'dsh': return `/${portable}`;
  }
}
