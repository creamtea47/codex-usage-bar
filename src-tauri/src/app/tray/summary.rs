use crate::domain::settings::Language;
use crate::domain::usage::{
    DashboardErrorCode, DashboardSnapshot, DashboardStatus, QuotaFallbackLabel,
};
use chrono::{DateTime, Local};

pub(super) fn rows(
    snapshot: Option<&DashboardSnapshot>,
    selected_id: Option<&str>,
    language: Language,
    now: DateTime<Local>,
) -> Vec<String> {
    let zh = language == Language::ZhCn;
    let copy = |chinese, english| if zh { chinese } else { english };
    let loading = copy("正在加载额度…", "Loading quota…");
    let signed_out = copy("未登录", "Not signed in");
    let Some(data) = snapshot.filter(|s| s.account_id.as_deref() == selected_id) else {
        return vec![if selected_id.is_some() {
            loading
        } else {
            signed_out
        }
        .into()];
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
    let mut rows = Vec::new();
    let heading = [data.account_email_masked.as_deref(), plan.as_deref()]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>()
        .join(" · ");
    if !heading.is_empty() {
        rows.push(heading);
    }
    let status = match data.status {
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
        rows.push(status.into());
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
        let remaining = window.remaining_percent;
        let mut row = if zh {
            format!("{label} · 剩余 {remaining}%")
        } else {
            format!("{label} · {remaining}% remaining")
        };
        if let Some(reset) = window.reset_at {
            let reset = reset.with_timezone(&Local);
            let pattern = if reset.date_naive() == now.date_naive() {
                "%H:%M"
            } else {
                "%Y-%m-%d %H:%M"
            };
            let time = reset.format(pattern);
            row.push_str(&if zh {
                format!(" · {time} 重置")
            } else {
                format!(" · resets {time}")
            });
        }
        rows.push(row);
    }
    rows
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::usage::parse_usage_payload;
    use chrono::{Duration, TimeZone};
    use serde_json::json;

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
        let summary = rows(Some(&data), Some("a"), Language::ZhCn, now);
        assert!(summary[0].ends_with(" · Plus") && !summary[0].contains("test@"));
        assert_eq!(summary[1], "5 小时限额 · 剩余 72% · 14:30 重置");
        assert!(summary[2].contains("2026-11-30"));
        assert_eq!(
            rows(Some(&data), Some("b"), Language::En, now),
            ["Loading quota…"]
        );
        assert_eq!(
            rows(Some(&data), None, Language::En, now),
            ["Not signed in"]
        );
        data.status = DashboardStatus::Stale;
        let summary = rows(Some(&data), Some("a"), Language::En, now);
        assert!(summary[1].contains("last known"));
        assert!(summary[2].contains("72% remaining"));
    }
}
