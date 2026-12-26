use crate::app::refresh::refresh_completed_since;
use crate::app::refresh::refresh_result_is_current;
use crate::app::refresh::scheduled_deadline_is_current;
use crate::app::state::AppState;
use crate::app::state::HistoryRefreshEffect;
use crate::app::state::RefreshResult;
use crate::domain::settings::StoredSettings;
use crate::domain::usage::DashboardSnapshot;
use crate::domain::usage::DashboardStatus;
use crate::infra::usage::UsageClient;
use chrono::Duration as ChronoDuration;
use chrono::Utc;
use std::sync::atomic::Ordering;

#[test]
fn stale_refresh_result_cannot_publish_after_a_newer_snapshot_commit() {
    let snapshot = DashboardSnapshot::default();
    let current_result = RefreshResult {
        started: std::time::Instant::now(),
        snapshot: snapshot.clone(),
        was_successful: true,
        should_emit: true,
        history_effect: HistoryRefreshEffect::default(),
        reset_credit_observation: None,
    };
    assert!(refresh_result_is_current(&current_result, &snapshot));

    let mut newer_snapshot = snapshot.clone();
    newer_snapshot.status = DashboardStatus::Stale;
    assert!(!refresh_result_is_current(&current_result, &newer_snapshot));

    let reused_result = RefreshResult {
        should_emit: false,
        ..current_result
    };
    assert!(!refresh_result_is_current(&reused_result, &snapshot));
}

#[test]
fn canceled_schedule_revisions_and_deadlines_are_never_current() {
    let first = Some(Utc::now() + ChronoDuration::minutes(1));
    let replacement = Some(Utc::now() + ChronoDuration::minutes(5));
    assert!(scheduled_deadline_is_current(4, 4, first, first));
    assert!(!scheduled_deadline_is_current(4, 5, first, first));
    assert!(!scheduled_deadline_is_current(4, 4, first, replacement));

    assert!(!refresh_completed_since(9, 9, 1, 1));
    assert!(refresh_completed_since(9, 10, 1, 1));
    assert!(!refresh_completed_since(9, 10, 1, 2));
}

#[test]
fn retry_copy_uses_the_committed_deadline_and_omits_unavailable_times() {
    use super::connection_notification_body;
    use crate::domain::settings::Language::{En, ZhCn};
    let now = chrono::DateTime::from_timestamp(1_800_000_000, 0).unwrap();
    for (millis, zh, en) in [
        (1, "1 秒", "1 sec"),
        (29_900, "30 秒", "30 sec"),
        (59_999, "1 分钟", "1 min"),
        (90_000, "1 分 30 秒", "1 min 30 sec"),
        (180_000, "3 分钟", "3 min"),
        (300_000, "5 分钟", "5 min"),
        (600_000, "10 分钟", "10 min"),
        (1_800_000, "30 分钟", "30 min"),
    ] {
        let at = Some(now + ChronoDuration::milliseconds(millis));
        assert!(
            connection_notification_body(ZhCn, true, at, now).contains(&format!("{zh}后自动重试"))
        );
        assert!(connection_notification_body(En, true, at, now).ends_with(&format!("{en}.")));
    }
    for at in [None, Some(now), Some(now - ChronoDuration::seconds(1))] {
        assert!(!connection_notification_body(ZhCn, true, at, now).contains("重试"));
        assert!(!connection_notification_body(En, true, at, now).contains("Retry"));
    }
    assert!(connection_notification_body(ZhCn, false, Some(now), now).starts_with("连接已恢复"));
    assert!(connection_notification_body(En, false, None, now).starts_with("Connection restored"));
}

#[tokio::test]
async fn interval_changes_do_not_postpone_backoff_or_schedule_paused_accounts() {
    use crate::infra::accounts::{AccountStore, ImportSource, ManagedAccount};
    let dir = std::env::temp_dir().join(format!("codex-schedule-{}", rand::random::<u64>()));
    let store = AccountStore::open(dir.join("accounts")).unwrap();
    let id = store
        .import_document(
            &serde_json::json!({"tokens":{"account_id":"fixture","access_token":"fixture"}}),
            ImportSource::BrowserLogin,
        )
        .unwrap();
    let mut state = AppState::new(
        UsageClient::new().unwrap(),
        StoredSettings::default(),
        dir.join("settings.json"),
    );
    state.account = Some(ManagedAccount::new(id.clone(), store.clone()));
    state.stored_settings().preferences.refresh_interval_seconds = 1_800;
    let before = Utc::now();
    let fixed = state.update_refresh_schedule(false).await.unwrap();
    let after = Utc::now();
    let fixed_deadline = fixed.next_refresh_at.unwrap();
    assert!(fixed_deadline >= before + ChronoDuration::seconds(1_800));
    assert!(fixed_deadline <= after + ChronoDuration::seconds(1_800));

    state.consecutive_failures.store(2, Ordering::Relaxed);
    let retry_deadline = state.refresh_deadline(180);
    state.snapshot.lock().await.next_refresh_at = retry_deadline;
    assert!(state.update_refresh_schedule(false).await.is_none());
    assert_eq!(
        state.current_snapshot().await.next_refresh_at,
        retry_deadline
    );
    let mut config = store.config(&id).unwrap();
    config.enabled = false;
    store.update(config.clone()).unwrap();
    assert_eq!(
        state
            .update_refresh_schedule(true)
            .await
            .unwrap()
            .next_refresh_at,
        None
    );
    assert_eq!(state.refresh_deadline(60), None);
    config.enabled = true;
    store.update(config).unwrap();
    assert!(
        state
            .update_refresh_schedule(true)
            .await
            .unwrap()
            .next_refresh_at
            .unwrap()
            <= Utc::now()
    );
    std::fs::remove_dir_all(dir).unwrap();
}

#[tokio::test]
async fn concurrent_refresh_waits_for_the_single_flight_result_without_rebroadcasting_cache() {
    let dir = std::env::temp_dir().join(format!("codex-single-flight-{}", rand::random::<u64>()));
    let state = AppState::new(
        UsageClient::new().unwrap(),
        StoredSettings::default(),
        dir.join("settings.json"),
    );
    let expected = DashboardSnapshot {
        account_id: None,
        status: DashboardStatus::Ready,
        account_email_masked: Some("p***@example.com".to_owned()),
        extra_credits: None,
        plan_label: Some("Pro".to_owned()),
        refreshed_at: None,
        next_refresh_at: None,
        message: None,
        quota_windows: Vec::new(),
    };
    for status in [
        DashboardStatus::Ready,
        DashboardStatus::Stale,
        DashboardStatus::Error,
    ] {
        let expected = DashboardSnapshot {
            status,
            ..expected.clone()
        };
        let first_refresh = state.refresh_guard.lock().await;
        let mut contender = std::pin::pin!(state.refresh_dashboard());
        // Poll exactly once with the guard held so this test can never issue a real request.
        tokio::select! {
            biased;
            _ = &mut contender => panic!("refresh must wait for the guard"),
            _ = std::future::ready(()) => {}
        }
        *state.snapshot.lock().await = expected.clone();
        state.refresh_generation.fetch_add(1, Ordering::Release);
        drop(first_refresh);

        let result = contender.await;
        assert_eq!(result.snapshot, expected);
        assert!(!result.should_emit);
        assert_eq!(
            result.was_successful,
            expected.status == DashboardStatus::Ready
        );
    }
    if dir.exists() {
        std::fs::remove_dir_all(dir).unwrap();
    }
}

#[test]
fn paused_manual_reads_cannot_consume_global_connection_transitions() {
    use super::{network::Connectivity, observe_connectivity, DashboardErrorCode};
    use std::time::{Duration, Instant};

    let connectivity = Connectivity::default();
    let start = Instant::now();
    let mut result = RefreshResult {
        started: start + Duration::from_secs(1),
        snapshot: DashboardSnapshot {
            message: Some(DashboardErrorCode::Network),
            status: DashboardStatus::Error,
            ..Default::default()
        },
        was_successful: false,
        should_emit: true,
        history_effect: HistoryRefreshEffect::default(),
        reset_credit_observation: None,
    };
    assert_eq!(observe_connectivity(&connectivity, &result, false), None);
    // A paused manual read can finish before an older, monitored read. Its
    // start time must not supersede the scheduled account's pending failure.
    assert_eq!(observe_connectivity(&connectivity, &result, true), None);
    result.snapshot.next_refresh_at = Some(Utc::now() + ChronoDuration::minutes(1));
    assert_eq!(observe_connectivity(&connectivity, &result, false), None);
    result.started = start;
    assert_eq!(
        observe_connectivity(&connectivity, &result, true),
        Some(true)
    );
    result.started += Duration::from_secs(2);
    assert_eq!(observe_connectivity(&connectivity, &result, true), None);

    result.was_successful = true;
    result.snapshot.status = DashboardStatus::Ready;
    result.snapshot.message = None;
    result.started += Duration::from_secs(1);
    assert_eq!(observe_connectivity(&connectivity, &result, false), None);
    assert_eq!(
        observe_connectivity(&connectivity, &result, true),
        Some(false)
    );
}

#[tokio::test]
async fn weekly_recovery_uses_read_only_refresh_for_both_history_and_notifications() {
    use crate::domain::quota_reset::QuotaResetReason;
    use crate::infra::accounts::{AccountStore, ImportSource, ManagedAccount};
    use crate::infra::weekly_reset;
    use serde_json::{json, Value};
    use std::fs;

    let dir = std::env::temp_dir().join(format!("codex-weekly-{}", rand::random::<u64>()));
    let store = AccountStore::open(dir.join("accounts")).unwrap();
    let id = store
        .import_document(
            &json!({"tokens":{"account_id":"fixture","access_token":"fixture"}}),
            ImportSource::BrowserLogin,
        )
        .unwrap();
    let account_dir = store.account_directory(&id);
    // 旧截止时间保持不变，99% 恢复到 100% 就应切换到新周期。
    let reset_at = (Utc::now() + ChronoDuration::days(3)).timestamp();
    let (base, requests, server) = crate::test_support::http::mock_http_server(
        [1, 0, 0]
            .into_iter()
            .map(|used| {
                (
                    "200 OK",
                    json!({"rate_limit":{"secondary_window":{
                        "used_percent":used, "limit_window_seconds":604800, "reset_at":reset_at,
                        "reset_after_seconds":259200
                    }}})
                    .to_string(),
                )
            })
            .collect(),
    );
    let client = UsageClient::for_test_server(&base);
    let root = AppState::new(
        client.clone(),
        StoredSettings::default(),
        dir.join("settings.json"),
    );
    let state = AppState::for_account(
        client,
        root.shared,
        &account_dir,
        Some(ManagedAccount::new(id, store)),
    );
    for remaining in [99, 100, 100] {
        let result = state.refresh_dashboard().await;
        assert!(result.was_successful);
        assert_eq!(
            result.snapshot.quota_windows[0].remaining_percent,
            remaining
        );
        assert!(requests
            .recv()
            .unwrap()
            .starts_with("GET /backend-api/wham/usage "));
    }
    server.join().unwrap();
    let event = state.weekly_reset.pending_reset_event().unwrap();
    assert_eq!(event.reason, QuotaResetReason::QuotaRecovered);
    let history: Value =
        serde_json::from_slice(&fs::read(&state.shared.history_path).unwrap()).unwrap();
    let cycles = history["streams"][0]["cycles"].as_array().unwrap();
    assert_eq!(cycles.len(), 2);
    assert_eq!(cycles[1]["generationId"], event.generation_id);
    assert!(account_dir.join(weekly_reset::STATE_FILE_NAME).exists());
    assert!(!account_dir.join(weekly_reset::LEGACY_FILE_NAME).exists());
    fs::remove_dir_all(dir).unwrap();
}
