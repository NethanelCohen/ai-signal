# Sources

Central list: `content/sources.json` (synced each run; runtime state such as ETag, last check and failures is kept in the DB).

| id | URL | type | category |
|---|---|---|---|
| openai-news | https://openai.com/news/rss.xml | rss | models |
| github-changelog-copilot | https://github.blog/changelog/label/copilot/feed/ | rss | dev-tools |
| huggingface-blog | https://huggingface.co/blog/feed.xml | rss | research |

Rules: only `approved` sources are fetched; item links must be on the source's `allowed_domains`; conditional GET (ETag/Last-Modified); at most `max_items_per_run` per source; 3 consecutive failures mark a source `failing` (it is still retried; other sources are unaffected). To add a source: append an entry, run `npm test`, then a manual run with `npm run pipeline:run -- <id>`.
