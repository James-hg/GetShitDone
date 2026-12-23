# Delivery

How two developers work on this repository at the same time.

## Team

| Role | Who | Does |
|---|---|---|
| Product owner | James | Sets goals, settles product tradeoffs, and is walked through each design before it is built |
| Technical leads | Opus 5.6 and Astra 6.3 | Design, tickets, contract, review, commits, pull requests, merges, releases |
| API developer | Sonnet 5.6 | Implements API tickets |
| Web developer | Sonnet 5.6 | Implements Web tickets |

Each ticket names one lead. The other lead may review it, and should when available for accounts, series splitting and the private feed. Never record a review that did not happen.

## Why split by API and Web

The alternative is one feature per developer, frontend and backend together. Most of v0.1 is calendar, so both developers would spend most of the project editing the same module. Splitting by app puts them in different folders.

The cost is that the halves can drift apart. Two things prevent that: the contract is written first, and every wave ends with both halves running together.

## Who may change what

| Path | API developer | Web developer | Leads |
|---|---|---|---|
| `apps/api/**`, `compose.yaml`, `.github/workflows/api.yml` | Yes | No | Review |
| `apps/web/**`, `.github/workflows/web.yml` | No | Yes | Review |
| `contracts/**` | No | No | Yes |
| `docs/**`, `CLAUDE.md` | No | No | Yes |

A ticket narrows this further. A developer who needs a change outside their paths asks the lead.

- **Migrations:** the ticket assigns the version number.
- **New dependencies:** only those the ticket lists. Otherwise ask.

## Life of a ticket

`Draft → Ready → In progress → In review → Merged → Verified`

**Ready** means all of these are true:

- James has been walked through the design it depends on.
- Everything it depends on is merged.
- The contract it uses is merged.
- Paths, method contracts, acceptance cases and commands are written down.

Each developer has one ticket at a time. A developer waiting on review takes a ticket marked *independent* in the backlog, or waits. Nobody builds on unmerged work.

## For developers

1. Read your ticket, then the documents it links. Work only in the worktree you were given.
2. Write the acceptance tests with the code. Run every command in the ticket.
3. If the ticket is unclear, or the contract seems wrong, stop and ask the lead. Do not guess and do not widen the scope.
4. **Do not commit, push, merge, open pull requests or deploy.** Leave your changes in the worktree.
5. Finish with this report:

```text
Ticket and base revision
Files changed, and why
Commands run, with their actual results
Acceptance cases: passed, failed or not run
Differences from the ticket
Risks and questions
```

A failed or skipped check is useful information. Report it plainly.

## For leads: review and merge

1. Read the whole diff. Check it against the ticket, its paths and the boundary rules.
2. Run the ticket's commands yourself. A developer's report is not evidence.
3. Check failure paths, owner isolation, migrations, and that the tests fail when the code is wrong.
4. Return defects with steps to reproduce. Repeat until satisfied.
5. Commit, push, open the pull request and wait for CI. Squash-merge, then confirm CI on `main`.
6. Update the backlog. Start the next ticket from the new `main`.

Merge in this order: contract, API, Web.

### Commits

- James is the only author. Add no co-author lines and no "generated with" text to commits or pull requests.
- Use James's GitHub no-reply address, as the first commit does, so no personal address is published.
- One pull request per ticket. Its title starts with the ticket id.
- Never commit secrets or real calendar data. The repository is public.

## End of a wave

The lead runs both apps together and performs the wave's check from the [backlog](BACKLOG.md). The next wave starts once it passes. The lead then shows James where the code matches the design and where it changed.
