use crate::app::state::normalize_general_settings;
use crate::domain::settings::Language;
use crate::domain::settings::NotificationSettings;
use crate::domain::settings::Settings;

#[test]
fn general_settings_cannot_bypass_side_effect_commands() {
    let current = Settings {
        notifications: NotificationSettings {
            enabled: false,
            ..NotificationSettings::default()
        },
        history_enabled: true,
        ..Settings::default()
    };
    let requested = Settings {
        notifications: NotificationSettings {
            enabled: true,
            low_quota_threshold_percent: 42,
            ..NotificationSettings::default()
        },
        history_enabled: false,
        language: Language::En,
        ..Settings::default()
    };

    let normalized = normalize_general_settings(requested, &current);
    assert!(!normalized.notifications.enabled);
    assert!(normalized.history_enabled);
    assert_eq!(normalized.notifications.low_quota_threshold_percent, 42);
    assert_eq!(normalized.language, Language::En);
}

fn fixture() -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!("codex-state-{}", rand::random::<u64>()));
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

fn open_state(dir: &std::path::Path) -> super::AppState {
    super::AppState::new(
        super::UsageClient::new().unwrap(),
        super::StoredSettings::default(),
        dir.join(super::SETTINGS_FILE_NAME),
    )
}

#[test]
fn updater_remembers_early_opt_out_and_ignores_unrelated_saves() {
    let dir = fixture();
    let state = open_state(&dir);
    let mut settings = state.current_settings();
    settings.auto_check_updates = false;
    state.save_preferences(settings.clone()).unwrap();
    let mut receiver = state.shared.update_check_sender.subscribe();
    assert!(!*receiver.borrow_and_update());
    settings.always_on_top = !settings.always_on_top;
    state.save_preferences(settings.clone()).unwrap();
    assert!(!receiver.has_changed().unwrap());
    settings.auto_check_updates = true;
    state.save_preferences(settings.clone()).unwrap();
    assert!(receiver.has_changed().unwrap());
    assert!(*receiver.borrow_and_update());
    state.save_preferences(settings).unwrap();
    assert!(!receiver.has_changed().unwrap());
    std::fs::remove_dir_all(dir).unwrap();
}

#[tokio::test]
async fn incompatible_or_unreadable_history_is_read_only_even_after_refresh() {
    for unreadable in [true, false] {
        let dir = fixture();
        let path = dir.join(super::USAGE_HISTORY_FILE_NAME);
        let newer = br#"{"schemaVersion":999,"streams":[]}"#;
        if unreadable {
            std::fs::create_dir(&path).unwrap();
        } else {
            std::fs::write(&path, newer).unwrap();
        }
        let state = open_state(&dir);
        assert!(state.shared.usage_history.lock().await.read_only);
        if unreadable {
            std::fs::remove_dir(&path).unwrap();
        }
        let result = state
            .apply_history_to_snapshot(
                &mut super::DashboardSnapshot::default(),
                &super::UsageAccountIdentity::AccountId("fixture".into()),
                None,
            )
            .await;
        assert!(!result.changed);
        if unreadable {
            assert!(!path.exists());
        } else {
            assert_eq!(std::fs::read(path).unwrap(), newer);
        }
        std::fs::remove_dir_all(dir).unwrap();
    }
}

#[tokio::test]
async fn corrupt_history_is_preserved_before_rebuilding() {
    let dir = fixture();
    let path = dir.join(super::USAGE_HISTORY_FILE_NAME);
    let original = b"{invalid";
    std::fs::write(&path, original).unwrap();
    let state = open_state(&dir);
    assert!(!state.shared.usage_history.lock().await.read_only);
    let backup = std::fs::read_dir(&dir)
        .unwrap()
        .flatten()
        .find(|entry| {
            entry
                .file_name()
                .to_string_lossy()
                .starts_with("usage-history.corrupt-")
        })
        .unwrap();
    assert_eq!(std::fs::read(backup.path()).unwrap(), original);
    assert_eq!(
        super::load_history(&path).status,
        super::HistoryStorageStatus::Ready
    );
    std::fs::remove_dir_all(dir).unwrap();
}

#[tokio::test]
async fn paused_history_and_missing_account_cannot_change_the_previous_partition() {
    let dir = fixture();
    let state = open_state(&dir);
    state.stored_settings().preferences.history_enabled = false;
    let mut runtime = state.shared.usage_history.lock().await;
    runtime
        .history
        .select_account(super::AccountIdentity::AccountId("previous"))
        .unwrap();
    let before = runtime.history.clone();
    assert_eq!(
        state.select_history_account(&mut runtime),
        Err("accountMissing".into())
    );
    drop(runtime);
    let result = state
        .apply_history_to_snapshot(
            &mut super::DashboardSnapshot::default(),
            &super::UsageAccountIdentity::AccountId("other".into()),
            None,
        )
        .await;
    assert!(!result.changed);
    assert_eq!(state.shared.usage_history.lock().await.history, before);
    assert!(!state.shared.history_path.exists());
    std::fs::remove_dir_all(dir).unwrap();
}
