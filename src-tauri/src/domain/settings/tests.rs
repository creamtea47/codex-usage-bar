use crate::domain::settings::NotificationSettings;
use crate::domain::settings::Settings;
use crate::domain::settings::Theme;

#[test]
fn only_supported_refresh_intervals_are_accepted() {
    let result = Settings {
        always_on_top: true,
        lock_position: false,
        refresh_interval_seconds: 99,
        theme: Theme::Dark,
        auto_check_updates: false,
        ..Settings::default()
    }
    .normalized();
    assert_eq!(result.refresh_interval_seconds, 60);
    assert!(result.always_on_top);
    assert!(!result.auto_check_updates);
}

#[test]
fn expiry_settings_upgrade_independently_and_only_allow_whole_days_or_hours() {
    let mut legacy = serde_json::to_value(NotificationSettings::default()).unwrap();
    let object = legacy.as_object_mut().unwrap();
    object.remove("resetCreditExpiryEnabled");
    object.remove("resetCreditExpiryDays");
    object.remove("resetCreditExpiryRepeatHours");
    object.insert("resetCreditEnabled".into(), false.into());
    let restored: NotificationSettings = serde_json::from_value(legacy).unwrap();
    assert!(!restored.enabled && !restored.reset_credit_enabled);
    assert!(restored.reset_credit_expiry_enabled);
    assert_eq!(restored.reset_credit_expiry_days, 3);
    assert_eq!(restored.reset_credit_expiry_repeat_hours, 24);
    for (hours, expected) in [
        (0, 0),
        (1, 1),
        (23, 23),
        (24, 24),
        (25, 24),
        (48, 48),
        (720, 720),
        (744, 24),
    ] {
        let value = NotificationSettings {
            reset_credit_expiry_enabled: false,
            reset_credit_expiry_days: if hours == 0 { 0 } else { 31 },
            reset_credit_expiry_repeat_hours: hours,
            ..restored.clone()
        }
        .normalized();
        assert!(!value.reset_credit_expiry_enabled);
        assert_eq!(
            value.reset_credit_expiry_days,
            if hours == 0 { 1 } else { 30 }
        );
        assert_eq!(value.reset_credit_expiry_repeat_hours, expected);
        let persisted = serde_json::to_value(&value).unwrap();
        assert_eq!(persisted["resetCreditExpiryRepeatHours"], expected);
        assert_eq!(
            serde_json::from_value::<NotificationSettings>(persisted).unwrap(),
            value
        );
    }
}
