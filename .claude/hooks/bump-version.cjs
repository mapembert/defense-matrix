// Claude Code PreToolUse hook: before Claude runs a `git push` to main, bump the
// patch version in package.json (and package-lock.json) and commit it, so the
// bump goes out with that push. The same file is used in each of the games.
//
// - Skips when the unpushed commits already change the version. So a failed push
//   isn't bumped twice, and a hand-made minor or major bump is kept.
// - Works on the repo the command pushes, if that repo has this hook too.
// - Exit code 2 blocks the push and shows Claude the reason.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// Split a command line into simple commands, each a list of words.
function parse(text) {
  text = text
    .replace(/@(['"])\r?\n[\s\S]*?\r?\n\1@/g, 'TEXT')                             // PowerShell here-strings
    .replace(/(<<-?\s*(['"]?)(\w+)\2[^\n]*)\n[\s\S]*?\n[ \t]*\3(?=\r?\n|$)/g, '$1'); // bash heredocs
  const cmds = [[]];
  let word = null, quote = null;
  const endWord = () => { if (word !== null) cmds[cmds.length - 1].push(word); word = null; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"' && text[i + 1] === '"') word += text[++i];
      else word += c;
    } else if (c === '"' || c === "'") { quote = c; word = word || ''; }
    else if ((c === '\\' || c === '`') && /[\r\n]/.test(text[i + 1] || '')) { i++; if (text[i] === '\r') i++; }
    else if (/[;&|\n(){}]/.test(c)) { endWord(); cmds.push([]); }
    else if (/\s/.test(c)) endWord();
    else word = (word || '') + c;
  }
  endWord();
  return cmds.filter(c => c.length);
}

const resolveDir = (base, dir) =>
  path.resolve(base, dir.replace(/^~(?=[\\/]|$)/, require('os').homedir()).replace(/^\/([a-zA-Z])(?=\/|$)/, '$1:/'));

// Find the pushes: where each one runs, and its arguments.
function findPushes(command, cwd) {
  const pushes = [];
  let dir = cwd, commits = false;
  for (const words of parse(command)) {
    while (words.length && /^\w+=/.test(words[0])) words.shift();
    const name = (words[0] || '').toLowerCase();
    if (['cd', 'set-location', 'pushd'].includes(name)) {
      const to = words.slice(1).find(w => !w.startsWith('-'));
      if (to) dir = resolveDir(dir, to);
      continue;
    }
    if (!/^(.*[\\/])?git(\.exe)?$/.test(name)) continue;
    let at = dir, i = 1;
    for (; i < words.length && words[i].startsWith('-'); i++) {
      if (words[i] === '-C') at = resolveDir(at, words[++i] || '.');
      else if (words[i] === '-c') i++;
    }
    if (words[i] === 'commit') commits = true;
    if (words[i] === 'push') pushes.push({ dir: at, args: words.slice(i + 1), commits });
  }
  return pushes;
}

// Returns null if this push doesn't update main, else the branch it sends there.
function sourceForMain(args, branch) {
  const names = [];
  let all = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (/^\d*>/.test(a)) { if (/>$/.test(a)) i++; continue; }          // output redirects
    if (['-n', '--dry-run', '-d', '--delete', '--tags'].includes(a)) return null;
    if (a === '--all' || a === '--branches' || a === '--mirror') all = true;
    else if (['-o', '--push-option', '--repo', '--receive-pack', '--exec'].includes(a)) i++;
    else if (!a.startsWith('-')) names.push(a);
  }
  if (all) return 'main';
  const refs = names.slice(1);
  if (!refs.length) return branch === 'main' ? 'main' : null;
  for (const ref of refs) {
    const [src, dst = src] = ref.replace(/^\+/, '').split(':');
    const target = (dst === 'HEAD' ? branch : dst).replace(/^refs\/heads\//, '');
    if (target === 'main' && src) return src === 'HEAD' ? branch : src.replace(/^refs\/heads\//, '');
  }
  return null;
}

function bump(push) {
  const git = (...args) => execFileSync('git', args, { cwd: push.dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const tryGit = (...args) => { try { return git(...args); } catch { return null; } };

  const root = tryGit('rev-parse', '--show-toplevel');
  if (!root || !fs.existsSync(path.join(root, '.claude/hooks/bump-version.cjs'))) return null;
  push.dir = root;
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  const source = sourceForMain(push.args, branch);
  if (!source) return null;
  if (source !== branch) throw new Error(`this pushes "${source}" to main while "${branch}" is checked out. Check out "${source}" first so the version bump lands on it.`);

  const versionAt = ref => { const s = tryGit('show', `${ref}:package.json`); return s && JSON.parse(s).version; };
  const current = versionAt('HEAD');
  if (tryGit('rev-parse', '--verify', '-q', 'refs/remotes/origin/main')) {
    if (versionAt('refs/remotes/origin/main') !== current) return null;                              // already bumped
    if (!push.commits && git('rev-list', '--count', 'refs/remotes/origin/main..HEAD') === '0') return null; // nothing to push
  } else if (/^Bump version to /.test(git('log', '-1', '--format=%s'))) return null;

  const files = ['package.json', 'package-lock.json'].filter(f => tryGit('ls-files', '--error-unmatch', f) !== null);
  if (git('status', '--porcelain', '--', ...files)) throw new Error(`${files.join(' / ')} has uncommitted changes. Commit those on their own first, then push again.`);

  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(current || '');
  if (!m) throw new Error(`can't bump package.json version "${current}"; expected something like 1.2.3.`);
  const next = `${m[1]}.${m[2]}.${+m[3] + 1}`;

  const before = files.map(f => fs.readFileSync(path.join(root, f), 'utf8'));
  try {
    files.forEach((f, i) => {
      const json = JSON.parse(before[i]);
      json.version = next;
      if (f === 'package-lock.json' && json.packages && json.packages['']) json.packages[''].version = next;
      const eol = before[i].includes('\r\n') ? '\r\n' : '\n';
      const end = /\n$/.test(before[i]) ? '\n' : '';
      fs.writeFileSync(path.join(root, f), (JSON.stringify(json, null, 2) + end).replace(/\n/g, eol));
    });
    git('commit', '-q', '-m', `Bump version to ${next}`, '--only', '--', ...files);
  } catch (e) {
    files.forEach((f, i) => fs.writeFileSync(path.join(root, f), before[i]));
    throw e;
  }
  return `${path.basename(root)}: version bumped ${current} -> ${next} and committed, to go out with this push.`;
}

try {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  const command = (input.tool_input && input.tool_input.command) || '';
  if (/\bpush\b/.test(command)) {
    const notes = findPushes(command, input.cwd || process.cwd()).map(bump).filter(Boolean);
    if (notes.length) console.log(JSON.stringify({
      systemMessage: notes.join('\n'),
      hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: notes.join('\n') },
    }));
  }
} catch (e) {
  console.error('Version bump hook stopped this push: ' + (e.stderr || e.message));
  process.exit(2);
}
