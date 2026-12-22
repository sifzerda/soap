use super::*;

#[test]
fn destination_omits_userinfo_paths_and_queries() {
    let (value,warning)=destination("https://user:secret@example.org:9443/path?token=private#fragment",false).unwrap();
    assert_eq!(value,"https://example.org:9443");
    assert!(warning.is_some());
    assert!(destination("data:text/plain,private",false).is_none());
    assert!(destination("file:///C:/private",false).is_none());
    let mut report=NetworkReport::default();
    report.proxy("Test","http=user:secret@private.example.org:3128");
    let output=serde_json::to_string(&report).unwrap();
    assert!(!output.contains("secret") && !output.contains("private.example.org"));
}

#[test]
fn cross_host_redirects_are_advisory() {
    let (value,warning)=destination("https://search.example.org/?url=https%3A%2F%2Fother.example.com%2Ftest",false).unwrap();
    assert_eq!(value,"https://search.example.org");
    assert!(warning.unwrap().contains("redirect"));
    assert!(destination("https://search.example.org/?q={searchTerms}",false).unwrap().1.is_none());
    assert!(destination("https://search.example.org/?url=https://search.example.org/",false).unwrap().1.is_none());
    assert!(destination("http://search.example.org",false).unwrap().1.is_some());
}

#[test]
fn hosts_checks_ignore_comments_and_non_search_domains() {
    let mut report=NetworkReport::default();
    report.hosts("# 127.0.0.1 google.com\n0.0.0.0 private.example www.GOOGLE.com. # bing.com\n::1 duckduckgo.com\n127.0.0.1 notgoogle.com");
    assert_eq!(report.rows.len(),2);
    assert_eq!(report.rows[0].field,"www.google.com");
    assert_eq!(report.rows[1].value,"::1");
    assert!(!serde_json::to_string(&report).unwrap().contains("private.example"));
}

#[test]
fn proxy_and_dns_lists_are_bounded() {
    let mut report=NetworkReport::default();
    report.proxy("Test","http=localhost:80;https=proxy.example.org:3128");
    assert_eq!(report.rows[0].value,"localhost:80");
    assert_eq!(report.rows[1].value,"proxy.example.org:3128");
    report.dns("Test","DNS","127.0.0.1, 2001:db8::1 bad");
    assert_eq!(report.skipped,1);
    assert!(report.rows[2].review);
    assert!(!report.rows[3].review);
    report.dns("Test","DNS",&"127.0.0.1 ".repeat(17));
    assert!(report.limited);
    assert_eq!(report.rows.len(),20);
}
