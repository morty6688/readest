import { fetch } from '@tauri-apps/plugin-http';
import { arch, type } from '@tauri-apps/plugin-os';
import semver from 'semver';
import { isTauriAppPlatform } from '@/services/environment';

const repository = 'morty6688/readest';
export const forkReleases = 'https://github.com/' + repository + '/releases';
const pattern = /^(\d+\.\d+\.\d+)(?:-local\.([1-9]\d?))?$/;

export const isForkPlatform = () => isTauriAppPlatform() && ['windows', 'android'].includes(type());

// The release workflow reserves revision zero for the plain base version.
// SemVer alone would rank 0.12.26-local.1 below 0.12.26.
export function newerForkVersion(candidate: string, current: string) {
  const a = pattern.exec(candidate);
  const b = pattern.exec(current);
  if (!a || !b) return false;
  const order = semver.compare(a[1]!, b[1]!);
  return order > 0 || (order === 0 && Number(a[2] ?? 0) > Number(b[2] ?? 0));
}

export function forkAsset(version: string) {
  if (!pattern.test(version) || !semver.valid(version)) throw new Error('Invalid release version');
  const android = type() === 'android' && arch() === 'aarch64';
  const windows = type() === 'windows' && arch() === 'x86_64';
  if (!android && !windows) throw new Error('No maintenance build for this platform');
  const name = 'Readest-' + version + (android ? '-android-arm64.apk' : '-windows-x64.exe');
  return { name, url: forkReleases + '/download/v' + version + '/' + name, android };
}

export interface ForkRelease {
  version: string;
  body: string;
}

export async function fetchForkRelease(): Promise<ForkRelease> {
  const response = await fetch('https://api.github.com/repos/' + repository + '/releases/latest', {
    connectTimeout: 5000,
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Readest-Local' },
  });
  if (!response.ok) throw new Error('GitHub release check failed: ' + response.status);
  const data = await response.json();
  if (data.draft !== false || data.prerelease !== false || !data.tag_name?.startsWith('v')) {
    throw new Error('Expected a published maintenance release');
  }
  const version = data.tag_name.slice(1);
  const asset = forkAsset(version);
  if (!data.assets?.some((item: { name: string }) => item.name === asset.name)) {
    throw new Error('Missing release asset for this platform');
  }
  return { version, body: typeof data.body === 'string' ? data.body : '' };
}
