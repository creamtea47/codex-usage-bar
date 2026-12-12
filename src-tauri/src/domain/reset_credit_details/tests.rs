use super::*;
use chrono::Duration;
#[test]
fn parses_dates_without_ids_and_keeps_unknown_expirations() {
    let value = serde_json::json!({"credits":[
        {"id":"private-card","reset_type":"codex_rate_limits","status":"available","expires_at":"2026-10-22T20:30:58.60046Z","is_supported_by_plan":true},
        {"reset_type":"codex_rate_limits","status":"redeemed","expires_at":"2026-09-01T00:00:00Z"},
        {"reset_type":"other","status":"available"},
        {"reset_type":"codex_rate_limits","status":"available","expires_at":"invalid"},
        {"reset_type":"codex_rate_limits","status":"available","expires_at":"2026-10-01T00:00:00Z","is_supported_by_plan":false}
    ]});
    let rows = parse_credit_details(&value).unwrap();
    assert_eq!(rows.len(), 3);
    assert_eq!(rows[0].supported_by_plan, Some(false));
    assert!(rows[2].expires_at.is_none());
    assert_eq!(
        rows[1]
            .expires_at
            .unwrap()
            .with_timezone(&chrono::FixedOffset::east_opt(8 * 3600).unwrap())
            .format("%Y-%m-%d %H:%M:%S")
            .to_string(),
        "2026-10-23 04:30:58"
    );
    assert!(!serde_json::to_string(&rows)
        .unwrap()
        .contains("private-card"));
    assert!(parse_credit_details(&serde_json::json!({})).is_err());
}
#[test]
fn cache_expires_retains_failures_and_rejects_an_old_generation() {
    let now = Utc::now();
    let mut cache = ResetCreditCache::default();
    cache.observe_count(Some(1));
    let old = cache.generation();
    cache.finish(
        old,
        "one",
        Ok(vec![ResetCreditItem {
            expires_at: Some(now + Duration::days(2)),
            status: "available",
            supported_by_plan: Some(true),
        }]),
        now,
    );
    assert!(cache.get(now + Duration::seconds(299)).is_some());
    assert!(cache.get(now + Duration::seconds(300)).is_none());
    let failed = cache.finish(
        old,
        "one",
        Err(DashboardErrorCode::Network),
        now + Duration::seconds(301),
    );
    assert_eq!(failed.status, "stale");
    assert_eq!(failed.credits.len(), 1);
    assert_eq!(failed.fetched_at, Some(now));
    cache.observe_count(Some(0));
    cache.observe_count(Some(1));
    assert!(cache.get(now + Duration::seconds(302)).is_none());
    let stale = cache.finish(old, "one", Ok(vec![]), now + Duration::seconds(303));
    assert_eq!(stale.status, "stale");
    assert!(cache.get(now + Duration::seconds(304)).is_none());
    assert!(ResetCreditCache::default().get(now).is_none());
}

#[test]
fn expiry_groups_only_held_future_credits_within_the_exact_lead_time() {
    let now = "2030-04-01T00:00:00Z".parse::<DateTime<Utc>>().unwrap();
    let credits = parse_credit_details(&serde_json::json!({"credits":[
        {"reset_type":"codex_rate_limits","status":"redeemed","expires_at":"2030-04-01T10:00:00Z"},
        {"reset_type":"codex_rate_limits","status":"available","expires_at":null},
        {"reset_type":"codex_rate_limits","status":"available","expires_at":"2030-03-30T10:00:00Z"},
        {"reset_type":"codex_rate_limits","status":"available","expires_at":"2030-04-01T00:00:00Z"},
        {"reset_type":"codex_rate_limits","status":"available","expires_at":"2030-04-01T16:00:00Z"},
        {"reset_type":"codex_rate_limits","status":"available","expires_at":"2030-04-02T00:00:00+08:00"},
        {"reset_type":"codex_rate_limits","status":"available","expires_at":"2030-04-04T00:00:00Z"},
        {"reset_type":"codex_rate_limits","status":"available","expires_at":"2030-04-04T00:00:00.001Z"}
    ]})).unwrap();
    let mut history = ExpiryHistory::default();
    assert_eq!(
        history.evaluate(&credits, now, 3, 0),
        Some(ExpiryNotice {
            count: 3,
            earliest: now + Duration::hours(16),
        })
    );
    assert_eq!(history.evaluate(&credits, now, 3, 0), None);
    assert_eq!(
        history.evaluate(&credits, now + Duration::hours(17), 3, 0),
        Some(ExpiryNotice {
            count: 1,
            earliest: now + Duration::days(3) + Duration::milliseconds(1),
        })
    );
    assert_eq!(
        history.evaluate(&credits, now + Duration::days(4), 3, 1),
        None
    );
    assert!(history.is_empty());
}

#[test]
fn expiry_repeats_from_actual_delivery_with_no_backlog_and_tracks_new_cards() {
    let now = "2030-04-01T00:00:00Z".parse::<DateTime<Utc>>().unwrap();
    let expiry = now + Duration::days(3);
    let credits = vec![
        ResetCreditItem {
            expires_at: Some(expiry),
            status: "available",
            supported_by_plan: None,
        };
        2
    ];
    let mut history = ExpiryHistory::default();
    let one = || {
        Some(ExpiryNotice {
            count: 1,
            earliest: expiry,
        })
    };
    assert_eq!(history.evaluate(&credits[..1], now, 3, 24), one());
    let unknown = [ResetCreditItem {
        expires_at: None,
        ..credits[0].clone()
    }];
    assert_eq!(history.evaluate(&unknown, now, 3, 0), None);
    assert_eq!(history.evaluate(&credits[..1], now, 3, 0), None);
    assert_eq!(history.evaluate(&credits, now, 3, 24), one());
    assert_eq!(
        history.evaluate(&credits, now + Duration::hours(23), 3, 24),
        None
    );
    assert_eq!(
        history.evaluate(&credits[..1], now + Duration::hours(24), 3, 24),
        one()
    );
    assert_eq!(
        history.evaluate(&credits[..1], now + Duration::hours(55), 3, 2),
        one()
    );
    assert_eq!(
        history.evaluate(&credits[..1], now + Duration::hours(56), 3, 2),
        None
    );
    assert_eq!(
        history.evaluate(&credits[..1], now + Duration::hours(60), 3, 0),
        None
    );
    assert_eq!(history.evaluate(&[], now + Duration::hours(61), 3, 0), None);
    assert!(history.is_empty());
}
