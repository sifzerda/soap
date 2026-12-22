use super::*;

#[test]
fn reject_invalid_windows_triggers() {
    let slot = |day, date, hour, minute| Slot { day, date, hour, minute };
    assert!(valid(&[slot(-2, 0, 23, 59), slot(-2, 31, 0, 0), slot(6, 0, 1, 1)]));
    assert!(!valid(&[]));
    for row in [slot(-2, 32, 0, 0), slot(7, 0, 0, 0), slot(-1, 1, 0, 0),
                slot(0, 0, 24, 0), slot(1, 0, 0, 60)] {
        assert!(!valid(&[row]));
    }
    assert!(!valid(&(0..49).map(|_| slot(-1, 0, 0, 0)).collect::<Vec<_>>()));
}

#[test]
fn schedule_ipc_rejects_extra_fields_and_unknown_actions() {
    assert!(serde_json::from_str::<Operation>(r#""other""#).is_err());
    assert!(serde_json::from_str::<Slot>(
        r#"{"day":1,"date":0,"hour":8,"minute":0,"extra":1}"#
    ).is_err());
}
