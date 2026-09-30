# Tools & Automation

Development and DevOps automation scripts.

## Purpose

Utility scripts for CI/CD, documentation generation, and external service integration.

## What Lives Here

| File | Description |
|------|-------------|
| `atlassian_agent.py` | Jira + Confluence integration tool |

## How It Connects

- `atlassian_agent.py` queries Jira issues, generates documentation from the repo, and creates/updates Confluence pages.

## Key Entry Points

```bash
python tools/atlassian_agent.py --help
python tools/atlassian_agent.py query --jql "PROJECT=SYNC"
python tools/atlassian_agent.py docs-generate --output docs.html
python tools/atlassian_agent.py confluence-upsert --page-id 123 --file docs.html
```

## Conventions & Gotchas

- Requires environment variables: `JIRA_URL`, `JIRA_TOKEN`, optionally `ATLASSIAN_EMAIL`.
- Python 3.7+ with standard library (urllib).
- Keep `__pycache__/` out of version control.
