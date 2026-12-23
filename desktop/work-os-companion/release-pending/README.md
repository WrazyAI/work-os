# Pending companion updates

One file per finished update that no version has shipped yet, so two agents
never edit the same lines. Name it `<id>.json`:

```json
{
  "id": "downloads-resume-after-network-failure",
  "type": "fix",
  "summary": "Downloads resume after a network interruption.",
  "verification": "Actual test command and result, or a link to the verified ledger outcome.",
  "macosSpecific": false,
  "notes": ["Downloads now pick up where they stopped after a network drop."]
}
```

- `notes` become the changelog bullets employees read: one plain sentence each,
  at most 160 characters, no leading dash. Most updates need one.
- `type` is `feature` or `fix`. Set `macosSpecific` to `true` only for macOS work.
- Once merged, only `notes` may change. Never edit the rest, rename, or delete a
  file; `npm run companion:release:prepare` removes it when a version ships it.

Full rules: `docs/companion-release-policy.md`.
