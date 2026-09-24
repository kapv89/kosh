//! The tenant repository, through libgit2 (build spec Part 8). There is no git binary on the host
//! (non-negotiable #5); everything goes through the `git2` crate with a vendored libgit2 and no
//! network features compiled in.

use std::path::{Path, PathBuf};

use git2::{Oid, Repository, Signature};

/// The object format of tenant repositories.
///
/// KOSH-OPEN(#8): the master spec says SHA-256 commits; libgit2's SHA-256 support is experimental.
/// Applied default: SHA-1.
pub const OBJECT_FORMAT: ObjectFormat = ObjectFormat::Sha1;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ObjectFormat {
    Sha1,
    Sha256,
}

pub const MAIN: &str = "main";

#[derive(Debug, thiserror::Error)]
pub enum GitError {
    #[error(transparent)]
    Git(#[from] git2::Error),
    #[error("{0} not found")]
    NotFound(String),
}

/// One commit, as `kosh repo log` shows it.
#[derive(Debug, Clone)]
pub struct CommitInfo {
    pub sha: String,
    pub author: String,
    pub message: String,
    pub at_ms: i64,
    pub paths: Vec<String>,
}

/// Who a commit is attributed to (non-negotiable #8).
#[derive(Debug, Clone)]
pub struct Author {
    pub name: String,
    pub email: String,
}

/// A bare tenant repository.
pub struct TenantRepo {
    repo: Repository,
    path: PathBuf,
}

impl TenantRepo {
    /// Creates a bare repository with `main` as its default branch and one initial commit
    /// containing `files`.
    pub fn init(
        path: &Path,
        author: &Author,
        message: &str,
        files: &[(&str, &[u8])],
    ) -> Result<(Self, String), GitError> {
        let mut opts = git2::RepositoryInitOptions::new();
        opts.bare(true).initial_head(MAIN).mkpath(true);
        let repo = Repository::init_opts(path, &opts)?;
        let this = Self {
            repo,
            path: path.to_owned(),
        };
        let sha = this.commit(author, message, files)?;
        Ok((this, sha))
    }

    pub fn open(path: &Path) -> Result<Self, GitError> {
        Ok(Self {
            repo: Repository::open_bare(path)?,
            path: path.to_owned(),
        })
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// The sha `main` points at.
    pub fn head(&self) -> Result<String, GitError> {
        Ok(self
            .repo
            .refname_to_id(&format!("refs/heads/{MAIN}"))?
            .to_string())
    }

    /// One atomic commit on `main` writing `files` over the current tree.
    pub fn commit(
        &self,
        author: &Author,
        message: &str,
        files: &[(&str, &[u8])],
    ) -> Result<String, GitError> {
        let changes: Vec<(&str, Option<&[u8]>)> =
            files.iter().map(|(p, b)| (*p, Some(*b))).collect();
        self.commit_changes(author, message, &changes)
    }

    /// One atomic multi-file commit on `main`: `Some(bytes)` writes a path, `None` deletes it.
    pub fn commit_changes(
        &self,
        author: &Author,
        message: &str,
        changes: &[(&str, Option<&[u8]>)],
    ) -> Result<String, GitError> {
        let sig = Signature::now(&author.name, &author.email)?;
        let parent = self
            .repo
            .refname_to_id(&format!("refs/heads/{MAIN}"))
            .ok()
            .map(|id| self.repo.find_commit(id))
            .transpose()?;
        let base = match parent.as_ref() {
            Some(c) => c.tree()?,
            None => self.repo.find_tree(self.repo.treebuilder(None)?.write()?)?,
        };
        let mut builder = git2::build::TreeUpdateBuilder::new();
        for (path, bytes) in changes {
            match bytes {
                Some(b) => {
                    let blob = self.repo.blob(b)?;
                    builder.upsert(*path, blob, git2::FileMode::Blob);
                }
                None => {
                    builder.remove(*path);
                }
            }
        }
        let tree = self
            .repo
            .find_tree(builder.create_updated(&self.repo, &base)?)?;
        let parents: Vec<_> = parent.iter().collect();
        let oid = self.repo.commit(
            Some(&format!("refs/heads/{MAIN}")),
            &sig,
            &sig,
            message,
            &tree,
            &parents,
        )?;
        Ok(oid.to_string())
    }

    /// A new commit on `main` whose tree equals `sha`'s tree. History is never rewritten.
    pub fn revert_to(&self, sha: &str, author: &Author, message: &str) -> Result<String, GitError> {
        let sig = Signature::now(&author.name, &author.email)?;
        let target = self.repo.find_commit(Oid::from_str(sha)?)?;
        let head = self
            .repo
            .find_commit(self.repo.refname_to_id(&format!("refs/heads/{MAIN}"))?)?;
        let oid = self.repo.commit(
            Some(&format!("refs/heads/{MAIN}")),
            &sig,
            &sig,
            message,
            &target.tree()?,
            &[&head],
        )?;
        Ok(oid.to_string())
    }

    /// Moves `main` back to `sha`. Used only as compensation when the database half of an
    /// operation fails after its commit was written, so that git and SQLite never disagree.
    pub fn reset_main(&self, sha: &str) -> Result<(), GitError> {
        self.repo.reference(
            &format!("refs/heads/{MAIN}"),
            Oid::from_str(sha)?,
            true,
            "kosh: compensate failed transaction",
        )?;
        Ok(())
    }

    /// Whether `sha` names a commit in this repo.
    pub fn has_commit(&self, sha: &str) -> bool {
        Oid::from_str(sha)
            .ok()
            .and_then(|o| self.repo.find_commit(o).ok())
            .is_some()
    }

    /// File names directly under `dir` at `sha` (or `main`). Empty when the directory is absent.
    pub fn list_dir(&self, sha: Option<&str>, dir: &str) -> Result<Vec<String>, GitError> {
        let tree = self.tree_at(sha)?;
        let Ok(entry) = tree.get_path(Path::new(dir)) else {
            return Ok(Vec::new());
        };
        let sub = self.repo.find_tree(entry.id())?;
        Ok(sub
            .iter()
            .filter_map(|e| e.name().ok().map(str::to_owned))
            .collect())
    }

    fn tree_at(&self, sha: Option<&str>) -> Result<git2::Tree<'_>, GitError> {
        let commit = match sha {
            Some(s) => self.repo.find_commit(Oid::from_str(s)?)?,
            None => self
                .repo
                .find_commit(self.repo.refname_to_id(&format!("refs/heads/{MAIN}"))?)?,
        };
        Ok(commit.tree()?)
    }

    /// Commits on `main`, newest first, optionally only those touching `path`.
    pub fn log(&self, path: Option<&str>, limit: usize) -> Result<Vec<CommitInfo>, GitError> {
        let mut walk = self.repo.revwalk()?;
        walk.push_ref(&format!("refs/heads/{MAIN}"))?;
        walk.set_sorting(git2::Sort::TOPOLOGICAL | git2::Sort::TIME)?;
        let mut out = Vec::new();
        for oid in walk {
            let commit = self.repo.find_commit(oid?)?;
            let parent_tree = commit.parent(0).ok().map(|p| p.tree()).transpose()?;
            let diff =
                self.repo
                    .diff_tree_to_tree(parent_tree.as_ref(), Some(&commit.tree()?), None)?;
            let paths: Vec<String> = diff
                .deltas()
                .filter_map(|d| {
                    d.new_file()
                        .path()
                        .or(d.old_file().path())
                        .map(|p| p.to_string_lossy().into_owned())
                })
                .collect();
            if let Some(p) = path {
                if !paths
                    .iter()
                    .any(|x| x == p || x.starts_with(&format!("{p}/")))
                {
                    continue;
                }
            }
            let author = commit.author();
            out.push(CommitInfo {
                sha: commit.id().to_string(),
                author: String::from_utf8_lossy(author.name_bytes()).into_owned(),
                message: String::from_utf8_lossy(commit.message_bytes())
                    .trim_end()
                    .to_owned(),
                at_ms: commit.time().seconds() * 1000,
                paths,
            });
            if out.len() >= limit {
                break;
            }
        }
        Ok(out)
    }

    /// Reads a file at `sha` (or `main` when `None`).
    pub fn read_file(&self, sha: Option<&str>, path: &str) -> Result<Vec<u8>, GitError> {
        let commit = match sha {
            Some(s) => self.repo.find_commit(Oid::from_str(s)?)?,
            None => self
                .repo
                .find_commit(self.repo.refname_to_id(&format!("refs/heads/{MAIN}"))?)?,
        };
        let entry = commit
            .tree()?
            .get_path(Path::new(path))
            .map_err(|_| GitError::NotFound(path.to_owned()))?;
        let blob = self.repo.find_blob(entry.id())?;
        Ok(blob.content().to_vec())
    }

    pub fn file_exists(&self, sha: Option<&str>, path: &str) -> bool {
        self.read_file(sha, path).is_ok()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dev() -> Author {
        Author {
            name: "dev".into(),
            email: "dev@kosh.local".into(),
        }
    }

    #[test]
    fn default_object_format_is_sha1() {
        assert_eq!(OBJECT_FORMAT, ObjectFormat::Sha1);
    }

    #[test]
    fn init_commit_read() {
        let dir = tempfile::tempdir().unwrap();
        let (repo, first) = TenantRepo::init(
            &dir.path().join("repo"),
            &dev(),
            "init",
            &[("kosh.textproto", b"org_id: \"acme\"\n")],
        )
        .unwrap();
        assert!(repo.repo.is_bare());
        assert_eq!(repo.head().unwrap(), first);
        assert_eq!(
            repo.read_file(None, "kosh.textproto").unwrap(),
            b"org_id: \"acme\"\n"
        );
        let second = repo
            .commit(&dev(), "add form", &[("forms/a.textproto", b"x")])
            .unwrap();
        assert_ne!(first, second);
        assert!(
            repo.file_exists(None, "kosh.textproto"),
            "earlier files survive"
        );
        assert!(!repo.file_exists(Some(&first), "forms/a.textproto"));

        let log = repo.log(None, 10).unwrap();
        assert_eq!(
            log.iter().map(|c| c.message.as_str()).collect::<Vec<_>>(),
            ["add form", "init"]
        );
        assert_eq!(repo.log(Some("forms"), 10).unwrap().len(), 1);
        assert_eq!(repo.list_dir(None, "forms").unwrap(), ["a.textproto"]);

        let third = repo.revert_to(&first, &dev(), "rollback").unwrap();
        assert!(
            !repo.file_exists(None, "forms/a.textproto"),
            "tree equals the first commit's"
        );
        assert_eq!(
            repo.log(None, 10).unwrap().len(),
            3,
            "history kept, not rewritten"
        );
        let del = repo
            .commit_changes(&dev(), "delete", &[("kosh.textproto", None)])
            .unwrap();
        assert!(!repo.file_exists(None, "kosh.textproto"));
        repo.reset_main(&third).unwrap();
        assert!(repo.file_exists(None, "kosh.textproto"));
        assert!(repo.has_commit(&del));
    }
}
