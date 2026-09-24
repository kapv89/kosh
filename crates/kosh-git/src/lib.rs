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
        let sig = Signature::now(&author.name, &author.email)?;
        let parent = self
            .repo
            .refname_to_id(&format!("refs/heads/{MAIN}"))
            .ok()
            .map(|id| self.repo.find_commit(id))
            .transpose()?;
        let base = parent.as_ref().map(|c| c.tree()).transpose()?;
        let mut builder = git2::build::TreeUpdateBuilder::new();
        for (path, bytes) in files {
            let blob = self.repo.blob(bytes)?;
            builder.upsert(*path, blob, git2::FileMode::Blob);
        }
        let tree_id = match &base {
            Some(t) => builder.create_updated(&self.repo, t)?,
            None => {
                let empty = self.repo.treebuilder(None)?.write()?;
                builder.create_updated(&self.repo, &self.repo.find_tree(empty)?)?
            }
        };
        let tree = self.repo.find_tree(tree_id)?;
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
    }
}
