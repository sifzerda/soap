#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Action {
    Default,
    Hide,
    Busy,
    Quit,
}

pub fn close(available: bool, keep: bool, busy: bool, explicit: bool) -> Action {
    if !explicit && available && keep {
        Action::Hide
    } else if busy {
        Action::Busy
    } else if explicit {
        Action::Quit
    } else {
        Action::Default
    }
}
pub fn minimise(available: bool, enabled: bool, minimised: bool) -> bool {
    available && enabled && minimised
}

#[cfg(test)]
#[path = "../../tests/suite/background.rs"]
mod tests;
