import os
import sys
import unittest
from unittest import mock

import sync

NEW = {"slug": "new", "title": "New", "subtitle": "s", "body": "b", "publish_date": "", "hash": "h1"}
BAD = {"slug": "bad", "title": "Bad", "subtitle": "s", "body": "b", "publish_date": "", "hash": "h2"}


class FailedPostFailsTheRun(unittest.TestCase):
    def test_one_failure_keeps_the_others_and_exits_1(self):
        def create(post):
            if post["slug"] == "bad":
                raise RuntimeError("400")
            return 7

        client = mock.Mock()
        client.create_and_publish_post.side_effect = create
        saved = []
        with mock.patch.object(sync, "get_all_posts", return_value=[NEW, BAD]), \
             mock.patch.object(sync, "load_sync_state", return_value={"posts": {}}), \
             mock.patch.object(sync, "save_sync_state", side_effect=lambda s: saved.append(dict(s["posts"]))), \
             mock.patch.object(sync, "SubstackClient", return_value=client), \
             mock.patch.object(sync.time, "sleep"), \
             mock.patch.dict(os.environ, {"SUBSTACK_URL": "https://x.substack.com", "SUBSTACK_COOKIE": "c"}), \
             mock.patch.object(sys, "argv", ["sync.py"]):
            with self.assertRaises(SystemExit) as stop:
                sync.main()
        self.assertEqual(stop.exception.code, 1)
        self.assertEqual(saved[-1]["new"]["draft_id"], 7)
        self.assertNotIn("bad", saved[-1])


class UpdateRequest(unittest.TestCase):
    def test_the_update_sent_to_substack_has_no_post_date(self):
        client = sync.SubstackClient.__new__(sync.SubstackClient)
        client.session = mock.Mock()
        client.session.put.return_value = mock.Mock(status_code=200)
        client.session.post.return_value = mock.Mock(status_code=200)
        client.pub_base = "https://x"
        client.user_id = 1
        client.upload_images_in_markdown = lambda body: body
        post = {"title": "T", "subtitle": "S", "body": "b", "publish_date": "2026-11-28T20:15:00+00:00"}
        with mock.patch.object(sync, "markdown_to_prosemirror", return_value="{}"), \
             mock.patch.object(sync, "fix_image_dimensions"):
            client.update_post(42, post)
        sent = client.session.put.call_args.kwargs["json"]
        self.assertNotIn("post_date", sent)
        self.assertEqual(sent["draft_title"], "T")


if __name__ == "__main__":
    unittest.main()
