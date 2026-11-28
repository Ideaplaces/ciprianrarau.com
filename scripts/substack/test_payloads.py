import unittest

from payloads import update_payload

POST = {"title": "T", "subtitle": "S", "publish_date": "2026-11-28T20:15:00+00:00"}


class UpdatePayload(unittest.TestCase):
    def test_update_never_sends_a_post_date(self):
        # Substack answers 400 "Invalid value" to post_date on a published post.
        self.assertNotIn("post_date", update_payload(POST, "{}"))

    def test_update_carries_title_subtitle_and_body(self):
        self.assertEqual(
            update_payload(POST, "{}"),
            {"draft_title": "T", "draft_subtitle": "S", "draft_body": "{}", "editor_v2": True},
        )


if __name__ == "__main__":
    unittest.main()
