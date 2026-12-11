#!/usr/bin/env python3
"""
scripts/check_feeds.py - Verifies configured RSS feeds from feeds.yaml.

Prints outlet, state, language, HTTP status, entry count, first headline (UTF-8).
No secrets or internal tokens are printed.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

# Ensure UTF-8 output on Windows
if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")

import feedparser
import httpx
import yaml

ROOT_DIR = Path(__file__).resolve().parent.parent
FEEDS_YAML = ROOT_DIR / "app" / "tools" / "feeds.yaml"


def check_all_feeds() -> int:
    if not FEEDS_YAML.exists():
        print(f"Error: {FEEDS_YAML} not found.")
        return 1

    with open(FEEDS_YAML, "r", encoding="utf-8") as f:
        data = yaml.safe_load(f) or {}

    feeds = data.get("feeds", [])
    if not feeds:
        print("No feeds configured in feeds.yaml.")
        return 0

    print(f"Checking {len(feeds)} feeds from {FEEDS_YAML.name}:\n")
    print(f"{'Outlet':<18} | {'State':<15} | {'Lang':<5} | {'HTTP':<5} | {'Entries':<7} | {'First Headline'}")
    print("-" * 90)

    headers = {
        "User-Agent": "NewsInvestigatorBot/1.0 (mass-comm research; contact: newsbot@example.com)"
    }

    failure_count = 0

    with httpx.Client(timeout=15.0, headers=headers, follow_redirects=True) as client:
        for feed in feeds:
            outlet = feed.get("outlet", "Unknown")
            state = feed.get("state", "national")
            lang = feed.get("language", "hi")
            url = feed.get("url", "")
            enabled = feed.get("enabled", True)

            if not enabled:
                print(f"{outlet:<18} | {state:<15} | {lang:<5} | {'DIS':<5} | {'0':<7} | [Disabled in config]")
                continue

            status_str = "ERR"
            count = 0
            first_headline = ""

            try:
                resp = client.get(url)
                status_str = str(resp.status_code)
                if resp.status_code == 200:
                    parsed = feedparser.parse(resp.content)
                    count = len(parsed.entries)
                    if count > 0:
                        first_headline = parsed.entries[0].get("title", "").replace("\n", " ").strip()
                    else:
                        first_headline = "[No entries found in feed]"
                else:
                    first_headline = f"[HTTP Error {resp.status_code}]"
                    failure_count += 1
            except Exception as exc:
                status_str = "FAIL"
                first_headline = f"[{type(exc).__name__}]"
                failure_count += 1

            # Truncate first headline cleanly for table output
            display_headline = first_headline[:45] + ("..." if len(first_headline) > 45 else "")
            print(f"{outlet:<18} | {state:<15} | {lang:<5} | {status_str:<5} | {count:<7} | {display_headline}")

    print("-" * 90)
    print(f"Completed feed check. Total: {len(feeds)}, Failures: {failure_count}")
    return 0


if __name__ == "__main__":
    sys.exit(check_all_feeds())

