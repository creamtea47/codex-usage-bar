//! 重置卡只读明细和短期缓存；不保留卡 ID，也没有兑换路径。
use crate::domain::usage::DashboardErrorCode;
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

pub const CACHE_SECONDS: i64 = 300;

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ResetCreditItem {
    pub expires_at: Option<DateTime<Utc>>,
    pub status: &'static str,
    pub supported_by_plan: Option<bool>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResetCreditDetails {
    pub account_id: String,
    pub status: &'static str,
    pub fetched_at: Option<DateTime<Utc>>,
    pub checked_at: DateTime<Utc>,
    pub credits: Vec<ResetCreditItem>,
    pub error_code: Option<DashboardErrorCode>,
}

#[derive(Default)]
pub struct ResetCreditCache {
    count: Option<u64>,
    generation: u64,
    cached_generation: u64,
    value: Option<ResetCreditDetails>,
}

impl ResetCreditCache {
    /// 数量从 1→0→1 也必须换代，不能把新获得的卡与旧缓存混用。
    pub fn observe_count(&mut self, count: Option<u64>) {
        if self.count != count {
            self.count = count;
            self.generation = self.generation.wrapping_add(1);
            self.value = None;
        }
    }
    pub fn generation(&self) -> u64 {
        self.generation
    }
    pub fn get(&self, now: DateTime<Utc>) -> Option<ResetCreditDetails> {
        self.value
            .as_ref()
            .filter(|v| {
                self.cached_generation == self.generation
                    && (0..CACHE_SECONDS).contains(&(now - v.checked_at).num_seconds())
            })
            .cloned()
    }
    /// 失败保留上次明细；在途查询遇到摘要换代时只返回过期标记，不覆盖新一代缓存。
    pub fn finish(
        &mut self,
        generation: u64,
        account_id: &str,
        result: Result<Vec<ResetCreditItem>, DashboardErrorCode>,
        now: DateTime<Utc>,
    ) -> ResetCreditDetails {
        let mut value = match result {
            Ok(credits) => ResetCreditDetails {
                account_id: account_id.into(),
                status: "ready",
                fetched_at: Some(now),
                checked_at: now,
                credits,
                error_code: None,
            },
            Err(code) => ResetCreditDetails {
                account_id: account_id.into(),
                status: if self.value.as_ref().is_some_and(|v| v.fetched_at.is_some()) {
                    "stale"
                } else {
                    "unavailable"
                },
                fetched_at: self.value.as_ref().and_then(|v| v.fetched_at),
                checked_at: now,
                credits: self
                    .value
                    .as_ref()
                    .map(|v| v.credits.clone())
                    .unwrap_or_default(),
                error_code: Some(code),
            },
        };
        if generation == self.generation {
            self.cached_generation = generation;
            self.value = Some(value.clone());
        } else {
            value.status = "stale";
        }
        value
    }
}

/// 以同一到期时刻的持有量为单位去重，不保存卡号、凭据或上游响应。
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(transparent)]
pub struct ExpiryHistory(BTreeMap<DateTime<Utc>, SentReminder>);

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct SentReminder {
    count: usize,
    last_sent_at: DateTime<Utc>,
}

#[derive(Debug, PartialEq, Eq)]
pub struct ExpiryNotice {
    pub count: usize,
    pub earliest: DateTime<Utc>,
}

impl ExpiryHistory {
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    /// 调用方只在系统通知提交成功后保存这份候选记录。休眠或静默结束后只提醒当前仍有效的卡。
    pub fn evaluate(
        &mut self,
        credits: &[ResetCreditItem],
        now: DateTime<Utc>,
        lead_days: u8,
        repeat_hours: u16,
    ) -> Option<ExpiryNotice> {
        let mut groups = BTreeMap::<_, usize>::new();
        for expiry in credits
            .iter()
            .filter(|credit| credit.status == "available")
            .filter_map(|credit| credit.expires_at)
            .filter(|expiry| *expiry > now)
        {
            *groups.entry(expiry).or_default() += 1;
        }
        // 有效期暂时缺失时，无法断定某张卡已消失。保留仍有效的去重记录，避免补全日期后再提醒。
        let incomplete = credits.iter().any(|credit| credit.expires_at.is_none());
        self.0.retain(|expiry, sent| {
            if incomplete {
                return *expiry > now;
            }
            if let Some(count) = groups.get(expiry) {
                sent.count = sent.count.min(*count);
                true
            } else {
                false
            }
        });
        let mut notice: Option<ExpiryNotice> = None;
        for (expiry, count) in groups {
            if expiry - now > Duration::days(lead_days.into()) {
                break;
            }
            let due = match self.0.get(&expiry) {
                Some(sent)
                    if repeat_hours == 0
                        || now - sent.last_sent_at < Duration::hours(repeat_hours.into()) =>
                {
                    count.saturating_sub(sent.count)
                }
                _ => count,
            };
            if due == 0 {
                continue;
            }
            notice
                .get_or_insert(ExpiryNotice {
                    count: 0,
                    earliest: expiry,
                })
                .count += due;
            self.0.insert(
                expiry,
                SentReminder {
                    count,
                    last_sent_at: now,
                },
            );
        }
        notice
    }
}

/// 保留缺少日期的 available 卡，明确区分“未返回有效期”与“永久有效”。
pub fn parse_credit_details(payload: &Value) -> Result<Vec<ResetCreditItem>, DashboardErrorCode> {
    let rows = payload
        .get("credits")
        .and_then(Value::as_array)
        .ok_or(DashboardErrorCode::InvalidResponse)?;
    if rows.len() > 1000 {
        return Err(DashboardErrorCode::InvalidResponse);
    }
    let mut credits = rows
        .iter()
        .filter(|v| {
            v.get("reset_type").and_then(Value::as_str) == Some("codex_rate_limits")
                && v.get("status").and_then(Value::as_str) == Some("available")
        })
        .map(|v| ResetCreditItem {
            expires_at: v
                .get("expires_at")
                .and_then(Value::as_str)
                .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
                .map(|v| v.with_timezone(&Utc)),
            status: "available",
            supported_by_plan: v.get("is_supported_by_plan").and_then(Value::as_bool),
        })
        .collect::<Vec<_>>();
    credits.sort_by_key(|v| (v.expires_at.is_none(), v.expires_at));
    Ok(credits)
}

#[cfg(test)]
mod tests;
