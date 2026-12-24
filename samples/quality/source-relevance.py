"""Does every cited source really cover the topic of the article?

For each Markdown article: take its 15 most distinctive words (frequent here, rare in the other articles), fetch
every cited page once, and count how many of those words it contains. A page that shares few of them is probably
about something else. It is only a hint: a person reads the page before removing the link.

    python3 source-relevance.py content/news/en [slug-part]

Front matter is expected to contain "url: ..." lines. Pages are cached in .source-cache/. Standard library only.
"""
import collections
import hashlib
import html
import math
import pathlib
import re
import sys
import time
import urllib.request

CACHE = pathlib.Path(".source-cache")
KEYWORDS, MIN_SHARE, MIN_WORDS = 15, 0.2, 120


def words(text):
    return re.findall(r"[a-z0-9']{3,}", text.lower())


def page_text(url):
    """Visible text of a page, "" when it is blocked, missing or almost empty."""
    file = CACHE / (hashlib.sha256(url.encode()).hexdigest()[:32] + ".txt")
    if not file.exists():
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; source-check)"})
            with urllib.request.urlopen(request, timeout=30) as answer:
                page = answer.read().decode("utf-8", "replace")
        except (OSError, ValueError):
            page = ""
        page = re.sub(r"<(script|style|nav|footer|noscript|svg)[\s\S]*?</\1>", " ", page)
        page = html.unescape(re.sub(r"<[^>]+>", " ", page))
        file.write_text(page if len(page.split()) > MIN_WORDS else "")
        time.sleep(1)  # one page per second is polite enough
    return file.read_text()


def load(folder):
    """slug → (source urls, word counts of the body)"""
    articles = {}
    for file in sorted(pathlib.Path(folder).glob("*.md")):
        front, body = file.read_text()[4:].split("\n---\n", 1)
        body = re.sub(r"\]\([^)]*\)", "]", body)  # link targets are not words of the article
        articles[file.stem] = (re.findall(r'^\s+url: "?([^"\n]+)', front, re.M), collections.Counter(words(body)))
    return articles


def distinctive(counts, spread, total):
    """TF-IDF: words used at least twice here and in at most 12% of all articles."""
    limit = max(1, total * 0.12)
    found = [w for w in counts if counts[w] >= 2 and spread[w] <= limit]
    return sorted(found, key=lambda w: -(1 + math.log(counts[w])) * math.log(total / spread[w] + 1))[:KEYWORDS]


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    CACHE.mkdir(exist_ok=True)
    articles = load(sys.argv[1])
    only = sys.argv[2] if len(sys.argv) > 2 else ""
    spread = collections.Counter(w for _, counts in articles.values() for w in counts)
    suspicious = 0
    for slug, (urls, counts) in articles.items():
        if only not in slug:
            continue
        key = distinctive(counts, spread, len(articles))
        for url in urls:
            page = set(words(page_text(url)))
            if not page:
                print(f"  ?   {slug}: could not read {url}")
                continue
            share = sum(w in page for w in key) / max(1, len(key))
            if share < MIN_SHARE:
                suspicious += 1
                print(f"{share:.2f}  {slug}: {url}")
    print(f"{suspicious} source(s) look off-topic")


if __name__ == "__main__":
    main()
