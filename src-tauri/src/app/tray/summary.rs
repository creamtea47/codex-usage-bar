use crate::domain::settings::Language;
use crate::domain::usage::{
    DashboardErrorCode, DashboardSnapshot, DashboardStatus, QuotaFallbackLabel, QuotaWindow,
};
use chrono::{DateTime, Local, Utc};

/// The same linear time budget as the widget. The second value is the first
/// instant at which rounding to the nearest percent changes the menu text.
fn pace(window: &QuotaWindow, now: DateTime<Utc>) -> Option<(u8, DateTime<Utc>)> {
    if !window.show_pace_marker
        || !(window.window_seconds == 18_000 || window.fallback_label == QuotaFallbackLabel::Weekly)
    {
        return None;
    }
    let (start, reset) = (window.start_at?, window.reset_at?);
    if !(start..reset).contains(&now) {
        return None;
    }
    let span = (reset - start).num_milliseconds();
    if span == 0 {
        return None;
    }
    let remaining = (reset - now).num_milliseconds();
    let percent = (100.0 * remaining as f64 / span as f64).round() as u8;
    let next = if percent == 0 {
        reset
    } else {
        // At exactly n - 0.5 the displayed value is still n.
        reset - chrono::Duration::milliseconds(span * (2 * i64::from(percent) - 1) / 200)
            + chrono::Duration::milliseconds(1)
    };
    Some((percent, next))
}

pub(super) fn next_change(
    snapshot: &DashboardSnapshot,
    now: DateTime<Local>,
) -> Option<DateTime<Utc>> {
    let mut next = None;
    for window in &snapshot.quota_windows {
        let Some(reset) = window.reset_at.filter(|reset| *reset > now) else {
            continue;
        };
        let mut candidate = pace(window, now.to_utc()).map_or(reset, |(_, next)| next);
        if let Some(start) = window.start_at.filter(|start| *start > now) {
            candidate = candidate.min(start);
        }
        if window.fallback_label != QuotaFallbackLabel::Weekly {
            let date = reset.with_timezone(&Local).date_naive();
            if let Some(midnight) = date
                .and_hms_opt(0, 0, 0)
                .and_then(|t| t.and_local_timezone(Local).earliest())
            {
                if midnight > now {
                    candidate = candidate.min(midnight.to_utc());
                }
            }
        }
        next = Some(candidate.min(next.unwrap_or(candidate)));
    }
    next
}

/// Shared by the native macOS view and accessible text-only menus.
#[derive(Default)]
pub(super) struct Summary {
    pub email: Option<String>,
    pub plan: Option<String>,
    pub notices: Vec<String>,
    pub quotas: Vec<Quota>,
}

pub(super) struct Quota {
    pub label: String,
    #[cfg(target_os = "macos")]
    pub title: String,
    pub remaining: u8,
    pub target: Option<u8>,
    pub reset: Option<String>,
}

impl Summary {
    pub fn rows(&self, language: Language) -> Vec<String> {
        let zh = language == Language::ZhCn;
        let mut rows = Vec::new();
        let heading = [self.email.as_deref(), self.plan.as_deref()]
            .into_iter()
            .flatten()
            .collect::<Vec<_>>()
            .join(" · ");
        if !heading.is_empty() {
            rows.push(heading);
        }
        rows.extend(self.notices.iter().cloned());
        for q in &self.quotas {
            let mut row = if zh {
                format!("{} · 剩余 {}%", q.label, q.remaining)
            } else {
                format!("{} · {}% remaining", q.label, q.remaining)
            };
            if let Some(percent) = q.target {
                let hint = if zh { "建议" } else { "Target" };
                row.push_str(&format!(" · {hint} ≥ {percent}%"));
            }
            if let Some(reset) = &q.reset {
                row.push_str(" · ");
                row.push_str(reset);
            }
            rows.push(row);
        }
        rows
    }
}

pub(super) fn describe(
    snapshot: Option<&DashboardSnapshot>,
    selected_id: Option<&str>,
    paused: bool,
    language: Language,
    now: DateTime<Local>,
) -> Summary {
    let zh = language == Language::ZhCn;
    let copy = |chinese, english| if zh { chinese } else { english };
    let loading = copy("正在加载额度…", "Loading quota…");
    let signed_out = copy("未登录", "Not signed in");
    let paused_label = copy("后台监测已暂停", "Monitoring paused");
    let Some(data) = snapshot.filter(|s| s.account_id.as_deref() == selected_id) else {
        return Summary {
            notices: vec![if selected_id.is_none() {
                signed_out
            } else if paused {
                paused_label
            } else {
                loading
            }
            .into()],
            ..Default::default()
        };
    };
    let plan = data.plan_label.as_deref().map(|label| match label {
        "prolite" => "Pro Lite".into(),
        "free" | "plus" | "pro" | "team" | "business" | "enterprise" | "edu" => {
            let mut title = label.to_owned();
            title[..1].make_ascii_uppercase();
            title
        }
        other => other.to_owned(),
    });
    let mut result = Summary {
        email: data.account_email_masked.clone(),
        plan,
        ..Default::default()
    };
    if paused {
        result.notices.push(if data.quota_windows.is_empty() {
            paused_label.into()
        } else {
            format!("{paused_label} · {}", copy("上次额度", "last known quota"))
        });
    }
    let status = match data.status {
        DashboardStatus::Loading | DashboardStatus::Ready | DashboardStatus::Stale if paused => {
            None
        }
        DashboardStatus::Loading if selected_id.is_none() => Some(signed_out),
        DashboardStatus::Loading => Some(loading),
        DashboardStatus::Error if data.message == Some(DashboardErrorCode::AuthMissing) => {
            Some(signed_out)
        }
        DashboardStatus::Error => Some(copy("额度刷新失败", "Quota refresh failed")),
        DashboardStatus::Stale => Some(copy(
            "刷新失败，显示上次额度",
            "Refresh failed · last known quota",
        )),
        DashboardStatus::Ready if data.quota_windows.is_empty() => {
            Some(copy("暂无额度窗口", "No quota windows"))
        }
        DashboardStatus::Ready => None,
    };
    if let Some(status) = status {
        result.notices.push(status.into());
    }
    for window in &data.quota_windows {
        let label = window
            .label
            .clone()
            .unwrap_or_else(|| match window.fallback_label {
                QuotaFallbackLabel::FiveHour => copy("5 小时限额", "5-hour limit").into(),
                QuotaFallbackLabel::Weekly => copy("周限额", "Weekly limit").into(),
                QuotaFallbackLabel::Window => {
                    let days = window.window_seconds / 86400;
                    let hours = window.window_seconds % 86400 / 3600;
                    let minutes = window.window_seconds % 3600 / 60;
                    match (zh, days > 0) {
                        (true, true) => format!("{days}天 {hours}小时限额"),
                        (true, false) => format!("{hours}小时 {minutes}分限额"),
                        (false, true) => format!("{days}d {hours}h limit"),
                        (false, false) => format!("{hours}h {minutes}m limit"),
                    }
                }
            });
        let reset = window.reset_at.map(|reset| {
            let reset = reset.with_timezone(&Local);
            let pattern = if window.fallback_label == QuotaFallbackLabel::Weekly {
                "%Y/%m/%d"
            } else if reset.date_naive() == now.date_naive() {
                "%H:%M"
            } else {
                "%Y/%m/%d %H:%M"
            };
            let time = reset.format(pattern);
            if zh {
                format!("{time} 重置")
            } else {
                format!("resets {time}")
            }
        });
        result.quotas.push(Quota {
            #[cfg(target_os = "macos")]
            title: match (window.label.is_none(), window.fallback_label) {
                (true, QuotaFallbackLabel::Weekly) => {
                    copy("周额度剩余", "Weekly quota left").into()
                }
                (true, QuotaFallbackLabel::FiveHour) => {
                    copy("5 小时额度剩余", "5-hour quota left").into()
                }
                _ if zh => format!("{label}剩余"),
                _ => format!("{label} remaining"),
            },
            label,
            remaining: window.remaining_percent,
            target: pace(window, now.to_utc()).map(|(percent, _)| percent),
            reset,
        });
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::usage::parse_usage_payload;
    use chrono::{Duration, TimeZone};
    use serde_json::json;

    fn rows(
        snapshot: Option<&DashboardSnapshot>,
        selected: Option<&str>,
        paused: bool,
        language: Language,
        now: DateTime<Local>,
    ) -> Vec<String> {
        describe(snapshot, selected, paused, language, now).rows(language)
    }

    #[test]
    fn view_separates_plan_pace_and_reset_and_clears_them_on_account_switch() {
        let now = Local.with_ymd_and_hms(2026, 12, 30, 10, 0, 0).unwrap();
        let mut data = parse_usage_payload(&json!({
            "plan_type":"prolite", "email":"test@example.com",
            "rate_limit":{"secondary_window":{"used_percent":89,"limit_window_seconds":604800,
                "reset_at":now.timestamp() + 544320,"reset_after_seconds":544320}}
        }))
        .unwrap();
        data.account_id = Some("a".into());
        let summary = describe(Some(&data), Some("a"), false, Language::ZhCn, now);
        assert_eq!(summary.plan.as_deref(), Some("Pro Lite"));
        assert_eq!(summary.email, data.account_email_masked);
        let q = &summary.quotas[0];
        #[cfg(target_os = "macos")]
        assert_eq!(q.title, "周额度剩余");
        assert_eq!((q.remaining, q.target), (11, Some(90)));
        assert_eq!(q.reset.as_deref(), Some("2027/01/05 重置"));
        let other = describe(Some(&data), Some("b"), false, Language::ZhCn, now);
        assert!(other.quotas.is_empty() && other.plan.is_none() && other.email.is_none());
    }

    #[test]
    fn selection_language_and_reset_date_follow_the_dashboard() {
        let now = Local.with_ymd_and_hms(2026, 11, 29, 14, 30, 0).unwrap();
        let mut data = parse_usage_payload(&json!({
            "plan_type":"plus", "email":"test@example.com",
            "rate_limit":{"primary_window":{"used_percent":28,"limit_window_seconds":18000,
                "reset_at":now.timestamp(),"reset_after_seconds":0},
                "secondary_window":{"used_percent":10,"limit_window_seconds":604800,
                "reset_at":(now+Duration::days(1)).timestamp(),"reset_after_seconds":86400}}
        }))
        .unwrap();
        data.account_id = Some("a".into());
        let summary = rows(Some(&data), Some("a"), false, Language::ZhCn, now);
        assert!(summary[0].ends_with(" · Plus") && !summary[0].contains("test@"));
        assert_eq!(summary[1], "5 小时限额 · 剩余 72% · 14:30 重置");
        assert_eq!(
            summary[2],
            "周限额 · 剩余 90% · 建议 ≥ 14% · 2026/11/30 重置"
        );
        assert_eq!(
            rows(Some(&data), Some("b"), false, Language::En, now),
            ["Loading quota…"]
        );
        assert_eq!(
            rows(Some(&data), None, false, Language::En, now),
            ["Not signed in"]
        );
        data.status = DashboardStatus::Stale;
        let summary = rows(Some(&data), Some("a"), false, Language::En, now);
        assert!(summary[1].contains("last known"));
        assert!(summary[2].contains("72% remaining"));
    }

    #[test]
    fn paused_accounts_never_look_like_a_pending_refresh_or_leak_another_accounts_quota() {
        let now = Local.with_ymd_and_hms(2026, 12, 13, 14, 0, 0).unwrap();
        assert_eq!(
            rows(None, Some("a"), true, Language::ZhCn, now),
            ["后台监测已暂停"]
        );
        let loading = DashboardSnapshot {
            account_id: Some("a".into()),
            ..DashboardSnapshot::default()
        };
        assert_eq!(
            rows(Some(&loading), Some("a"), true, Language::En, now),
            ["Monitoring paused"]
        );
        let mut data = parse_usage_payload(&json!({
            "rate_limit":{"secondary_window":{"used_percent":7,"limit_window_seconds":604800,
                "reset_at":(now+Duration::days(5)).timestamp(),"reset_after_seconds":432000}}
        }))
        .unwrap();
        data.account_id = Some("a".into());
        assert_eq!(
            rows(Some(&data), Some("b"), true, Language::En, now),
            ["Monitoring paused"]
        );
        assert_eq!(
            rows(Some(&data), Some("a"), true, Language::ZhCn, now),
            [
                "后台监测已暂停 · 上次额度",
                "周限额 · 剩余 93% · 建议 ≥ 71% · 2026/12/18 重置"
            ]
        );
        assert_eq!(
            rows(Some(&data), Some("a"), false, Language::ZhCn, now).len(),
            1
        );
        data.status = DashboardStatus::Stale;
        let cached = rows(Some(&data), Some("a"), true, Language::En, now);
        assert_eq!(cached.len(), 2);
        assert_eq!(cached[0], "Monitoring paused · last known quota");
        assert!(cached[1].contains("93% remaining"));
    }

    #[test]
    fn both_budgets_update_between_refreshes_and_switch_dates_at_midnight() {
        let now = Local.with_ymd_and_hms(2026, 12, 13, 22, 0, 0).unwrap();
        let mut data = parse_usage_payload(&json!({
            "rate_limit": {
                "primary_window":{"used_percent":32,"limit_window_seconds":18000,
                    "reset_at":(now+Duration::hours(3)).timestamp(),"reset_after_seconds":10800},
                "secondary_window":{"used_percent":7,"limit_window_seconds":604800,
                    "reset_at":(now+Duration::days(5)).timestamp(),"reset_after_seconds":432000}
            }
        }))
        .unwrap();
        data.account_id = Some("a".into());
        let render = |time| rows(Some(&data), Some("a"), false, Language::ZhCn, time);
        assert_eq!(
            render(now),
            [
                "5 小时限额 · 剩余 68% · 建议 ≥ 60% · 2026/12/14 01:00 重置",
                "周限额 · 剩余 93% · 建议 ≥ 71% · 2026/12/18 重置",
            ]
        );
        let next = next_change(&data, now).unwrap();
        assert_eq!(next, now + Duration::milliseconds(90_001));
        assert_eq!(render(now + Duration::seconds(90)), render(now));
        assert!(render(next.with_timezone(&Local))[0].contains("建议 ≥ 59%"));
        let midnight = now + Duration::hours(2);
        assert_eq!(
            next_change(&data, midnight - Duration::seconds(1)).unwrap(),
            midnight
        );
        assert_eq!(
            render(midnight)[0],
            "5 小时限额 · 剩余 68% · 建议 ≥ 20% · 01:00 重置"
        );
        assert_eq!(
            rows(Some(&data), Some("a"), false, Language::En, now)[1],
            "Weekly limit · 93% remaining · Target ≥ 71% · resets 2026/12/18"
        );
        assert!(!render(now + Duration::hours(3))[0].contains("建议"));
        assert!(next_change(&data, now + Duration::days(5)).is_none());
    }

    #[test]
    fn no_suggestion_for_missing_invalid_or_other_windows() {
        let now = Local.with_ymd_and_hms(2026, 12, 13, 12, 0, 0).unwrap();
        let mut data = parse_usage_payload(&json!({"rate_limit":{"windows":[
            {"used_percent":1,"limit_window_seconds":18000,"reset_after_seconds":10},
            {"used_percent":1,"limit_window_seconds":86400,"reset_at":now.timestamp()+10,"reset_after_seconds":10},
            {"used_percent":1,"limit_window_seconds":604800,"reset_at":now.timestamp()+605000,"reset_after_seconds":605000}
        ]}})).unwrap();
        data.account_id = Some("a".into());
        assert!(rows(Some(&data), Some("a"), false, Language::ZhCn, now)
            .iter()
            .all(|row| !row.contains("建议")));
        assert_eq!(
            next_change(&data, now).unwrap(),
            now + Duration::seconds(10)
        );
    }
}
