import unittest
from datetime import datetime, timedelta, timezone

from hold import select_posts_to_sync

NOW = datetime(2026, 12, 1, 12, 0, tzinfo=timezone.utc)


def post(slug, hours_ago, hash_="h1"):
    return {"slug": slug, "hash": hash_, "publish_date": (NOW - timedelta(hours=hours_ago)).isoformat()}


def slugs(posts):
    return [p["slug"] for p in posts]


class SelectPostsToSync(unittest.TestCase):
    def test_new_post_is_held_for_24_hours(self):
        self.assertEqual(slugs(select_posts_to_sync([post("fresh", 23)], {"posts": {}}, NOW)), [])

    def test_new_post_goes_out_after_24_hours(self):
        self.assertEqual(slugs(select_posts_to_sync([post("ready", 25)], {"posts": {}}, NOW)), ["ready"])

    def test_naming_the_post_sends_it_early(self):
        chosen = select_posts_to_sync([post("fresh", 1)], {"posts": {}}, NOW, only_slug="fresh")
        self.assertEqual(slugs(chosen), ["fresh"])

    def test_edit_to_a_published_post_is_not_held(self):
        state = {"posts": {"live": {"hash": "old", "draft_id": 42}}}
        self.assertEqual(slugs(select_posts_to_sync([post("live", 1, "new")], state, NOW)), ["live"])

    def test_unchanged_post_is_skipped(self):
        state = {"posts": {"live": {"hash": "h1", "draft_id": 42}}}
        self.assertEqual(slugs(select_posts_to_sync([post("live", 48)], state, NOW)), [])

    def test_goes_out_at_exactly_24_hours_not_a_second_before(self):
        exactly = {"slug": "x", "hash": "h", "publish_date": (NOW - timedelta(hours=24)).isoformat()}
        early = {"slug": "e", "hash": "h", "publish_date": (NOW - timedelta(hours=24) + timedelta(seconds=1)).isoformat()}
        self.assertEqual(slugs(select_posts_to_sync([exactly, early], {"posts": {}}, NOW)), ["x"])

    def test_post_without_a_date_is_not_held(self):
        self.assertEqual(slugs(select_posts_to_sync([{"slug": "n", "hash": "h", "publish_date": ""}], {"posts": {}}, NOW)), ["n"])

    def test_naive_and_date_only_publish_dates_read_as_utc(self):
        naive = {"slug": "n", "hash": "h", "publish_date": "2026-11-29T12:00:00"}
        date_only = {"slug": "d", "hash": "h", "publish_date": "2026-12-01"}
        self.assertEqual(slugs(select_posts_to_sync([naive, date_only], {"posts": {}}, NOW)), ["n"])


if __name__ == "__main__":
    unittest.main()
