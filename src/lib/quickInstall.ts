import { getEntry } from 'astro:content';
import { marked, type Tokens } from 'marked';
import { getPlugin, RUNTIME_LABELS, type RuntimeId } from './plugins';

const core = getPlugin('elixir-phoenix');
export const reloadCommand = '/reload-plugins';
const instructions: Record<RuntimeId, string> = {
  'claude-code': `Run each line separately in Claude Code, then enter ${reloadCommand}.`,
  amp: 'Run in your project root for skills only. For Amp plugins, follow the full guide.',
  codex: 'Run in your terminal, then start a fresh Codex session.',
  pi: 'Run in your terminal for a global install, then restart Pi.',
  opencode: 'Run in your project root, then restart OpenCode.',
  dsh: 'Developer preview. Run in your project root. This replaces matching files in .agents/skills.',
};

async function commandsFor(id: RuntimeId) {
  if (id === 'claude-code') return core.install;

  // Select the primary install block, never the later update/removal examples.
  const guide = await getEntry('upstreamDocs', id);
  const install = guide?.body?.split(/(?=^## )/m).find(part => /^## Install\b/.test(part));
  const block = marked.lexer(install ?? '').find((token): token is Tokens.Code =>
    token.type === 'code' && token.lang === 'bash'
  );
  if (!block) throw new Error(`Missing install block in docs/${id}.md`);

  const script = block.text.replace(/^cd \/path\/to\/your-phoenix-project\n/, '').replace(/ \\\n +/g, ' ');
  const lines = script.split('\n');
  switch (id) {
    case 'amp': return [lines.find(line => line.startsWith('amp skill add '))];
    case 'pi': return [lines.find(line => line.startsWith('pi install '))];
    case 'codex': return [
      lines.find(line => line.startsWith('codex plugin marketplace add ')),
      lines.find(line => line.startsWith('codex plugin add ')),
    ];
    case 'opencode':
    case 'dsh': return [script.includes(`sparse-checkout set targets/${id}`) ? script : undefined];
  }
}

export async function getQuickInstalls() {
  return Promise.all(core.runtimes.map(async id => {
    const commands = (await commandsFor(id)).map(cmd => {
      if (!cmd || cmd.includes('/path/to/')) throw new Error(`Check quick install commands for ${id}`);
      return cmd;
    });
    return {
      id, name: RUNTIME_LABELS[id], commands, note: instructions[id],
      href: id === 'claude-code' ? '/install/#claude-code' : `/install/${id}/`,
    };
  }));
}
