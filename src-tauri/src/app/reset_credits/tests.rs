use super::*;
use crate::domain::reset_credit_details::ResetCreditItem;
use crate::domain::settings::StoredSettings;
use crate::domain::usage::{DashboardErrorCode, UsageAccountIdentity};
use crate::infra::accounts::{AccountStore, ImportSource, ManagedAccount};
use chrono::Duration;
use std::{cell::Cell, fs};

#[tokio::test]
async fn expiry_checks_respect_quiet_hours_generations_and_monitoring_without_a_window() {
    let dir = std::env::temp_dir().join(format!("codex-expiry-test-{}", rand::random::<u64>()));
    let store = AccountStore::open(dir.join("accounts")).unwrap();
    let id = store
        .import_document(
            &serde_json::json!({"tokens":{"account_id":"fixture","access_token":"fixture"}}),
            ImportSource::BrowserLogin,
        )
        .unwrap();
    fs::remove_file(store.auth_path(&id)).unwrap(); // Only cached reads are permitted in this test.
    let root = AppState::new(
        usage::UsageClient::new().unwrap(),
        StoredSettings::default(),
        dir.join("settings.json"),
    )
    .unwrap();
    let state = AppState::for_account(
        root.usage_client.clone(),
        root.shared.clone(),
        &store.account_directory(&id),
        Some(ManagedAccount::new(id.clone(), store.clone())),
    )
    .unwrap();
    state.reset_credit_notifications.observe(
        &UsageAccountIdentity::AccountId("fixture".into()),
        Some(ResetCreditAvailability {
            available_count: 1,
            applicable_available_count: Some(0),
        }),
    );
    let now = Utc::now();
    let expiry = now + Duration::hours(30);
    let ready = || {
        Ok(vec![ResetCreditItem {
            expires_at: Some(expiry),
            status: "available",
            supported_by_plan: None,
        }])
    };
    let populate_cache = |result| {
        let mut cache = state.reset_credit_cache.lock().unwrap();
        cache.observe_count(Some(1));
        let generation = cache.generation();
        cache.finish(generation, &id, result, now);
    };
    populate_cache(ready());
    let calls = Cell::new(0);
    let notify = |label: String, language, notice: &ExpiryNotice| {
        assert_eq!(label, store.config(&id).unwrap().label);
        assert_eq!(language, Language::ZhCn);
        assert_eq!(
            notice,
            &ExpiryNotice {
                count: 1,
                earliest: expiry
            }
        );
        calls.set(calls.get() + 1);
        true
    };
    check_expiry(&state, 0, notify).await; // master off
    {
        let mut stored = state.stored_settings();
        stored.preferences.language = Language::ZhCn;
        let prefs = &mut stored.preferences.notifications;
        prefs.enabled = true;
        prefs.reset_credit_enabled = false; // arrival and expiry are independent
        prefs.reset_credit_expiry_enabled = false;
    }
    check_expiry(&state, 0, notify).await;
    {
        let mut stored = state.stored_settings();
        let prefs = &mut stored.preferences.notifications;
        prefs.reset_credit_expiry_enabled = true;
        prefs.quiet_hours_enabled = true;
        let local = Local::now();
        prefs.quiet_hours_start = (local - Duration::hours(4)).format("%H:%M").to_string();
        prefs.quiet_hours_end = (local + Duration::hours(4)).format("%H:%M").to_string();
    }
    check_expiry(&state, 0, notify).await;
    state
        .stored_settings()
        .preferences
        .notifications
        .quiet_hours_enabled = false;
    check_expiry(&state, 1, notify).await; // mismatched refresh generation
    populate_cache(Err(DashboardErrorCode::Network)); // stale details never alert
    check_expiry(&state, 0, notify).await;
    populate_cache(ready());
    let mut config = store.config(&id).unwrap();
    config.enabled = false;
    store.update(config.clone()).unwrap();
    check_expiry(&state, 0, notify).await;
    assert_eq!(calls.get(), 0);
    config.enabled = true;
    store.update(config).unwrap();
    tokio::join!(
        check_expiry(&state, 0, notify),
        check_expiry(&state, 0, notify)
    );
    assert_eq!(calls.get(), 1);
    state.retired.store(true, Ordering::Release);
    assert!(state.reset_credit_details(false).await.is_err());
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn expiry_messages_include_local_date_and_earliest_time_in_both_languages() {
    let mut notice = ExpiryNotice {
        count: 2,
        earliest: "2030-04-01T22:03:45Z".parse().unwrap(),
    };
    let date = notice
        .earliest
        .with_timezone(&Local)
        .format("%Y/%m/%d %H:%M")
        .to_string();
    let zh = expiry_body(Language::ZhCn, &notice);
    let en = expiry_body(Language::En, &notice);
    assert!(zh.contains("2 张重置卡") && zh.contains(&date));
    assert!(en.contains("2 reset credits") && en.contains(&date));
    notice.count = 1;
    assert!(expiry_body(Language::En, &notice).contains("1 reset credit expires"));
}
