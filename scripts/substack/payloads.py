"""Request bodies sent to Substack, kept free of network code so they can be tested."""


def update_payload(post: dict, draft_body: str) -> dict:
    # No post_date: Substack rejects it (400 "Invalid value") on a post that is
    # already published, and the date was set when the post was created.
    return {
        "draft_title": post["title"],
        "draft_subtitle": post["subtitle"],
        "draft_body": draft_body,
        "editor_v2": True,
    }
