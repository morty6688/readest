import { invoke } from '@tauri-apps/api/core';
import { useEffect, useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { BoxedList, SettingsSwitchRow } from './primitives';

type Preferences = {
  tray: boolean;
  closeToTray: boolean;
  hideOnOpen: boolean;
  startup: boolean;
  silent: boolean;
};

export default function WindowsTraySettings() {
  const _ = useTranslation();
  const [prefs, setPrefs] = useState<Preferences>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    invoke<Preferences>('get_tray_settings')
      .then(setPrefs)
      .catch(() => setError(true));
  }, []);

  const toggle = async (key: keyof Preferences) => {
    if (!prefs || busy) return;
    setBusy(true);
    setError(false);
    try {
      const next = { ...prefs, [key]: !prefs[key] };
      setPrefs(await invoke<Preferences>('set_tray_settings', { prefs: next }));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className='mb-4'>
      <BoxedList title={_('System Tray and Startup')}>
        <SettingsSwitchRow
          label={_('Show system tray icon')}
          checked={!!prefs?.tray}
          disabled={!prefs || busy}
          onChange={() => toggle('tray')}
        />
        <SettingsSwitchRow
          label={_('Close main window to tray')}
          description={_('Use Quit in the tray menu to exit Readest')}
          checked={!!prefs?.closeToTray}
          disabled={!prefs?.tray || busy}
          onChange={() => toggle('closeToTray')}
        />
        <SettingsSwitchRow
          label={_('Hide main window to tray when opening a book')}
          description={_('Only applies when a book opens in a new window')}
          checked={!!prefs?.hideOnOpen}
          disabled={!prefs?.tray || busy}
          onChange={() => toggle('hideOnOpen')}
        />
        <SettingsSwitchRow
          label={_('Start Readest when I sign in to Windows')}
          checked={!!prefs?.startup}
          disabled={!prefs || busy}
          onChange={() => toggle('startup')}
        />
        <SettingsSwitchRow
          label={_('Start in the tray at sign-in')}
          description={_('Requires the tray icon and launch at sign-in')}
          checked={!!prefs?.silent}
          disabled={!prefs?.tray || !prefs.startup || busy}
          onChange={() => toggle('silent')}
        />
      </BoxedList>
      {error && (
        <p role='alert' className='text-error mt-2 ps-4 text-sm'>
          {_('Could not access tray or startup settings')}
        </p>
      )}
    </div>
  );
}
