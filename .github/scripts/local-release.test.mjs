import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { extractHighlights, prepareRelease } from './local-release.mjs';

test('official highlights stop before the commit list and compare link', () => {
  assert.equal(extractHighlights('## Release Highlights\r\n* Fix\r\n## What\'s Changed\r\n* PR'), '* Fix');
  assert.equal(extractHighlights('## Release Highlights\n* Fix\n**Full Changelog**: url'), '* Fix');
  assert.equal(extractHighlights('## Other'), undefined);
});

test('release notes separate upstream history, fork commits and follow-up revisions', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'readest-notes-'));
  const cwd = process.cwd();
  t.after(() => {
    process.chdir(cwd);
    rmSync(root, { recursive: true, force: true });
  });
  process.chdir(root);
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'local-main');
  git('config', 'user.name', 'Release Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  const commit = (msg) => git('commit', '--allow-empty', '-qm', msg);
  commit('initial');
  git('switch', '-qc', 'upstream');
  commit('upstream-only');
  const base = git('rev-parse', 'HEAD');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('switch', '-q', 'local-main');
  commit('old local change');
  git('tag', 'v0.12.26-local.1');
  commit('feat: tray');
  git('merge', '-q', '--no-ff', '-m', 'sync merge', 'upstream');
  const repo = 'morty6688/readest';
  const first = 'v0.12.27-local.1';
  const previous = 'v0.12.26-local.1';
  const result = prepareRelease(first, repo, previous, (tag) => {
    assert.equal(tag, 'v0.12.27');
    return '* Reading improvements';
  });
  assert.equal(result.version, '0.12.27-local.1');
  assert.equal(result.code, 1202701);
  assert.match(result.notes, /> \* Reading improvements/);
  assert.match(result.notes, /feat: tray/);
  assert.doesNotMatch(result.notes, /old local change|upstream-only|sync merge/);
  assert.match(result.notes, /Google Drive.*\n.*托盘/);
  assert.match(result.notes, /Windows x64.*\n.*Android ARM64/);
  assert.ok(result.notes.endsWith('**Full Changelog**: https://github.com/' + repo + '/compare/' + previous + '...' + first + '\n'));
  const fallback = prepareRelease(first, repo, '', () => undefined);
  assert.ok(fallback.notes.includes('readest/readest/releases/tag/v0.12.27'));
  assert.ok(fallback.notes.includes('/compare/' + base + '...'));
  git('tag', first);
  commit('fix: tray');
  const next = prepareRelease('v0.12.27-local.2', repo, first + '\n' + previous, () => assert.fail());
  assert.equal(next.code, 1202702);
  assert.match(next.notes, /上游版本未变/);
  assert.match(next.notes, /fix: tray/);
  assert.doesNotMatch(next.notes, /feat: tray/);
  assert.throws(() => prepareRelease(first, repo, first), /newer/);
});
