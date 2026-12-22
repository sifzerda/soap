use serde::Deserialize;
use std::{collections::HashSet, path::{Component, Path, PathBuf}};

#[derive(Deserialize)]
#[serde(rename_all = "lowercase", tag = "kind", content = "value", deny_unknown_fields)]
pub enum Rule {
    File(String),
    Folder(String),
    Extension(String),
}

const MAX_EXTENSION: usize = 32;

#[derive(Default)]
pub(super) struct Exclusions {
    files: HashSet<PathBuf>,
    folders: HashSet<PathBuf>,
    extensions: HashSet<Vec<u8>>,
}

fn key(path: &Path) -> Option<PathBuf> {
    let text = path.to_str()?;
    #[cfg(windows)]
    let normalized = text.contains('/').then(|| text.replace('/', "\\"));
    #[cfg(windows)]
    let text = normalized.as_deref().unwrap_or(text);
    #[cfg(windows)]
    let text = if let Some(unc) = text.strip_prefix(r"\\?\UNC\") {
        return Some(PathBuf::from(format!(r"\\{}", unc.to_lowercase())));
    } else {
        text.strip_prefix(r"\\?\").unwrap_or(text)
    };
    Some(PathBuf::from(text.to_lowercase()))
}

impl Exclusions {
    pub(super) fn compile(rules: Vec<Rule>) -> Result<Self, &'static str> {
        if rules.len() > 256 {
            return Err("Remove exclusions until there are at most 256.");
        }
        let mut result = Self::default();
        for rule in rules {
            match rule {
                Rule::Extension(value) => {
                    let ext = value.strip_prefix('.').unwrap_or(&value);
                    if ext.is_empty() || ext.len() > MAX_EXTENSION || !ext.bytes().enumerate().all(|(i,b)| {
                        b.is_ascii_alphanumeric() || (i > 0 && matches!(b, b'_' | b'-' | b'+'))
                    }) {
                        return Err("Invalid excluded extension.");
                    }
                    result.extensions.insert(ext.as_bytes().to_ascii_lowercase());
                }
                Rule::File(ref value) | Rule::Folder(ref value) => {
                    let path = Path::new(value);
                    if value.len() > 32767 || value.contains(['*', '?', '\0'])
                        || !path.is_absolute() || path.file_name().is_none()
                        || path.components().any(|p| p == Component::ParentDir)
                    {
                        return Err("Choose an absolute file or folder below the drive root.");
                    }
                    let normalized = key(path).ok_or("Invalid path.")?;
                    if matches!(rule, Rule::File(_)) {
                        result.files.insert(normalized);
                    } else {
                        result.folders.insert(normalized);
                    }
                }
            }
        }
        Ok(result)
    }

    // Check ancestors for direct targets inside a folder excluded by the user.
    pub(super) fn under_folder(&self, path: &Path) -> bool {
        !self.folders.is_empty() && key(path).is_some_and(|p|
            p.ancestors().any(|parent| self.folders.contains(parent)))
    }

    pub(super) fn file(&self, path: &Path) -> bool {
        (!self.files.is_empty() && key(path).is_some_and(|p| self.files.contains(&p)))
            || (!self.extensions.is_empty() && path.extension().and_then(|e| e.to_str())
                .is_some_and(|ext| {
                    // Compiled extensions are bounded ASCII. Longer suffixes cannot match.
                    if ext.len() > MAX_EXTENSION {
                        return false;
                    }
                    let mut key = [0; MAX_EXTENSION];
                    let bytes = &mut key[..ext.len()];
                    bytes.copy_from_slice(ext.as_bytes());
                    bytes.make_ascii_lowercase();
                    self.extensions.contains(&*bytes)
                }))
    }
}
