import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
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

export function extractHighlights(body) {
  const section = body.replaceAll('\r\n', '\n').split(/^## Release Highlights[ \t]*$/im)[1];
  return section?.split(/^#{1,2} |^\*\*Full Changelog\*\*/m)[0].trim();
}

function upstreamHighlights(tag) {
  try {
    const body = execFileSync(
      'gh',
      ['release', 'view', tag, '--repo', 'readest/readest', '--json', 'body', '--jq', '.body'],
      { encoding: 'utf8', timeout: 30000 },
    );
    return extractHighlights(body);
  } catch {
    console.warn('Could not load upstream highlights for ' + tag + '. Using the official release link.');
  }
}

export function prepareRelease(tag, repo, published, highlights = upstreamHighlights) {
  const code = versionCode(tag);
  const releases = published.split(/\s+/).filter((s) => pattern.test(s));
  if (releases.some((s) => versionCode(s) >= code)) {
    throw new Error('Choose a tag newer than all published local releases');
  }
  const previous = releases.sort((a, b) => versionCode(b) - versionCode(a))[0];
  const base = previous || git('merge-base', 'origin/main', 'HEAD');
  const upstream = tag.split('-')[0];
  const sameUpstream = previous?.split('-')[0] === upstream;
  const official = `[Readest ${upstream} 官方发布说明](https://github.com/readest/readest/releases/tag/${upstream})`;
  const notes = ['## 上游更新', '', sameUpstream ? '上游版本未变，仍基于 ' + official + '。' : official, ''];
  if (!sameUpstream) {
    const summary = highlights(upstream);
    if (summary) {
      notes.push(...summary.split('\n').map((line) => '> ' + line.replaceAll('@', '@\u200b')), '');
    }
  }

  // The sync job advances origin/main to upstream and merges the stable tag into local-main.
  // Exclude upstream ancestry while retaining feature commits merged into the fork.
  const history = git(
    'log', '--reverse', '--no-merges', '--format=%s', base + '..HEAD', '--not', 'origin/main',
  );
  notes.push('## 本版维护改动', '');
  if (history) {
    for (const subject of history.split('\n')) {
      notes.push('- ' + subject.replaceAll('@', '@\u200b'));
    }
  } else {
    notes.push(sameUpstream ? '- 本次仅重新构建安装包。' : '- 本版仅跟进上游更新，无新增维护改动。');
  }

  notes.push(
    '',
    '## 维护版特有功能',
    '',
    '- 第三方云同步支持 WebDAV、Google Drive、OneDrive 和 S3。未登录 Readest 或使用免费账号时也可配置，各服务仍需单独授权。官方云配额不变。',
    '- Windows 在「设置 → 行为 → 系统托盘」中额外提供「打开书籍时将主窗口最小化到托盘」。启用托盘图标后可独立开启，书籍在新窗口加载成功后才隐藏书库。',
    '',
    '## 安装与更新',
    '',
    '- Windows x64 用户请完全退出 Readest 后替换独立 EXE。已启用托盘时可右键选择「退出」。保留原路径和文件名可继续使用已有快捷方式、文件关联和自启动项。EXE 未签名。',
    '- Android ARM64 用户可直接覆盖安装同签名的维护版 APK，保留应用数据。维护版与上游官方版签名不同，不能直接互相覆盖。',
    '',
    '**Full Changelog**: https://github.com/' + repo + '/compare/' + base + '...' + tag,
    '',
  );
  return { version: tag.slice(1), code, notes: notes.join('\n') };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = prepareRelease(
    process.env.GITHUB_REF_NAME,
    process.env.GITHUB_REPOSITORY,
    readFileSync(process.argv[2], 'utf8'),
  );
  writeFileSync('release-notes.md', result.notes);
  console.log('version=' + result.version);
  console.log('code=' + result.code);
}
