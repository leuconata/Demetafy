# Demetafy enhancement development instructions

## Baseline and governance
- Original upstream baseline: a6bfa27524f5cdc853fc3475c42cbcbfed0f3506. Preserve the original main branch. Work only on an isolated feature branch; never merge, tag an accepted release, or publish an installer without explicit project-owner approval.
- Enhancement sequence: D01 performance, D02 discovery, D02.1 layout/integrity, D02.2 integration, D02.3 native Windows preview. Preserve working Facebook and Instagram functionality; distinguish preview, implemented, automated-test verified, Windows-runtime verified and user-accepted.
- Read CONTRIBUTING.md, SECURITY.md, CLAUDE.md and applicable .claude/rules before modifying source. Preserve AGPL licensing and attribution; use synthetic fixtures only. Never commit private archives, messages, media, cookies, tokens, database files or logs.
- Keep the production identifier com.demetafy.app and preview identifier com.demetafy.discovery separate. Back up data before migrations; never copy or write production archive data during development. No schema or source-file mutations without explicit approval.
- Maintain docs/development/STATUS.md and REQUIREMENTS.md, and test evidence in each change. Record any limitations, regressions, decisions and unresolved issues. Provide the owner with PDF and editable DOCX discussion/release records and CRLF Windows text release notes.
- Use the existing lockfiles; avoid unrelated dependency, schema or version changes. Run typecheck, unit tests, lint, frontend build, Rust tests and Windows acceptance as available. Never portray a partial check as a complete release test.
- Development builds using the discovery config must verify the isolated index path before importing synthetic archives. Native builds require a trusted verified yt-dlp sidecar; no unpinned download or release publication.

- D02.5: every database-changing upgrade must increment the schema version and go through the pre-migration backup gate. Do not bypass startup initialization or automatically overwrite/restore a live index. Preserve configuration backup/export coverage when adding settings.
- D02.6: never restore while the operational index state is initialized; require explicit recovery-mode confirmation, matching app/schema, verified safety snapshot. Preserve exclusive instance guard and no automated deletion. Post exports must escape untrusted text, neutralize CSV formulas, be local-only and never overwrite files. Media validation must distinguish first-frame decode from full-file integrity.
