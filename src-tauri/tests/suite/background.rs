use super::*;
#[test]
fn defaults_preserve_normal_window_controls() {
    assert_eq!(close(true, false, false, false), Action::Default);
    assert!(!minimise(true, false, true));
}
#[test]
fn unavailable_tray_cannot_hide_the_only_window() {
    assert_eq!(close(false, true, false, false), Action::Default);
    assert!(!minimise(false, true, true));
}
#[test]
fn active_work_can_be_hidden_but_quit_is_blocked() {
    assert_eq!(close(true, true, true, false), Action::Hide);
    assert_eq!(close(true, true, true, true), Action::Busy);
    assert_eq!(close(true, false, true, false), Action::Busy);
}
#[test]
fn explicit_quit_ignores_close_preference() {
    assert_eq!(close(true, true, false, true), Action::Quit);
    assert_eq!(close(true, true, false, false), Action::Hide);
}
#[test]
fn ordinary_resize_never_hides_the_window() {
    assert!(!minimise(true, true, false));
    assert!(minimise(true, true, true));
}
