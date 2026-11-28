import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("site-commit.sh").resolve()


def git(repo, *args):
    return subprocess.run(["git", "-C", repo, *args], check=True, capture_output=True, text=True).stdout.strip()


class SiteCommit(unittest.TestCase):
    def test_skips_the_state_only_commit_at_the_tip(self):
        with tempfile.TemporaryDirectory() as repo:
            git(repo, "init", "-q")
            git(repo, "config", "user.email", "t@t")
            git(repo, "config", "user.name", "t")
            (Path(repo) / "scripts/substack").mkdir(parents=True)
            (Path(repo) / "post.md").write_text("post")
            git(repo, "add", ".")
            git(repo, "commit", "-qm", "post")
            site = git(repo, "rev-parse", "HEAD")
            (Path(repo) / "scripts/substack/.substack-sync.json").write_text("{}")
            git(repo, "add", ".")
            git(repo, "commit", "-qm", "Update Substack sync state")
            picked = subprocess.run(["bash", str(SCRIPT)], cwd=repo, check=True, capture_output=True, text=True).stdout.strip()
            self.assertEqual(picked, site)


if __name__ == "__main__":
    unittest.main()
