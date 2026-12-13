// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_SYSTEM_SETTINGS } from '@/services/constants';
import { resolveCloudSyncGate } from '@/services/sync/cloudSyncProvider';
import { getReadyFileSyncBackends } from '@/services/sync/file/runLibrarySync';
import { useSettingsStore } from '@/store/settingsStore';
import type { SystemSettings } from '@/types/settings';
import IntegrationsPanel from '@/components/settings/IntegrationsPanel';

const state = vi.hoisted(() => ({
  user: null as { id: string } | null,
  push: vi.fn(),
  request: vi.fn(),
  saveSettings: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: state.push }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock('@/context/EnvContext', () => {
  const env = {
    appService: { isDesktopApp: true },
    envConfig: { getAppService: async () => ({ saveSettings: state.saveSettings }) },
  };
  return { useEnv: () => env };
});
vi.mock('@/hooks/useQuotaStats', () => ({
  useQuotaStats: () => ({ userProfilePlan: 'free', customizationPurchased: false }),
}));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/services/environment', async (original) => ({
  ...(await original<typeof import('@/services/environment')>()),
  isTauriAppPlatform: () => true,
  isWebAppPlatform: () => false,
}));
vi.mock('@tauri-apps/plugin-http', () => ({ fetch: state.request }));
vi.mock('@/utils/settingsSync', () => ({ broadcastGlobalSettings: vi.fn() }));
vi.mock('@/services/sync/dataFlow/connectors', () => ({ getFlowConnectors: () => [] }));
vi.mock('@/app/opds/components/CatalogManager', () => ({ CatalogManager: () => null }));
vi.mock('@/components/settings/integrations/WebDAVBrowsePane', () => ({ default: () => null }));

beforeEach(() => {
  useSettingsStore.setState({
    settings: { ...structuredClone(DEFAULT_SYSTEM_SETTINGS), version: 1 } as SystemSettings,
  });
});

afterEach(() => {
  cleanup();
  state.user = null;
  vi.clearAllMocks();
});

it.each(['signed out', 'free account'])('connects and enables WebDAV for %s', async (mode) => {
  if (mode === 'free account') state.user = { id: 'reader' };
  state.request.mockResolvedValueOnce(new Response(null, { status: 207 }));
  render(<IntegrationsPanel />);
  fireEvent.click(screen.getByRole('button', { name: 'WebDAV' }));
  expect(state.push).not.toHaveBeenCalled();
  fireEvent.change(screen.getByPlaceholderText('https://dav.example.com'), {
    target: { value: 'https://dav.example.test' },
  });
  fireEvent.change(screen.getByPlaceholderText('Your Username'), { target: { value: 'reader' } });
  fireEvent.change(screen.getByPlaceholderText('Your Password'), { target: { value: 'test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
  await waitFor(() => expect(state.saveSettings).toHaveBeenCalledOnce());
  expect(state.request).toHaveBeenCalledWith(
    'https://dav.example.test/',
    expect.objectContaining({ method: 'PROPFIND' }),
  );
  const saved: SystemSettings = state.saveSettings.mock.calls[0]![0];
  expect(saved.webdav).toMatchObject({ enabled: true, serverUrl: 'https://dav.example.test' });
  expect(resolveCloudSyncGate(saved, 'free', false)).toMatchObject({ paused: false });
  expect(getReadyFileSyncBackends(saved, 'free')).toEqual(['webdav']);
  expect(state.push).not.toHaveBeenCalled();
});

it('keeps all configured native file providers available without a subscription', () => {
  const settings = useSettingsStore.getState().settings;
  for (const key of ['webdav', 'googleDrive', 's3', 'onedrive'] as const) {
    settings[key].enabled = true;
  }
  expect(getReadyFileSyncBackends(settings, 'free')).toEqual([
    'webdav',
    'gdrive',
    's3',
    'onedrive',
  ]);
});
