use crate::domain::history::{
    decode_history, recovered_history, HistoryPersistenceError, HistoryStorageStatus,
    LoadedUsageHistory, UsageHistory, USAGE_HISTORY_SCHEMA_VERSION,
};
use chrono::{DateTime, Utc};
use std::{
    fs,
    io::{self, Write},
    path::Path,
};
pub fn load_history(path: &Path) -> LoadedUsageHistory {
    load_history_at(path, Utc::now())
}

/// 所有文件错误都降级为空历史，不影响应用启动，也不把路径或底层错误带入返回值。
pub fn load_history_at(path: &Path, now: DateTime<Utc>) -> LoadedUsageHistory {
    let contents = match fs::read(path) {
        Ok(contents) => contents,
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            return recovered_history(HistoryStorageStatus::Missing)
        }
        Err(_) => return recovered_history(HistoryStorageStatus::Unavailable),
    };
    decode_history(&contents, now)
}

pub fn save_history(path: &Path, history: &UsageHistory) -> Result<(), HistoryPersistenceError> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|_| HistoryPersistenceError::Storage)?;
    }
    let content =
        serde_json::to_vec_pretty(history).map_err(|_| HistoryPersistenceError::Serialize)?;
    legacy_backup_for(path)?;
    replace_history(path, &content, |from, to| fs::rename(from, to))
}

fn replace_history(
    path: &Path,
    content: &[u8],
    replace: impl FnOnce(&Path, &Path) -> io::Result<()>,
) -> Result<(), HistoryPersistenceError> {
    let temporary_path = path.with_extension("json.tmp");
    let write = || -> io::Result<()> {
        let mut temporary = fs::File::create(&temporary_path)?;
        temporary.write_all(content)?;
        temporary.sync_all()?;
        drop(temporary);
        // 同目录原子替换。绝不先删除目标，失败时原有各账号分区仍可读取。
        replace(&temporary_path, path)
    };
    write().map_err(|_| {
        let _ = fs::remove_file(&temporary_path);
        HistoryPersistenceError::Storage
    })
}

pub(crate) fn quarantine_corrupt_history(path: &Path) -> io::Result<()> {
    let backup = path.with_extension(format!("corrupt-{:016x}.json", rand::random::<u64>()));
    fs::rename(path, backup)
}

/// 清除当前账号时同步移除同账号的 v1 迁移备份，避免“永久删除”后仍可恢复旧样本。
pub fn clear_legacy_backup_for_current_account(
    path: &Path,
    history: &UsageHistory,
) -> Result<(), HistoryPersistenceError> {
    if !history.has_selected_account() {
        return Ok(());
    }
    let backup = path.with_extension("v1.backup.json");
    let contents = match fs::read(&backup) {
        Ok(contents) => contents,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(_) => return Err(HistoryPersistenceError::Storage),
    };
    if history.owns_legacy_backup(&contents)? {
        fs::remove_file(backup).map_err(|_| HistoryPersistenceError::Storage)?;
    }
    Ok(())
}

/// schema v1 首次改写前保留一次原文件；无法读取旧目标时停止写入。
fn legacy_backup_for(path: &Path) -> Result<(), HistoryPersistenceError> {
    let contents = match fs::read(path) {
        Ok(contents) => contents,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(_) => return Err(HistoryPersistenceError::Storage),
    };
    let version = serde_json::from_slice::<serde_json::Value>(&contents)
        .ok()
        .and_then(|value| {
            value
                .get("schemaVersion")
                .and_then(serde_json::Value::as_u64)
        });
    if version == Some(u64::from(USAGE_HISTORY_SCHEMA_VERSION)) {
        return Ok(());
    }
    if version != Some(1) {
        return Err(HistoryPersistenceError::Storage);
    }
    let backup = path.with_extension("v1.backup.json");
    if !backup.exists() {
        fs::write(&backup, contents).map_err(|_| HistoryPersistenceError::Storage)?;
        log::info!("本地趋势历史迁移备份已创建：schema=1。");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn failed_replace_preserves_the_last_complete_file() {
        let path = std::env::temp_dir().join(format!(
            "codex-history-replace-{}.json",
            rand::random::<u64>()
        ));
        fs::write(&path, b"original history").unwrap();
        let failed = replace_history(&path, b"new history", |temp, original| {
            assert_eq!(fs::read(temp).unwrap(), b"new history");
            assert_eq!(fs::read(original).unwrap(), b"original history");
            Err(io::Error::other("simulated replace failure"))
        });
        assert!(failed.is_err());
        assert_eq!(fs::read(&path).unwrap(), b"original history");
        assert!(!path.with_extension("json.tmp").exists());
        fs::remove_file(path).unwrap();
    }
}
