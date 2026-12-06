use std::{fs, path::PathBuf};

use serde::{Deserialize, Serialize};

const MAX_SOUND_BYTES: u64 = 10 * 1024 * 1024;
const NOTIFICATION_SOUND_EXTENSIONS: [&str; 6] = ["ogg", "mp3", "wav", "m4a", "aac", "flac"];

#[derive(Debug, Deserialize)]
pub(crate) struct NotificationSoundPathArgs {
    path: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct NotificationSoundPathResult {
    ok: bool,
    path: Option<String>,
    reason: Option<&'static str>,
}

/// Validates a renderer-supplied notification sound path before the web layer
/// hands it to an `<audio>` element, mirroring Electron's main-process checks.
#[tauri::command]
pub(crate) fn mio_notification_sound_path(
    args: NotificationSoundPathArgs,
) -> NotificationSoundPathResult {
    let path = PathBuf::from(&args.path);
    if !path.is_absolute() {
        return NotificationSoundPathResult {
            ok: false,
            path: None,
            reason: Some("invalid-path"),
        };
    }
    let extension = path
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase());
    if !extension
        .as_deref()
        .is_some_and(|value| NOTIFICATION_SOUND_EXTENSIONS.contains(&value))
    {
        return NotificationSoundPathResult {
            ok: false,
            path: None,
            reason: Some("unsupported-type"),
        };
    }
    let metadata = match fs::metadata(&path) {
        Ok(metadata) => metadata,
        // Why read-failed, not missing-path: main's loadSound catch reports a
        // deleted file as read-failed; missing-path is the unconfigured path.
        Err(_) => {
            return NotificationSoundPathResult {
                ok: false,
                path: None,
                reason: Some("read-failed"),
            }
        }
    };
    if !metadata.is_file() {
        return NotificationSoundPathResult {
            ok: false,
            path: None,
            reason: Some("invalid-path"),
        };
    }
    if metadata.len() > MAX_SOUND_BYTES {
        return NotificationSoundPathResult {
            ok: false,
            path: None,
            reason: Some("too-large"),
        };
    }
    NotificationSoundPathResult {
        ok: true,
        path: Some(args.path),
        reason: None,
    }
}
