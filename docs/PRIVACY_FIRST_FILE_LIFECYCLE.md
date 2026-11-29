# Privacy-first conversion and 150 MB scalability plan

## Non-negotiable privacy rules

- Do not create or use database tables for customer accounts, email addresses, IP addresses, filenames, uploaded bytes, output bytes, conversion history, presets, webhooks, or user analytics.
- Do not persist uploaded or converted file contents in Supabase or another database.
- Uploaded source and generated output files may exist only as private, short-lived processing artifacts. They must be deleted on success, failure, cancellation, and expiry.
- Do not log request bodies, file names, signed URLs, authorization tokens, or file contents.
- No persistent user profile, conversion history, or file history is part of this architecture.
- If temporary job coordination metadata is required for distributed execution, keep only opaque random job identifiers, state, and expiry in a TTL-only ephemeral store; never include identity, filename, IP, file bytes, or content-derived values. If no suitable TTL store is configured, fail closed rather than silently persisting user data elsewhere.

## 150 MB upload design

- Preserve the advertised 150 MB per-file limit.
- Browser-to-private-Vercel-Blob direct upload is required; do not route 150 MB request bodies through a Vercel Function.
- Authorize each upload token server-side, bind it to an opaque random job ID, enforce size/type limits, and use private access.
- Use resumable/multipart uploads for files over 100 MB.
- Verify upload completion and ownership of the opaque job token before conversion.
- Keep source and output objects private; never publish public Blob URLs.
- Delete both source and output objects after successful download, cancellation, failure, or a short hard TTL. Add a scheduled orphan cleanup as a backstop.
- Never lower the 150 MB limit to work around Vercel's request-body limit.

## Processing and reliability

- Do not assume Vercel Function local disk or in-memory Maps are shared across instances.
- Do not rely on local filesystem job records for cross-instance status/download.
- Long-running conversion execution must use an explicitly supported execution/queue design and be tested against the active Vercel plan and runtime limits before rollout.
- Keep the existing conversion formats and API contracts compatible during migration.
- Preserve static assets and public SEO pages; do not change crawler HTML behavior without separate verification.
- Add per-job resource limits, concurrency controls, abuse protection, bounded retries, and deterministic cleanup.
- Never run production stress tests.

## Database decision

The connected Supabase project is intentionally left without tables or customer data. It is not needed for this no-persistent-user-data design. Do not add migrations or schemas unless the product owner explicitly changes this privacy requirement.

## Rollout gates

1. Implement behind a feature flag or isolated route; preserve the current path until Preview tests pass.
2. Verify 150 MB direct upload, multipart resume, private object access, conversion, download, and deletion.
3. Verify cleanup after success, failure, timeout, cancellation, and abandoned uploads.
4. Verify job status and download across separate function instances.
5. Verify no customer data appears in Supabase, logs, analytics, or persistent storage.
6. Run build, typecheck, unit, integration, and security checks.
7. Promote to production only after all gates pass and rollback is ready.
