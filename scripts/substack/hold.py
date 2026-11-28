"""Which posts the Substack sync sends now.

A new post is held for HOLD_HOURS after its publishDate, so it can still be
edited on the site before Substack emails it, and then goes out once, in its
latest version. A post already on Substack is updated on every change (those
updates never email). Naming a post with --post sends it right away.
"""

from datetime import date, datetime, timedelta, timezone

HOLD_HOURS = 24


def _as_utc(value: str) -> datetime:
    parsed = datetime.fromisoformat(value) if "T" in value else datetime.combine(date.fromisoformat(value), datetime.min.time())
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def is_held(publish_date: str, now: datetime) -> bool:
    if not publish_date:
        return False
    return _as_utc(publish_date) > now - timedelta(hours=HOLD_HOURS)


def select_posts_to_sync(posts, state, now, force=False, only_slug=None):
    chosen = []
    for post in posts:
        synced = state["posts"].get(post["slug"], {})
        if not force and synced.get("hash") == post["hash"]:
            continue
        if not synced.get("draft_id") and only_slug != post["slug"] and is_held(post["publish_date"], now):
            print(f"  HOLD {post['slug']} (goes out {HOLD_HOURS}h after publishDate)")
            continue
        chosen.append(post)
    return chosen
