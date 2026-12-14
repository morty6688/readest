use serde::{Deserialize, Serialize};
use std::io;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WebviewWindow, WindowEvent,
};
use winreg::{enums::HKEY_CURRENT_USER, RegKey};

const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const RUN_NAME: &str = "Readest.Local";
const PREFS: &str = r"Software\Readest";
const LOGIN: &str = "--readest-login";
const ID: &str = "readest-tray";

#[derive(Clone, Copy, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Preferences {
    tray: bool,
    close_to_tray: bool,
    hide_on_open: bool,
    startup: bool,
    silent: bool,
}

impl Preferences {
    fn normalize(mut self) -> Self {
        self.close_to_tray &= self.tray;
        self.hide_on_open &= self.tray;
        self.silent &= self.tray && self.startup;
        self
    }

    fn flags(self) -> u32 {
        self.tray as u32
            | (self.close_to_tray as u32) << 1
            | (self.silent as u32) << 2
            | (self.hide_on_open as u32) << 3
    }
}

pub fn is_login(args: &[String]) -> bool {
    args.len() == 2 && args[1] == LOGIN
}

fn command() -> io::Result<String> {
    Ok(format!(
        r#""{}" {}"#,
        std::env::current_exe()?.display(),
        LOGIN
    ))
}

fn read(root: &RegKey) -> io::Result<Preferences> {
    let flags: u32 = root
        .open_subkey(PREFS)
        .and_then(|k| k.get_value("TrayOptions"))
        .or_else(missing_default)?;
    let run: String = root
        .open_subkey(RUN)
        .and_then(|k| k.get_value(RUN_NAME))
        .or_else(missing_default)?;
    Ok(Preferences {
        tray: flags & 1 != 0,
        close_to_tray: flags & 2 != 0,
        hide_on_open: flags & 8 != 0,
        startup: run.eq_ignore_ascii_case(&command()?),
        silent: flags & 4 != 0,
    }
    .normalize())
}

fn missing_default<T: Default>(err: io::Error) -> io::Result<T> {
    if err.kind() == io::ErrorKind::NotFound {
        Ok(T::default())
    } else {
        Err(err)
    }
}

fn save(root: &RegKey, old: Preferences, next: Preferences) -> io::Result<()> {
    let (key, _) = root.create_subkey(PREFS)?;
    key.set_value("TrayOptions", &next.flags())?;
    if old.startup != next.startup {
        let update = || -> io::Result<()> {
            let (run, _) = root.create_subkey(RUN)?;
            if next.startup {
                run.set_value(RUN_NAME, &command()?)
            } else {
                run.delete_value(RUN_NAME)
            }
        };
        if let Err(err) = update() {
            key.set_value("TrayOptions", &old.flags())?;
            return Err(err);
        }
    }
    Ok(())
}

pub fn show(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

fn set_icon(app: &AppHandle, enabled: bool) -> tauri::Result<()> {
    if !enabled {
        if let Some(win) = app.get_webview_window("main") {
            if !win.is_visible()? {
                show(app);
            }
        }
        app.remove_tray_by_id(ID);
    } else if app.tray_by_id(ID).is_none() {
        let zh = tauri_plugin_os::locale().is_some_and(|s| s.starts_with("zh"));
        let open = MenuItem::with_id(
            app,
            "tray-show",
            if zh { "显示 Readest" } else { "Show Readest" },
            true,
            None::<&str>,
        )?;
        let quit = MenuItem::with_id(
            app,
            "tray-quit",
            if zh { "退出" } else { "Quit" },
            true,
            None::<&str>,
        )?;
        let menu = Menu::with_items(app, &[&open, &quit])?;
        let icon = app
            .default_window_icon()
            .ok_or_else(|| io::Error::other("Missing tray icon"))?;
        TrayIconBuilder::with_id(ID)
            .icon(icon.clone())
            .tooltip("Readest")
            .menu(&menu)
            .show_menu_on_left_click(false)
            .on_tray_icon_event(|tray, event| {
                if matches!(
                    event,
                    TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    }
                ) {
                    show(tray.app_handle());
                }
            })
            .build(app)?;
    }
    Ok(())
}

#[tauri::command]
pub fn get_tray_settings() -> Result<Preferences, String> {
    read(&RegKey::predef(HKEY_CURRENT_USER)).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_tray_settings(app: AppHandle, prefs: Preferences) -> Result<Preferences, String> {
    let old = get_tray_settings()?;
    let next = prefs.normalize();
    set_icon(&app, next.tray).map_err(|e| e.to_string())?;
    if let Err(err) = save(&RegKey::predef(HKEY_CURRENT_USER), old, next) {
        let _ = set_icon(&app, old.tray);
        return Err(err.to_string());
    }
    Ok(next)
}

#[tauri::command]
pub fn close_to_tray_enabled(app: AppHandle) -> bool {
    app.tray_by_id(ID).is_some() && get_tray_settings().is_ok_and(|p| p.close_to_tray)
}

#[tauri::command]
pub fn hide_library_on_book_open(window: WebviewWindow) -> Result<(), String> {
    let app = window.app_handle();
    if !window.label().starts_with("reader-")
        || app.tray_by_id(ID).is_none()
        || !get_tray_settings()?.hide_on_open
    {
        return Ok(());
    }
    if let Some(main) = app.get_webview_window("main") {
        if main
            .url()
            .is_ok_and(|url| matches!(url.path().trim_end_matches('/'), "" | "/library"))
        {
            main.hide().map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

pub fn setup(win: &WebviewWindow) -> bool {
    let app = win.app_handle();
    app.on_menu_event(|app, event| match event.id().as_ref() {
        "tray-show" => show(app),
        "tray-quit" => {
            // Use the same save-before-exit path as the keyboard shortcut.
            if app.emit_to("main", "tray-quit", ()).is_err() {
                app.exit(0);
            }
        }
        _ => {}
    });
    let main = win.clone();
    win.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            if close_to_tray_enabled(main.app_handle().clone()) && main.hide().is_ok() {
                api.prevent_close();
            }
        }
    });
    let prefs = get_tray_settings().unwrap_or_default();
    if !prefs.tray {
        return false;
    }
    if let Err(err) = set_icon(app, true) {
        log::warn!("Could not create tray icon: {err}");
        return false;
    }
    prefs.silent && is_login(&std::env::args().collect::<Vec<_>>())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn login_requires_exact_marker_without_a_book_or_deep_link() {
        let mut args = vec!["Readest.exe".to_owned()];
        assert!(!is_login(&args));
        args.push(LOGIN.to_owned());
        assert!(is_login(&args));
        args.push("book.epub".to_owned());
        assert!(!is_login(&args));
    }

    #[test]
    fn hidden_modes_require_a_tray_and_silent_also_requires_startup() {
        for tray in [false, true] {
            for startup in [false, true] {
                let prefs = Preferences {
                    tray,
                    startup,
                    close_to_tray: true,
                    hide_on_open: true,
                    silent: true,
                }
                .normalize();
                assert_eq!(prefs.close_to_tray, tray);
                assert_eq!(prefs.hide_on_open, tray);
                assert_eq!(prefs.flags() & 8 != 0, tray);
                assert_eq!(prefs.silent, tray && startup);
            }
        }
    }
}
