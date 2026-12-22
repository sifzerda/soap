use super::*;

fn adaptive(cpus: usize) -> Controller {
    Controller::start(&PerformanceMode::Adaptive, false, cpus, None, Some(40))
}

#[test]
fn cpu_deltas_exclude_idle_and_reject_bad_samples() {
    let base = Times { idle: 10, kernel: 20, user: 5 };
    let now = Times { idle: 35, kernel: 70, user: 55 };
    assert_eq!(busy_percent(base, now), Some(75));
    assert_eq!(busy_percent(base, base), None);
    assert_eq!(busy_percent(now, base), None);
    assert_eq!(busy_percent(base, Times { idle: 200, ..now }), None);
}

#[test]
fn recovers_gradually_and_reduces_load_immediately() {
    let mut c = adaptive(12);
    assert_eq!((c.stats.worker_limit, c.stats.ceiling), (2,4));
    for _ in 0..2 { c.adjust(Some(30), Some(50)); }
    assert_eq!(c.stats.worker_limit, 2);
    c.adjust(Some(61), Some(60));
    for _ in 0..2 { c.adjust(Some(55), Some(69)); }
    assert_eq!(c.stats.worker_limit, 2);
    c.adjust(Some(55), Some(69));
    assert_eq!(c.stats.worker_limit, 3);
    for _ in 0..6 { c.adjust(Some(5), Some(20)); }
    assert_eq!(c.stats.worker_limit, 4);
    c.adjust(Some(75), Some(20));
    assert_eq!(c.stats.worker_limit, 3);
    c.adjust(Some(90), Some(40));
    assert_eq!(c.stats.worker_limit, 1);
    assert_eq!(c.stats.adjustments, 4);
    c.adjust(Some(90), Some(85));
    assert_eq!(c.stats.adjustments, 4);
}

#[test]
fn memory_and_partial_readings_cannot_raise_concurrency() {
    let mut c = adaptive(8);
    for _ in 0..6 { c.adjust(Some(30), Some(45)); }
    c.adjust(None, Some(15));
    assert_eq!(c.stats.worker_limit, 2);
    c.adjust(None, Some(85));
    assert_eq!(c.stats.worker_limit, 1);
    for _ in 0..8 { c.adjust(Some(10), None); }
    assert_eq!(c.stats.worker_limit, 1);
    let c = Controller::start(&PerformanceMode::Adaptive, false, 4, None, Some(91));
    assert_eq!(c.stats.worker_limit, 1);
}

#[test]
fn manual_modes_and_single_files_do_not_scale() {
    for (mode, cap) in [(PerformanceMode::Low,1),(PerformanceMode::Balanced,2),(PerformanceMode::High,4)] {
        let mut c = Controller::start(&mode, false, 8, None, Some(99));
        c.adjust(Some(99), Some(99));
        assert_eq!((c.stats.worker_limit, c.stats.adjustments), (cap,0));
        assert_eq!(Controller::start(&mode, true, 8, None, None).stats.worker_limit, 1);
    }
    for n in 1..=8 {
        let mut c = adaptive(n);
        for _ in 0..20 { c.adjust(Some(10), Some(20)); }
        assert_eq!(c.stats.worker_limit, n.min(4));
    }
}

#[test]
fn adaptive_request_and_report_round_trip() {
    let mode: PerformanceMode = serde_json::from_str(r#""adaptive""#).unwrap();
    let c = Controller::start(&mode, true, 4, None, None);
    let report = serde_json::to_value(c.stats).unwrap();
    assert_eq!(report["workerLimit"],1);
    assert_eq!(report["mode"],"Adaptive");
    assert!(report["cpu"].is_null());
}
