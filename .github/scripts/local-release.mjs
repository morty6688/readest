import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const { GITHUB_REF_NAME: tag, GITHUB_REPOSITORY: repo } = process.env;
const pattern = /^v(0|[1-9]\d*)\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})(?:-local\.([1-9]\d?))?$/;

function versionCode(name) {
  const match = pattern.exec(name);
  if (!match) throw new Error('Expected vX.Y.Z or vX.Y.Z-local.N (N = 1–99)');
  const [, major, minor, patch, revision = 0] = match.map(Number);
  // Reserve two digits per upstream release for local revisions.
  const code = (major * 1_000_000 + minor * 1000 + patch) * 100 + (revision || 0);
  if (code <= 12026 || code > 2_100_000_000) throw new Error('Invalid Android versionCode');
  return code;
}

const code = versionCode(tag);
const releases = readFileSync(process.argv[2], 'utf8').split(/\s+/).filter((s) => pattern.test(s));
if (releases.some((s) => versionCode(s) >= code)) {
  throw new Error('Choose a tag newer than all published local releases');
}
const previous = releases.sort((a, b) => versionCode(b) - versionCode(a))[0];
const base = previous || git('merge-base', 'origin/main', 'HEAD');
const history = git('log', '--reverse', '--format=%s', base + '..HEAD');
const notes = ['## 本版改动', ''];
if (history) {
  for (const subject of history.split('\n')) {
    notes.push('- ' + subject.replaceAll('@', '@\u200b'));
  }
} else {
  notes.push('- 重新构建 Windows x64 和 Android ARM64 安装包，源代码未变更。');
}
notes.push('', '**Full Changelog**: https://github.com/' + repo + '/compare/' + base + '...' + tag, '');
writeFileSync('release-notes.md', notes.join('\n'));
console.log('version=' + tag.slice(1));
console.log('code=' + code);
