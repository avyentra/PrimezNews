"""One-off editor helper for the Health & Beauty review queue (run from GitHub Actions).

inspect: list queued drafts whose post contains every --match word (case-insensitive).
publish: set --image on the single matching draft and approve it, guarded by its revision.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import generate_health_blogs as g  # noqa: E402


def matches(words):
    rows = g.reviews("GET", "?status=in.(draft,rejected)&select=slot,status,revision,post&order=slot.desc&limit=200")
    found = []
    for row in rows:
        text = json.dumps(row["post"], ensure_ascii=False).lower()
        if all(word.lower() in text for word in words):
            found.append(row)
    return found


def describe(row):
    post = row["post"]
    try:
        words = g.validate(post, 800)
        check = f"OK ({words} English words)" if words else "OK"
    except ValueError as exc:
        check = f"BLOCKED: {exc}"
    en = lambda v: v.get("en", "") if isinstance(v, dict) else str(v or "")
    print(f"slot={row['slot']} status={row['status']} revision={row['revision']}")
    print(f"  slug:    {post.get('slug')}")
    print(f"  title:   {en(post.get('title'))}")
    print(f"  excerpt: {en(post.get('excerpt'))[:300]}")
    print(f"  image:   {post.get('image')}")
    print(f"  check:   {check}")
    for point in post.get("points") or []:
        print(f"  point:   {en(point)}")
    for source in post.get("sources") or []:
        print(f"  source:  {source if isinstance(source, str) else json.dumps(source, ensure_ascii=False)}")
    faq = [en(f.get('q')) for f in post.get('faq') or []]
    print(f"  faq ({len(faq)}): {faq}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["inspect", "publish"])
    parser.add_argument("--match", required=True, help="space-separated words that must all appear")
    parser.add_argument("--image", default="")
    parser.add_argument("--slot", default="")
    args = parser.parse_args()
    rows = matches(args.match.split())
    if args.slot:
        rows = [row for row in rows if row["slot"] == args.slot]
    print(f"{len(rows)} matching queued draft(s)")
    for row in rows:
        describe(row)
    if args.mode == "inspect":
        return
    if len(rows) != 1:
        sys.exit("publish needs exactly one matching draft; pass --slot to choose")
    row = rows[0]
    post = dict(row["post"])
    g.validate(post, 800)
    if args.image:
        if not (Path(__file__).resolve().parents[1] / "assets/images" / f"{args.image}.webp").is_file():
            sys.exit(f"assets/images/{args.image}.webp does not exist")
        post["image"] = args.image
    g.reviews("PATCH", f"?slot=eq.{row['slot']}&revision=eq.{row['revision']}",
              {"post": post, "status": "approved"})
    after = g.reviews("GET", f"?slot=eq.{row['slot']}&select=status,revision,post->>image")
    print("after:", after)
    if not after or after[0]["status"] != "approved":
        sys.exit("approval did not stick (the draft changed meanwhile?)")


if __name__ == "__main__":
    main()
