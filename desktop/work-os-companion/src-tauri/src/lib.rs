mod app_menu;
mod day_monitor;
mod day_monitor_core;
mod debug_window;
mod diagnostics;
mod local_settings;
mod session_guard;
mod vault_password;
mod vault_backend;
mod vault_store;
mod window_fit;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{Menu, MenuItem};
use tauri::path::BaseDirectory;
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager};
#[cfg(any(target_os = "linux", windows))]
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_opener::OpenerExt;

/// Runtime icons for the release channel. The bundle keeps the stable icon so
/// Stable promotion can reuse the Windows installer verbatim; the running app
/// swaps to the Nightly tag when the employee selects Nightly updates.
const STABLE_ICON_PNG: &[u8] = include_bytes!("../icons/icon.png");
const STABLE_ICON_ICO: &[u8] = include_bytes!("../icons/icon.ico");
const NIGHTLY_ICON_PNG: &[u8] = include_bytes!("../icons/nightly-runtime.png");
const NIGHTLY_ICON_ICO: &[u8] = include_bytes!("../icons/nightly-runtime.ico");
const NIGHTLY_TRAY_PNG: &[u8] = include_bytes!("../icons/nightly-tray.png");

/// Windows creates the taskbar button when the main window is first shown and
/// caches the icon it sees then. The frontend reveals the window once it has
/// applied the stored channel's icon; this flag lets the startup fallback yield
/// to that reveal.
static MAIN_WINDOW_REVEALED: AtomicBool = AtomicBool::new(false);
/// Icon requests apply in turn: they share the taskbar icon file, and the last
/// channel asked for must be the one left showing. The UI thread never takes it.
static CHANNEL_ICON_TURN: std::sync::Mutex<()> = std::sync::Mutex::new(());

fn channel_icon_bytes(channel: &str) -> &'static [u8] {
    if channel == "nightly" {
        NIGHTLY_ICON_PNG
    } else {
        STABLE_ICON_PNG
    }
}

fn channel_taskbar_icon_ico(channel: &str) -> &'static [u8] {
    if channel == "nightly" {
        NIGHTLY_ICON_ICO
    } else {
        STABLE_ICON_ICO
    }
}

fn channel_tray_icon_bytes(channel: &str) -> &'static [u8] {
    if channel == "nightly" {
        NIGHTLY_TRAY_PNG
    } else {
        STABLE_ICON_PNG
    }
}

// Zig's MinGW libc omits this symbol, while Stronghold's libsodium build uses it.
#[cfg(all(target_os = "windows", target_env = "gnu"))]
#[no_mangle]
pub unsafe extern "C" fn memset_explicit(
    destination: *mut core::ffi::c_void,
    value: core::ffi::c_int,
    count: usize,
) -> *mut core::ffi::c_void {
    let bytes = destination.cast::<u8>();
    for index in 0..count {
        bytes.add(index).write_volatile(value as u8);
    }
    core::sync::atomic::compiler_fence(core::sync::atomic::Ordering::SeqCst);
    destination
}

/// Creates the directories the local vault writes into, before anything writes
/// into them. The rules (and their tests) live in the vault-password-core crate;
/// the host supplies the platform paths.
fn ensure_vault_directories(
    directories: [std::path::PathBuf; 2],
) -> Result<(), Box<dyn std::error::Error>> {
    work_os_vault_password_core::ensure_directories(directories)?;
    Ok(())
}

fn allowed_desktop_connect_url(url: &str) -> Result<tauri::Url, String> {
    let parsed = tauri::Url::parse(url).map_err(|error| error.to_string())?;
    if parsed.scheme() != "https"
        || parsed.host_str().is_none()
        || parsed.path() != "/work-os/desktop/connect"
    {
        return Err("Only an HTTPS Work OS authorization URL can be opened.".into());
    }
    Ok(parsed)
}

#[cfg(windows)]
fn open_https_url_windows(url: &str) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    // Pass the URL through an env var so cmd/PowerShell cannot split on `&` in the query string.
    let status = std::process::Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "Start-Process -FilePath $env:WORK_OS_AUTH_URL",
        ])
        .env("WORK_OS_AUTH_URL", url)
        .creation_flags(CREATE_NO_WINDOW)
        .status()
        .map_err(|error| error.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err(format!("browser launch exited with {status}"))
    }
}


/// Windows toast with click-to-focus: activating the notification focuses the
/// target window (avatar -> also emits the expand event; recaps -> the
/// companion's Recaps, showing what is still to review; EOD -> opens review;
/// memory -> opens the memory review modal; overdue -> opens the overdue task
/// view). Other platforms keep the JS notification plugin, which handles
/// clicks there.
#[tauri::command]
fn notify_focus(app: tauri::AppHandle, title: String, body: String, target: String) -> Result<(), String> {
    #[cfg(windows)]
    {
        let app_handle = app.clone();
        let window_target = match target.as_str() {
            "eod" | "memory" | "overdue" => "main".to_string(),
            "recaps" => "avatar".to_string(),
            _ => target.clone(),
        };
        tauri_winrt_notification::Toast::new("com.wrazy.workos.pilot")
            .title(&title)
            .text1(&body)
            .on_activated(move || {
                if let Some(window) = app_handle.get_webview_window(&window_target) {
                    let _ = window.unminimize();
                    let _ = window.show();
                    let _ = window.set_focus();
                }
                if window_target == "avatar" {
                    let event = if target == "recaps" { "avatar://open-recaps" } else { "avatar://expand" };
                    let _ = app_handle.emit_to("avatar", event, ());
                    announce_companion_visibility(&app_handle, true);
                }
                if target == "eod" {
                    let _ = app_handle.emit_to("main", "work-os://avatar-open-eod", ());
                }
                if target == "memory" {
                    let _ = app_handle.emit_to("main", "work-os://open-memory", ());
                }
                if target == "overdue" {
                    let _ = app_handle.emit_to("main", "work-os://avatar-open-overdue", ());
                }
                Ok(())
            })
            .show()
            .map_err(|error| error.to_string())
    }
    #[cfg(not(windows))]
    {
        let _ = (app, title, body, target);
        Err("click-to-focus notifications are only implemented for Windows".into())
    }
}
#[tauri::command]
fn open_work_os_auth(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let parsed = allowed_desktop_connect_url(&url)?;
    let href = parsed.as_str();
    if app.opener().open_url(href, None::<&str>).is_ok() {
        return Ok(());
    }
    #[cfg(windows)]
    {
        return open_https_url_windows(href);
    }
    #[cfg(not(windows))]
    {
        app.opener()
            .open_url(href, None::<&str>)
            .map_err(|error| error.to_string())
    }
}

fn show_main(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[tauri::command]
fn focus_main(app: tauri::AppHandle) {
    show_main(&app);
}

/// The floating companion's tray item, held in managed state so every show/hide
/// path can keep its label truthful about the window's real visibility.
struct CompanionTrayItem(std::sync::Mutex<Option<MenuItem<tauri::Wry>>>);

/// Keeps the tray label in step with the avatar window. Collapsed-to-orb still
/// counts as visible; only a full hide reads "Show companion".
fn sync_companion_item(app: &tauri::AppHandle, visible: bool) {
    if let Some(state) = app.try_state::<CompanionTrayItem>() {
        if let Ok(guard) = state.0.lock() {
            if let Some(item) = guard.as_ref() {
                let _ = item.set_text(if visible { "Hide companion" } else { "Show companion" });
            }
        }
    }
}

/// One visibility transition: the tray label and the main window's View menu
/// both read the same truth, so a hide from the avatar's own button or the
/// tray lands in the main menu without waiting for its visibility poll.
fn announce_companion_visibility(app: &tauri::AppHandle, visible: bool) {
    sync_companion_item(app, visible);
    let _ = app.emit_to("main", "work-os://companion-visibility", visible);
}

/// Hides the floating companion without quitting the app. Recover it from the
/// tray's "Show companion" item.
#[tauri::command]
fn hide_avatar(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("avatar") {
        let _ = window.hide();
    }
    announce_companion_visibility(&app, false);
}

#[tauri::command]
fn show_avatar(app: tauri::AppHandle) {
    let shown = if let Some(window) = app.get_webview_window("avatar") {
        let _ = window.show();
        let _ = window.set_focus();
        true
    } else {
        false
    };
    announce_companion_visibility(&app, shown);
}

/// Shows the main window, once per launch. A window the native fallback already
/// revealed, or that the person has since closed to the tray, is left alone.
/// Returns after the UI thread has actually shown it, so the splash can start
/// its entrance on a visible window.
fn reveal_main_window(app: &tauri::AppHandle) -> Result<(), String> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };
    if MAIN_WINDOW_REVEALED.swap(true, Ordering::SeqCst) {
        return Ok(());
    }
    if let Err(error) = window.show() {
        MAIN_WINDOW_REVEALED.store(false, Ordering::SeqCst);
        return Err(error.to_string());
    }
    let _ = window.set_focus();
    let (shown, wait) = std::sync::mpsc::channel();
    if app.run_on_main_thread(move || { let _ = shown.send(()); }).is_ok() {
        let _ = wait.recv_timeout(std::time::Duration::from_secs(2));
    }
    Ok(())
}

// Runs off the UI thread: decoding the icons and writing the taskbar file there
// froze the window just as the workspace was taking over from the splash.
#[tauri::command(async)]
fn set_update_channel_icon(
    app: tauri::AppHandle,
    channel: String,
    reveal: bool,
) -> Result<(), String> {
    let channel = if channel == "nightly" { "nightly" } else { "stable" };
    let turn = CHANNEL_ICON_TURN.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let app_bytes = channel_icon_bytes(channel);
    let app_icon = tauri::image::Image::from_bytes(app_bytes).map_err(|error| error.to_string())?;
    for label in ["main", "avatar"] {
        if let Some(window) = app.get_webview_window(label) {
            let _ = window.set_icon(app_icon.clone());
        }
    }
    let tray_icon = tauri::image::Image::from_bytes(channel_tray_icon_bytes(channel))
        .map_err(|error| error.to_string())?;
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_icon(Some(tray_icon));
    }
    #[cfg(windows)]
    set_windows_taskbar_icon(&app, channel)?;
    #[cfg(target_os = "macos")]
    set_macos_dock_icon(&app, app_bytes)?;
    drop(turn);
    if reveal {
        reveal_main_window(&app)?;
    }
    Ok(())
}

#[cfg(windows)]
fn set_windows_taskbar_icon(app: &tauri::AppHandle, channel: &str) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        LoadImageW, SendMessageW, ICON_BIG, IMAGE_ICON, LR_DEFAULTSIZE, LR_LOADFROMFILE, WM_SETICON,
    };

    let path = std::env::temp_dir().join(format!("work-os-{channel}-taskbar.ico"));
    std::fs::write(&path, channel_taskbar_icon_ico(channel)).map_err(|error| error.to_string())?;
    let wide: Vec<u16> = path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let icon = unsafe {
        LoadImageW(
            std::ptr::null_mut(),
            wide.as_ptr(),
            IMAGE_ICON,
            0,
            0,
            LR_LOADFROMFILE | LR_DEFAULTSIZE,
        )
    };
    if icon.is_null() {
        return Err("Could not load the release-channel taskbar icon".into());
    }
    for label in ["main", "avatar"] {
        if let Some(window) = app.get_webview_window(label) {
            if let Ok(hwnd) = window.hwnd() {
                // Tauri's set_icon updates only ICON_SMALL. The taskbar reads
                // ICON_BIG, so send that one explicitly as well.
                unsafe {
                    SendMessageW(hwnd.0, WM_SETICON, ICON_BIG as usize, icon as isize);
                }
            }
        }
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn set_macos_dock_icon(app: &tauri::AppHandle, bytes: &'static [u8]) -> Result<(), String> {
    app.run_on_main_thread(move || {
        use objc2::{AllocAnyThread, MainThreadMarker};
        use objc2_app_kit::{NSApplication, NSImage};
        use objc2_foundation::NSData;

        let marker = unsafe { MainThreadMarker::new_unchecked() };
        let application = NSApplication::sharedApplication(marker);
        let data = NSData::with_bytes(bytes);
        let Some(image) = NSImage::initWithData(NSImage::alloc(), &data) else {
            return;
        };
        unsafe { application.setApplicationIconImage(Some(&image)) };
    })
    .map_err(|error| error.to_string())
}

fn toggle_companion(app: &tauri::AppHandle) {
    let Some(window) = app.get_webview_window("avatar") else {
        return;
    };
    match window.is_visible() {
        Ok(true) => {
            let _ = window.hide();
            announce_companion_visibility(app, false);
        }
        _ => {
            let _ = window.show();
            let _ = window.set_focus();
            announce_companion_visibility(app, true);
        }
    }
}

/// Counter-invalidated whenever a watchdog is armed again or disarmed: at
/// most the latest armed watchdog can stay dangerous.
static EXIT_WATCHDOG_GENERATION: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// Set once a quit has been requested: the webview is asked for its clean-exit
/// breadcrumb exactly once, and a repeat request never starts a second wait.
static CLEAN_EXIT_REQUESTED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Guarantees the process dies once an exit has been requested. A graceful
/// shutdown can deadlock inside DLL detach (WebView2/COM teardown), leaving a
/// half-dead "Not Responding" process that then holds the executable locked
/// and blocks the installer. Once armed, a detached watchdog force-terminates
/// the process if the graceful exit has not completed after the grace window.
/// On a normal fast exit the process is gone long before the timer fires, so
/// the watchdog simply dies with it.
#[cfg(windows)]
fn arm_exit_watchdog(grace_seconds: u64) {
    use std::sync::atomic::Ordering;
    let generation = EXIT_WATCHDOG_GENERATION.fetch_add(1, Ordering::SeqCst);
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(grace_seconds));
        if EXIT_WATCHDOG_GENERATION.load(Ordering::SeqCst) != generation + 1 {
            return;
        }
        // SAFETY: terminating the current process; the handle is a static
        // pseudo-handle and the call only fails if the process is already
        // exiting, which is exactly the outcome we want.
        let _ = unsafe {
            windows_sys::Win32::System::Threading::TerminateProcess(
                windows_sys::Win32::System::Threading::GetCurrentProcess(),
                0,
            )
        };
    });
}

/// Armed from the frontend a beat before the updater's Windows install step
/// (which ends in `std::process::exit(0)`), so a hung detach during that exit
/// cannot leave a zombie process holding the executable lock. Disarmed again
/// by the frontend whenever the install step rejects, so the still-running
/// application is never terminated after a failed launch.
///
/// The grace is deliberately generous: antivirus holds on the unsigned
/// installer spawn have been observed past 50s, and the NSIS hooks tolerate
/// a lingering executable (kill ladder, then rename-then-continue), so a
/// slow exit costs nothing while a short fuse kills the app mid-spawn.
#[cfg(windows)]
const UPDATE_EXIT_WATCHDOG_GRACE_SECS: u64 = 120;

#[tauri::command]
fn arm_update_exit_watchdog() {
    #[cfg(windows)]
    arm_exit_watchdog(UPDATE_EXIT_WATCHDOG_GRACE_SECS);
}

/// Cancels every currently armed exit watchdog.
#[tauri::command]
fn disarm_update_exit_watchdog() {
    use std::sync::atomic::Ordering;
    EXIT_WATCHDOG_GENERATION.fetch_add(1, Ordering::SeqCst);
}

static WORKTIVITY_CONTROL_MUTEX: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Performs a user-requested Worktivity desktop action. The provider API
/// preflights and verifies the resulting attendance state; this local command
/// only controls the installed Worktivity UI through its loopback CDP target.
#[tauri::command]
async fn worktivity_control(app: tauri::AppHandle, action: String) -> serde_json::Value {
    if action != "finish" && !["clock_in", "clock_out", "pause", "resume"].contains(&action.as_str()) {
        return serde_json::json!({ "status": "error", "message": "Invalid Worktivity clock action." });
    }
    #[cfg(windows)]
    {
        let script = match app.path().resolve(
            "resources/worktivity-controller.ps1",
            BaseDirectory::Resource,
        ) {
            Ok(path) => path,
            Err(error) => {
                return serde_json::json!({ "status": "error", "message": format!("Worktivity controller resource is unavailable: {error}") })
            }
        };
        let run = tauri::async_runtime::spawn_blocking(move || {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            let _guard = WORKTIVITY_CONTROL_MUTEX
                .lock()
                .map_err(|_| "Worktivity control is already running.".to_string())?;
            let output = std::process::Command::new("powershell.exe")
                .arg("-NoProfile")
                .arg("-NonInteractive")
                .arg("-ExecutionPolicy")
                .arg("Bypass")
                .arg("-File")
                .arg(&script)
                .arg("-Action")
                .arg(&action)
                .creation_flags(CREATE_NO_WINDOW)
                .output()
                .map_err(|error| format!("Could not start the Worktivity controller: {error}"))?;
            if !output.status.success() {
                return Err("The Worktivity controller did not complete.".to_string());
            }
            serde_json::from_slice::<serde_json::Value>(&output.stdout)
                .map_err(|_| "The Worktivity controller returned an invalid result.".to_string())
        });
        return match run.await {
            Ok(Ok(result)) => result,
            Ok(Err(message)) => serde_json::json!({ "status": "error", "message": message }),
            Err(error) => {
                serde_json::json!({ "status": "error", "message": format!("Worktivity control failed: {error}") })
            }
        };
    }
    #[cfg(not(windows))]
    {
        let _ = (app, action);
        serde_json::json!({ "status": "not_supported", "message": "Worktivity clock controls are available from the Windows Companion." })
    }
}

#[tauri::command]
async fn finish_worktivity_control(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(windows)]
    {
        let result = worktivity_control(app, "finish".to_string()).await;
        if result.get("status").and_then(serde_json::Value::as_str) == Some("restored") {
            Ok(())
        } else {
            Err(result.get("message").and_then(serde_json::Value::as_str)
                .unwrap_or("Worktivity could not close its temporary local control connection.").to_string())
        }
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        Ok(())
    }
}

#[cfg(not(windows))]
fn arm_exit_watchdog(_grace_seconds: u64) {}

/// Asks every window to write its clean-exit breadcrumb before the process goes
/// away.
///
/// The webview's own unload handler does not run when the host tears the
/// process down, so without this a normal quit left the boot breadcrumb dirty
/// and the next launch reported it as a crash — an error-level entry the
/// employee cannot act on. The exit watchdog stays armed, so a stuck webview
/// still cannot keep the process alive, and a killed process still leaves the
/// breadcrumb dirty for exactly the case it exists to catch.
fn request_clean_exit(app: &tauri::AppHandle) {
    arm_exit_watchdog(4);
    if CLEAN_EXIT_REQUESTED.swap(true, std::sync::atomic::Ordering::SeqCst) {
        // A quit is already in flight; let its own delayed exit land.
        return;
    }
    let _ = app.emit("work-os://app-quit", ());
    let handle = app.clone();
    std::thread::spawn(move || {
        // A beat for the webview to run its listener; the watchdog armed above
        // is the backstop if that never happens.
        std::thread::sleep(std::time::Duration::from_millis(250));
        handle.exit(0);
    });
}

/// Quit the whole companion (not just hide its window), through the same
/// clean-exit path as the tray menu so the next launch never reads a crash.
#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    request_clean_exit(&app);
}

/* ── Voice input: hold-to-talk ─────────────────────────────────────────────
 *
 * Ctrl + M is registered as a real global shortcut so the hold reaches the
 * companion from any application, and so the *release* ends the capture. The
 * frontend only ever receives start/stop/cancel; it owns the microphone, the
 * recording cap, and the transcription request.
 */

/// The route a press is bound to, remembered so the release cannot land on a
/// different window than the one the press opened.
struct VoiceHotkeyRoute(std::sync::Mutex<Option<&'static str>>);

/// Truthful registration state, so Settings never shows a switch that claims
/// the shortcut is live when Windows (or another app) refused it.
#[derive(serde::Serialize)]
struct VoiceHotkeyStatus {
    enabled: bool,
    shortcut: String,
    error: Option<String>,
}

struct VoiceHotkey(std::sync::Mutex<VoiceHotkeyStatus>);

const VOICE_SHORTCUT_LABEL: &str = "Ctrl + M";

/// Addressed payload for every voice event.
///
/// `emit_to` alone is not enough to reach one window: a webview listener
/// registered without an explicit target is stored as `EventTarget::Any`, and
/// Tauri's own filter short-circuits on that (`match_any_or_filter`), so every
/// window receives every targeted emit. Each window therefore checks the
/// address before acting.
fn voice_event(target: &str) -> serde_json::Value {
    serde_json::json!({ "target": target })
}

fn voice_shortcut() -> tauri_plugin_global_shortcut::Shortcut {
    use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut};
    Shortcut::new(Some(Modifiers::CONTROL), Code::KeyM)
}

/// What the host can see of the main window: whether it holds the keyboard
/// focus, and whether it is on screen at all.
///
/// A minimized window can still report focus on Windows, so "focused" alone
/// is not the same as "the employee can see it". A hold recorded into a
/// minimized window is invisible, and its webview is suspended with the
/// window, so the upload never completes until the window comes back.
fn main_window_state(app: &tauri::AppHandle) -> (bool, bool) {
    let Some(window) = app.get_webview_window("main") else {
        return (false, true);
    };
    let focused = window.is_focused().unwrap_or(false);
    let minimized = window.is_minimized().unwrap_or(false);
    let visible = window.is_visible().unwrap_or(true);
    (focused, minimized || !visible)
}

/// The window that owns a capture, and what the host saw when it chose.
struct VoiceRoute {
    target: &'static str,
    /// The app window holds the keyboard focus.
    app_focused: bool,
    /// The app window is on screen (not minimized, not hidden).
    app_on_screen: bool,
}

/// The window the employee is actually looking at owns the capture.
///
/// Focus, not visibility: the floating companion is on screen almost always
/// (collapsed-to-orb still counts as visible), so a visibility test hands it
/// every hold — including the ones made while the employee is working in the
/// app — and steals focus from the window they were typing in. Only the
/// focused window is chosen; when the app is in the background the hold goes
/// to the small floating companion instead.
///
/// A window the employee cannot see is never the target, even when the
/// operating system still reports it as focused: the capture would run in a
/// window that shows nothing, and its suspended webview would leave the
/// transcript stuck on "Transcribing…" until the app is brought back.
fn voice_route(app: &tauri::AppHandle) -> VoiceRoute {
    let (focused, hidden) = main_window_state(app);
    VoiceRoute {
        target: if focused && !hidden { "main" } else { "avatar" },
        app_focused: focused,
        app_on_screen: !hidden,
    }
}

/// Brings the capture surface forward without disturbing the other one. The
/// floating companion is shown and focused; the main window is deliberately
/// left alone — it already holds focus when it is the target, and raising it
/// on a background press is exactly the interruption this routing avoids.
fn focus_voice_target(app: &tauri::AppHandle, target: &str) {
    if target == "avatar" {
        show_avatar(app.clone());
    }
}

fn set_voice_shortcut(app: &tauri::AppHandle, enabled: bool) -> VoiceHotkeyStatus {
    use tauri_plugin_global_shortcut::GlobalShortcutExt;
    let manager = app.global_shortcut();
    let shortcut = voice_shortcut();
    let mut status = VoiceHotkeyStatus {
        enabled,
        shortcut: VOICE_SHORTCUT_LABEL.to_string(),
        error: None,
    };
    let result = if enabled {
        if manager.is_registered(shortcut.clone()) {
            Ok(())
        } else {
            manager.register(shortcut)
        }
    } else {
        manager.unregister(shortcut)
    };
    if let Err(_error) = result {
        status.enabled = false;
        status.error = Some(
            "Hold-to-talk is unavailable — another application may already own Ctrl + M.".to_string(),
        );
    }
    status
}

#[tauri::command]
fn voice_hotkey_status(app: tauri::AppHandle) -> VoiceHotkeyStatus {
    let state = app.state::<VoiceHotkey>();
    // The guard must be a local: a temporary in the match scrutinee would be
    // dropped after `state`, and rustc rejects the borrow outliving it (E0597).
    let locked = state.0.lock();
    match locked {
        Ok(status) => VoiceHotkeyStatus {
            enabled: status.enabled,
            shortcut: status.shortcut.clone(),
            error: status.error.clone(),
        },
        Err(_) => VoiceHotkeyStatus {
            enabled: false,
            shortcut: VOICE_SHORTCUT_LABEL.to_string(),
            error: Some("Hold-to-talk state is unavailable.".to_string()),
        },
    }
}

#[tauri::command]
fn set_voice_hotkey(app: tauri::AppHandle, enabled: bool) -> VoiceHotkeyStatus {
    let status = set_voice_shortcut(&app, enabled);
    if let Some(state) = app.try_state::<VoiceHotkey>() {
        if let Ok(mut current) = state.0.lock() {
            *current = VoiceHotkeyStatus {
                enabled: status.enabled,
                shortcut: status.shortcut.clone(),
                error: status.error.clone(),
            };
        }
    }
    status
}

/// WebView2 answers media-capture permission requests through
/// `PermissionRequested`, and with no handler registered the request is
/// denied outright — WebView2 has no permission UI of its own — so
/// `getUserMedia` rejects with NotAllowedError even when Windows already lets
/// the app record. Answer the microphone request for the app's own origin
/// only; the OS privacy setting still applies on top.
#[cfg(windows)]
fn allow_microphone_capture(window: &tauri::WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_PERMISSION_KIND_MICROPHONE, COREWEBVIEW2_PERMISSION_STATE_ALLOW,
    };
    use webview2_com::PermissionRequestedEventHandler;
    let _ = window.with_webview(|webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else {
            return;
        };
        let handler = PermissionRequestedEventHandler::create(Box::new(|_, args| {
            let Some(args) = args else { return Ok(()) };
            let mut kind = Default::default();
            args.PermissionKind(&mut kind)?;
            if kind != COREWEBVIEW2_PERMISSION_KIND_MICROPHONE {
                return Ok(());
            }
            let mut uri = Default::default();
            args.Uri(&mut uri)?;
            let origin = webview2_com::take_pwstr(uri);
            if !origin.starts_with("tauri://localhost")
                && !origin.starts_with("https://tauri.localhost")
                && !origin.starts_with("http://tauri.localhost")
            {
                return Ok(());
            }
            args.SetState(COREWEBVIEW2_PERMISSION_STATE_ALLOW)?;
            Ok(())
        }));
        let mut token = 0;
        let _ = core.add_PermissionRequested(&handler, &mut token);
    });
}

#[cfg(not(windows))]
fn allow_microphone_capture(_window: &tauri::WebviewWindow) {}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(day_monitor::DayMonitorState::default())
        .plugin(tauri_plugin_single_instance::init(|app, args, _| {
            show_main(app);
            if args.iter().any(|arg| arg.starts_with("wrazy-workos://")) {
                let _ = app.emit("work-os://deep-link-instance", args);
            }
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    use tauri_plugin_global_shortcut::ShortcutState;
                    if shortcut != &voice_shortcut() {
                        return;
                    }
                    let route = app.state::<VoiceHotkeyRoute>();
                    match event.state() {
                        ShortcutState::Pressed => {
                            let decision = voice_route(app);
                            let target = decision.target;
                            if let Ok(mut current) = route.0.lock() {
                                *current = Some(target);
                            }
                            /* One capture at a time: the hold owns it, so the
                               other window gives up whatever it was doing
                               before this one starts. A press can therefore
                               never leave two recorders live. */
                            let other = if target == "avatar" { "main" } else { "avatar" };
                            let _ = app.emit_to(other, "work-os://voice/cancel", voice_event(other));
                            focus_voice_target(app, target);
                            diagnostics::host_event(
                                app,
                                "voice.hotkey",
                                &format!(
                                    "Hold-to-talk start routed to the {target} window (app focused={}, app on screen={})",
                                    decision.app_focused, decision.app_on_screen
                                ),
                                diagnostics::DiagnosticLevel::Info,
                            );
                            let _ = app.emit_to(target, "work-os://voice/start", voice_event(target));
                        }
                        ShortcutState::Released => {
                            let target = route.0.lock().ok().and_then(|mut current| current.take());
                            match target {
                                Some(target) => {
                                    let _ = app.emit_to(target, "work-os://voice/stop", voice_event(target));
                                }
                                /* No press was recorded to bind this release
                                   to, so stop both: a capture must never
                                   outlive the hold that opened it. */
                                None => {
                                    let _ = app.emit_to("main", "work-os://voice/stop", voice_event("main"));
                                    let _ = app.emit_to("avatar", "work-os://voice/stop", voice_event("avatar"));
                                }
                            }
                        }
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            day_monitor::claim_day_monitor,
            day_monitor::publish_day_monitor,
            day_monitor::read_day_monitor,
            day_monitor::release_day_monitor,
            vault_password::get_vault_password,
            vault_password::reset_local_vault,
            vault_password::vault_open_trouble,
            vault_store::open_local_vault,
            vault_store::read_local_vault,
            vault_store::write_local_vault,
            vault_store::remove_local_vault,
            local_settings::ensure_local_settings,
            session_guard::app_heartbeat,
            arm_update_exit_watchdog,
            disarm_update_exit_watchdog,
            quit_app,
            app_menu::sync_app_menu,
            notify_focus,
            focus_main,
            hide_avatar,
            show_avatar,
            open_work_os_auth,
            worktivity_control,
            finish_worktivity_control,
            voice_hotkey_status,
            set_voice_hotkey,
            set_update_channel_icon,
            debug_window::open_debug_window,
            diagnostics::diagnostics_emit,
            diagnostics::diagnostics_page,
            diagnostics::diagnostics_export,
            diagnostics::open_logs_dir
        ])
        .setup(|app| {
            // Start the diagnostics trail before anything that can fail. The
            // first frame, menu install, monitor fit and vault directories all
            // run below, and a failure there used to leave no app-info.json and
            // no log to tell a support report where startup stopped.
            diagnostics::init(app.handle())
                .map_err(|error| Box::<dyn std::error::Error>::from(error))?;
            // macOS always shows a system menu bar; route its Work OS items
            // back to the window that owns the actions. Tray items carry their
            // own handler and never use the `menu:` prefix.
            app.on_menu_event(|app, event| {
                app_menu::handle_menu_event(app, event.id.as_ref());
            });
            // Replace the framework's default File/View/Window menu before the
            // first frame, so macOS never flashes destinations Work OS does
            // not have. The frontend fills in Workspace/Go/View/Help once the
            // shell knows which surface is on screen.
            #[cfg(target_os = "macos")]
            if let Err(error) = app_menu::install(app.handle(), Vec::new()) {
                diagnostics::host_event(
                    app.handle(),
                    "menu.native.initial_failed",
                    &format!("Could not install the initial macOS menu bar: {error}"),
                    diagnostics::DiagnosticLevel::Warn,
                );
            }
            // Fit the window before anything renders: the configured 1000x960
            // window is taller than a 13-inch MacBook's work area, and macOS
            // only keeps the title bar on screen, so the bottom row of the UI
            // sat below the physical display.
            if let Some(window) = app.get_webview_window("main") {
                #[cfg(windows)]
                if let Err(error) = window.set_decorations(false) {
                    diagnostics::host_event(
                        app.handle(),
                        "window.main.decorations_failed",
                        &format!("Could not remove the native title bar: {error}"),
                        diagnostics::DiagnosticLevel::Warn,
                    );
                }
                window_fit::fit_to_work_area(&window, app.handle());
            }
            // The Stronghold plugin derives its key with Argon2 and writes the
            // salt with `std::fs::write(..).expect(..)` (kdf.rs) — it never
            // creates the directory itself. On macOS nothing else creates the
            // app data directory before this point, so a first launch on a
            // fresh Mac panicked with "Failed to write salt for Stronghold"
            // (Os code 2) and the vault could never open: the loading screen
            // never resolved, on every retry. Both directories are made here,
            // because the salt lives in the local data directory while the
            // vault file lives in the app data directory (the same place on
            // macOS, two different ones on Windows).
            ensure_vault_directories([
                app.path().app_local_data_dir()?,
                app.path().app_data_dir()?,
            ])?;
            let salt_path = app.path().app_local_data_dir()?.join("stronghold-salt");
            app.handle()
                .plugin(tauri_plugin_stronghold::Builder::with_argon2(&salt_path).build())?;
            // The vault key is read by its own worker thread: a credential-store
            // access can wait on a system dialog (macOS raises one after an
            // in-place update changes the ad-hoc signature), and that must never
            // happen on the main thread or twice per launch.
            vault_password::init(app.handle());
            vault_store::init(app.handle()).map_err(|_| "Could not start the local vault worker")?;
            // Reap a predecessor that died without exiting — a tray app left
            // behind by a shutdown or a hung teardown would otherwise swallow
            // every later launch through the single-instance handoff — then
            // record this instance as alive.
            session_guard::start(app.handle());
            #[cfg(any(target_os = "linux", windows))]
            app.deep_link().register_all()?;

            // Voice input: answer WebView2's microphone permission request for
            // both windows, then arm the hold-to-talk shortcut. The frontend
            // corrects the registration from the stored preference on boot.
            for label in ["main", "avatar"] {
                if let Some(window) = app.get_webview_window(label) {
                    allow_microphone_capture(&window);
                }
            }
            let hotkey = set_voice_shortcut(app.handle(), true);
            app.manage(VoiceHotkeyRoute(std::sync::Mutex::new(None)));
            app.manage(VoiceHotkey(std::sync::Mutex::new(hotkey)));

            let show = MenuItem::with_id(app, "show", "Open My Day", true, None::<&str>)?;
            let companion = MenuItem::with_id(app, "companion", "Hide companion", true, None::<&str>)?;
            let capture = MenuItem::with_id(app, "capture", "Quick update", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &companion, &capture, &quit])?;
            app.manage(CompanionTrayItem(std::sync::Mutex::new(Some(companion.clone()))));
            let mut tray = TrayIconBuilder::with_id("main")
                .menu(&menu)
                .tooltip("Work OS Companion");
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.on_menu_event(move |app, event| match event.id.as_ref() {
                "show" => show_main(app),
                "companion" => toggle_companion(app),
                "capture" => {
                    show_main(app);
                    let _ = app.emit("work-os://capture", ());
                }
                "quit" => request_clean_exit(app),
                _ => {}
            })
            .on_tray_icon_event(|tray, event| {
                if let TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } = event
                {
                    show_main(tray.app_handle());
                }
            })
            .build(app)?;

            if let Some(window) = app.get_webview_window("main") {
                let handle = app.handle().clone();
                window.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        diagnostics::host_event(&handle, "window.main.close_hidden", "Close requested; hid to tray instead of exiting", diagnostics::DiagnosticLevel::Info);
                        if let Some(window) = handle.get_webview_window("main") {
                            let _ = window.hide();
                        }
                        // The app returns to its first page while it is out of sight.
                        let _ = handle.emit_to("main", "work-os://main-window-closed", ());
                    }
                });
                diagnostics::host_event(app.handle(), "window.main.ready", "Main window ready", diagnostics::DiagnosticLevel::Info);
            } else {
                diagnostics::host_event(app.handle(), "window.main.missing", "Main window was not created", diagnostics::DiagnosticLevel::Error);
            }
            // Never leave the app invisible if the vault gate is slow or the
            // frontend fails before it can reveal the window. This runs after
            // the first frame has had time to apply the stored release channel.
            {
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(2000));
                    if MAIN_WINDOW_REVEALED.load(Ordering::SeqCst) {
                        return;
                    }
                    if let Some(window) = handle.get_webview_window("main") {
                        if window.is_visible().unwrap_or(false) {
                            MAIN_WINDOW_REVEALED.store(true, Ordering::SeqCst);
                            return;
                        }
                        if window.show().is_ok() {
                            MAIN_WINDOW_REVEALED.store(true, Ordering::SeqCst);
                        }
                    }
                });
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Work OS Companion")
        .run(|app, event| {
            match event {
                #[cfg(target_os = "macos")]
                tauri::RunEvent::Reopen { .. } => show_main(app),
                tauri::RunEvent::ExitRequested { api, code, .. } => {
                    // Arm the terminate watchdog whenever the process begins
                    // exiting: a hung detach (WebView2/COM) can never outlive
                    // the exit request.
                    arm_exit_watchdog(4);
                    // A user-initiated quit (Cmd+Q, the tray, the Dock) is held
                    // for a beat so the webview can write its clean-exit
                    // breadcrumb; programmatic exits — our own delayed exit or
                    // the updater's install step — fall straight through.
                    if code.is_none() {
                        api.prevent_exit();
                        request_clean_exit(app);
                    }
                }
                // A clean exit leaves nothing for the next launch to reap.
                tauri::RunEvent::Exit => session_guard::clear(app),
                _ => {}
            }
        });
}

#[cfg(test)]
mod tests {
    use super::{
        allowed_desktop_connect_url, channel_icon_bytes, channel_taskbar_icon_ico,
        channel_tray_icon_bytes, NIGHTLY_ICON_ICO, NIGHTLY_ICON_PNG, NIGHTLY_TRAY_PNG,
        STABLE_ICON_ICO, STABLE_ICON_PNG,
    };

    #[test]
    fn release_channel_selects_the_runtime_icon() {
        assert!(NIGHTLY_ICON_PNG.starts_with(b"\x89PNG\r\n\x1a\n"));
        assert!(NIGHTLY_ICON_ICO.starts_with(b"\x00\x00\x01\x00"));
        assert!(NIGHTLY_TRAY_PNG.starts_with(b"\x89PNG\r\n\x1a\n"));
        assert_eq!(
            channel_icon_bytes("nightly").as_ptr(),
            NIGHTLY_ICON_PNG.as_ptr()
        );
        assert_eq!(
            channel_icon_bytes("stable").as_ptr(),
            STABLE_ICON_PNG.as_ptr()
        );
        assert_eq!(
            channel_icon_bytes("unknown").as_ptr(),
            STABLE_ICON_PNG.as_ptr()
        );
        assert_eq!(
            channel_taskbar_icon_ico("nightly").as_ptr(),
            NIGHTLY_ICON_ICO.as_ptr()
        );
        assert_eq!(
            channel_taskbar_icon_ico("stable").as_ptr(),
            STABLE_ICON_ICO.as_ptr()
        );
        assert_eq!(
            channel_tray_icon_bytes("nightly").as_ptr(),
            NIGHTLY_TRAY_PNG.as_ptr()
        );
        assert_eq!(
            channel_tray_icon_bytes("stable").as_ptr(),
            STABLE_ICON_PNG.as_ptr()
        );
    }

    #[test]
    fn allows_an_https_workspace_host() {
        let result = allowed_desktop_connect_url(
            "https://srv1726015.tailbf7608.ts.net/work-os/desktop/connect?state=test",
        );
        assert!(result.is_ok());
    }

    #[test]
    fn rejects_non_https_workspace_urls() {
        let result = allowed_desktop_connect_url(
            "http://srv1726015.tailbf7608.ts.net/work-os/desktop/connect?state=test",
        );
        assert!(result.is_err());
    }
}
