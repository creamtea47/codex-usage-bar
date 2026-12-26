use super::*;
use crate::domain::quota_reset::QuotaResetReason;
use crate::domain::usage::{QuotaFallbackLabel, QuotaWindow};
use serde_json::{json, Value};

const WEEK: i64 = 7 * 86400;

fn at(seconds: i64) -> DateTime<Utc> {
    DateTime::from_timestamp(seconds, 0).unwrap()
}

fn temp_dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("weekly-reset-{name}-{}", rand::random::<u64>()));
    fs::create_dir_all(&dir).unwrap();
    dir
}

fn snapshot(reset_at: i64, remaining: u8) -> DashboardSnapshot {
    DashboardSnapshot {
        quota_windows: vec![QuotaWindow {
            id: "private-window".into(),
            fallback_label: QuotaFallbackLabel::Weekly,
            label: None,
            window_seconds: WEEK,
            reset_at: Some(at(reset_at)),
            remaining_percent: remaining,
            used_percent: 100 - remaining,
            reset_after_seconds: 0,
            start_at: None,
            show_pace_marker: true,
            forecast: None,
        }],
        ..DashboardSnapshot::default()
    }
}

fn observe(runtime: &WeeklyResetRuntime, now: i64, reset_at: i64, remaining: u8) -> String {
    runtime
        .observe_dashboard(
            &UsageAccountIdentity::AccountId("private-account".into()),
            &snapshot(reset_at, remaining),
            at(now),
        )
        .unwrap()
        .generation_id
}

fn recovered_reset(runtime: &WeeklyResetRuntime) -> QuotaResetEvent {
    let before = observe(runtime, 900, 1_000, 99);
    let after = observe(runtime, 1_000, 1_000 + WEEK, 100);
    let event = runtime.pending_reset_event().unwrap();
    assert_eq!(event.reason, QuotaResetReason::QuotaRecovered);
    assert_ne!(before, after);
    assert_eq!(after, event.generation_id);
    event
}

#[test]
fn early_deadline_advance_waits_for_old_deadline_across_restart() {
    let dir = temp_dir("deadline");
    let runtime = WeeklyResetRuntime::new(&dir);
    let initial = observe(&runtime, 900, 1_000, 80);
    assert_eq!(observe(&runtime, 950, 1_000 + WEEK, 80), initial);
    assert!(runtime.pending_reset_event().is_none());
    let runtime = WeeklyResetRuntime::new(&dir);
    let next = observe(&runtime, 1_000, 1_000 + WEEK, 77);
    assert_ne!(next, initial);
    let event = runtime.pending_reset_event().unwrap();
    assert_eq!(event.generation_id, next);
    assert_eq!(event.reason, QuotaResetReason::DeadlineReached);
    assert_eq!(event.expected_reset_at, at(1_000));
    assert_eq!(observe(&runtime, 1_001, 1_000 + WEEK, 75), next);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn first_refresh_after_a_week_offline_detects_the_next_deadline() {
    let dir = temp_dir("offline");
    let runtime = WeeklyResetRuntime::new(&dir);
    let first = recovered_reset(&runtime);
    assert!(runtime.mark_notification_suppressed(
        &first.event_id,
        NotificationDisposition::SuppressedQuiet,
        at(1_001),
    ));
    let runtime = WeeklyResetRuntime::new(&dir);
    let generation = observe(&runtime, 1_005 + WEEK, 1_000 + 2 * WEEK, 90);
    let event = runtime.pending_reset_event().unwrap();
    assert_eq!(event.expected_reset_at, at(1_000 + WEEK));
    assert_eq!(event.reason, QuotaResetReason::DeadlineReached);
    assert_eq!(event.generation_id, generation);
    assert_ne!(generation, first.generation_id);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn promotion_preserves_generation_and_lock_until_a_new_recovery() {
    let dir = temp_dir("jitter");
    let runtime = WeeklyResetRuntime::new(&dir);
    let first = recovered_reset(&runtime);
    assert!(runtime.mark_notification_claimed(&first.event_id, at(1_001)));
    assert!(runtime.mark_notification_queued(&first.event_id, at(1_002)));
    let next = 1_000 + WEEK;
    assert_eq!(observe(&runtime, 1_003, next, 99), first.generation_id);
    let runtime = WeeklyResetRuntime::new(&dir);
    assert_eq!(observe(&runtime, 2_800, next, 100), first.generation_id);
    assert!(runtime.pending_reset_event().is_none());
    observe(&runtime, 2_801, next, 98);
    let generation = observe(&runtime, 2_802, next, 100);
    let second = runtime.pending_reset_event().unwrap();
    assert_ne!(second.event_id, first.event_id);
    assert_eq!(second.generation_id, generation);
    assert_ne!(second.generation_id, first.generation_id);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn account_and_window_changes_establish_new_baselines() {
    let dir = temp_dir("scope");
    let runtime = WeeklyResetRuntime::new(&dir);
    let generation = observe(&runtime, 900, 1_000, 80);
    let other = UsageAccountIdentity::AccountId("different".into());
    let mut dashboard = snapshot(1_000, 100);
    let next = runtime
        .observe_dashboard(&other, &dashboard, at(950))
        .unwrap();
    assert_ne!(generation, next.generation_id);
    assert!(runtime.pending_reset_event().is_none());
    dashboard.quota_windows[0].remaining_percent = 90;
    runtime.observe_dashboard(&other, &dashboard, at(951));
    dashboard.quota_windows[0].id = "different-window".into();
    dashboard.quota_windows[0].remaining_percent = 100;
    let changed = runtime
        .observe_dashboard(&other, &dashboard, at(952))
        .unwrap();
    assert_ne!(next.generation_id, changed.generation_id);
    assert!(runtime.pending_reset_event().is_none());
    dashboard.quota_windows[0].window_seconds = 18_000;
    assert!(runtime
        .observe_dashboard(&other, &dashboard, at(953))
        .is_none());
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn legacy_v2_import_preserves_only_reset_state_and_never_replays_it() {
    let dir = temp_dir("migration");
    let path = dir.join(STATE_FILE_NAME);
    let runtime = WeeklyResetRuntime::new(&dir);
    let baseline = observe(&runtime, 900, 1_000, 80);
    assert!(!dir.join(LEGACY_FILE_NAME).exists());
    let mut legacy: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    legacy["activeCycle"]["phase"] = json!("waitingForRetry");
    legacy["activeCycle"]["consumedSlots"] = json!([true, false, false, false]);
    legacy["lastAutomaticResult"] = json!({"details":{"text":"private-reply"}});
    legacy["lastManualResult"] = json!({"model":"previous-model"});
    fs::write(dir.join(LEGACY_FILE_NAME), legacy.to_string()).unwrap();
    fs::remove_file(&path).unwrap();

    let runtime = WeeklyResetRuntime::new(&dir);
    assert_eq!(observe(&runtime, 901, 1_000, 80), baseline);
    assert!(runtime.pending_reset_event().is_none());
    let saved = fs::read_to_string(&path).unwrap();
    for key in [
        "phase",
        "consumedSlots",
        "lastAutomaticResult",
        "lastManualResult",
        "private-reply",
        "previous-model",
        "private-account",
        "private-window",
    ] {
        assert!(!saved.contains(key));
    }
    let next = observe(&runtime, 902, 1_000, 100);
    assert_ne!(next, baseline);
    let event = runtime.pending_reset_event().unwrap();
    assert!(runtime.mark_notification_suppressed(
        &event.event_id,
        NotificationDisposition::SuppressedDisabled,
        at(903)
    ));
    let reopened = WeeklyResetRuntime::new(&dir);
    assert!(reopened.pending_reset_event().is_none());
    assert_eq!(observe(&reopened, 904, 1_000, 100), next);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn pending_notification_survives_restart_and_claim_can_finish_failed() {
    let dir = temp_dir("notification-restart");
    let event_id = {
        let runtime = WeeklyResetRuntime::new(&dir);
        recovered_reset(&runtime).event_id
    };
    let runtime = WeeklyResetRuntime::new(&dir);
    // 即使重启跨过 30 分钟去重锁，未处置通知仍必须可领取。
    assert_eq!(runtime.pending_reset_event().unwrap().event_id, event_id);
    assert!(runtime.mark_notification_claimed(&event_id, at(3_002)));
    assert!(runtime.pending_reset_event().is_none());
    assert!(runtime.mark_notification_failed(&event_id, at(3_003)));
    assert!(!runtime.mark_notification_failed(&event_id, at(3_004)));
    let state = load_state(&dir.join(STATE_FILE_NAME)).unwrap();
    assert_eq!(
        state.event().unwrap().notification_disposition,
        NotificationDisposition::Failed
    );
    let audit = fs::read_to_string(runtime.audit.path_for(at(3_003))).unwrap();
    assert!(audit
        .lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .any(|record| record["action"] == "notificationClaimed"));
    assert!(!audit
        .lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .any(|record| record["action"] == "notificationQueued"));
    assert!(audit
        .lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .any(
            |record| record["action"] == "notificationFailed" && record["errorCode"] == "platform"
        ));
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn notification_success_audit_is_queued_only_after_claim() {
    let dir = temp_dir("notification-queued-after-claim");
    let runtime = WeeklyResetRuntime::new(&dir);
    let event = recovered_reset(&runtime);
    assert!(!runtime.mark_notification_queued(&event.event_id, at(1_001)));
    assert!(runtime.mark_notification_claimed(&event.event_id, at(1_002)));
    assert!(runtime.mark_notification_queued(&event.event_id, at(1_003)));
    let audit = fs::read_to_string(runtime.audit.path_for(at(1_003))).unwrap();
    let actions = audit
        .lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .filter_map(|record| record["action"].as_str().map(str::to_owned))
        .collect::<Vec<_>>();
    let claimed = actions
        .iter()
        .position(|action| action == "notificationClaimed")
        .unwrap();
    let queued = actions
        .iter()
        .position(|action| action == "notificationQueued")
        .unwrap();
    assert!(claimed < queued);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn interrupted_notification_claim_recovers_failed_without_redelivery() {
    let dir = temp_dir("notification-claim-interrupted");
    let event_id = {
        let runtime = WeeklyResetRuntime::new(&dir);
        let event = recovered_reset(&runtime);
        assert!(runtime.mark_notification_claimed(&event.event_id, at(1_001)));
        event.event_id
    };

    let runtime = WeeklyResetRuntime::new(&dir);
    assert!(runtime.pending_reset_event().is_none());
    let state = load_state(&dir.join(STATE_FILE_NAME)).unwrap();
    let event = state.event().unwrap();
    assert_eq!(event.event_id, event_id);
    assert_eq!(
        event.notification_disposition,
        NotificationDisposition::Failed
    );
    let audit = fs::read_to_string(runtime.audit.path_for(Utc::now())).unwrap();
    assert!(audit
        .lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .any(|record| record["action"] == "notificationFailed"
            && record["errorCode"] == "claimInterrupted"));
    assert!(!audit
        .lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .any(|record| record["action"] == "notificationQueued"));
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn notification_suppression_audit_distinguishes_disabled_and_quiet() {
    for (index, (disposition, expected_code)) in [
        (
            NotificationDisposition::SuppressedDisabled,
            "suppressedDisabled",
        ),
        (NotificationDisposition::SuppressedQuiet, "suppressedQuiet"),
    ]
    .into_iter()
    .enumerate()
    {
        let dir = temp_dir(&format!("notification-suppressed-{index}"));
        let runtime = WeeklyResetRuntime::new(&dir);
        let event = recovered_reset(&runtime);
        assert!(runtime.mark_notification_suppressed(&event.event_id, disposition, at(1_001),));
        let audit = fs::read_to_string(runtime.audit.path_for(at(1_001))).unwrap();
        assert!(audit
            .lines()
            .filter_map(|line| serde_json::from_str::<Value>(line).ok())
            .any(|record| record["action"] == "notificationSuppressed"
                && record["errorCode"] == expected_code));
        fs::remove_dir_all(dir).unwrap();
    }
}
