# Account-preserving authentication and 150 MB file lifecycle

## Product decision

Preserve the existing user-facing capabilities. Do not disable or silently remove:
- User registration and sign-in
- User dashboard and account settings
- Conversion history
- Saved presets
- User API keys and webhook settings
- Administrator dashboard and user-management capabilities

The intended authentication provider is Supabase Auth, with exactly two sign-in methods:
1. Email + password (with email verification)
2. Google OAuth (Gmail / Google account)

Do not add social providers beyond Google or other login methods unless the product owner explicitly asks.

## Authentication migration and compatibility

- The current application uses Firebase Authentication, Firebase/Firestore features, and a separate local server-side account/session store. Supabase Auth is not yet integrated into the application.
- Migrate in stages. Keep the existing Firebase login path available until Supabase sign-in, dashboard access, saved features, and account recovery have passed Preview testing.
- Do not delete Firebase users, Firestore documents, local auth data, or existing account records as part of the migration.
- Do not assume Firebase UIDs equal Supabase Auth user IDs. Build an explicit, verified account-link/migration path before moving user-owned records.
- Verify Supabase access tokens server-side on every protected API request. Do not trust client-supplied role, emailVerified, or user_metadata for authorization.
- Use the verified Supabase user ID as the owner key for new user-owned records.
- Administrator access must be granted by a server-controlled allowlist / trusted authorization source, never by user-editable metadata.
- Replace admin credentials and sessions stored in Vercel local temp files or process memory with Supabase Auth-backed identity and server-side authorization. Do not expose an admin setup/claim flow to anonymous visitors.
- Keep service-role credentials server-only. The browser may use only the Supabase publishable key.

## User data and privacy

- Keep the minimum account data required for existing functionality: verified account identity, profile preferences, saved presets, API-key metadata, webhook configuration, and conversion history.
- Store user-owned records in Supabase tables with Row Level Security enabled and strict ownership policies based on `auth.uid()`.
- Never allow users to assign themselves administrator privileges or change their own role.
- Do not store uploaded source bytes or generated output bytes in Supabase database tables.
- Do not persist file contents, previews, or file-derived content.
- Keep conversion history only as required by the existing dashboard feature; avoid collecting unrelated identifiers or expanding analytics.
- Never log passwords, access/refresh tokens, authorization headers, signed URLs, file contents, or full request bodies.
- Do not make user records publicly readable.

## 150 MB upload and conversion design

- Preserve the advertised 150 MB per-file limit.
- Browser-to-private-Vercel-Blob direct upload is required; do not route 150 MB request bodies through a Vercel Function.
- Authorize each upload server-side, bind it to a cryptographically random opaque job ID, enforce size/type limits, and use private access.
- Use resumable/multipart uploads for files over 100 MB.
- Verify upload completion and ownership of the opaque job token before conversion.
- Keep source and output objects private; never publish public Blob URLs.
- Delete source and output objects after successful download, cancellation, failure, or a short hard TTL. Add scheduled orphan cleanup as a backstop.
- Never lower the 150 MB limit to work around Vercel's request-body limit.

## Processing and reliability

- Do not assume Vercel Function local disk or in-memory Maps are shared across instances.
- Do not rely on local filesystem job records or in-memory admin sessions for cross-instance status, authorization, or download.
- Long-running conversion execution must use an explicitly supported execution/queue design and be tested against the active Vercel plan and runtime limits before rollout.
- Keep existing conversion formats and API contracts compatible during migration.
- Preserve static assets and public SEO pages; do not change crawler HTML behavior without separate verification.
- Add per-job resource limits, concurrency controls, abuse protection, bounded retries, and deterministic cleanup.
- Never run production stress tests.

## Supabase project status

- Project: `iieskronemynwijjqluz` (EU West 2).
- The public schema currently has no application tables or migrations.
- Do not create tables until the account data model and RLS policies are reviewed and tested.
- The database linter currently reports that `public.rls_auto_enable()` is executable by anonymous and authenticated roles. Investigate and remediate this separately before exposing application tables; do not invoke or depend on that function.
- Configure the Supabase Auth Site URL and exact redirect URLs for production and Preview environments.
- Google OAuth requires a Google OAuth client ID and secret configured in the Supabase Auth provider settings. Never commit or expose the client secret.

## Rollout gates

1. Implement authentication and account storage on an isolated branch; preserve existing Firebase compatibility during migration.
2. Configure email/password and Google OAuth in Supabase; test confirmation, login, logout, refresh, password reset, and redirect allowlists.
3. Verify existing accounts can be linked/migrated without losing history, presets, API keys, or webhooks.
4. Verify every user-owned table has RLS and negative cross-user access tests.
5. Verify admin authorization survives cold starts and separate Vercel instances, with no anonymous setup path.
6. Verify 150 MB direct upload, multipart resume, private object access, conversion, download, and deletion.
7. Verify cleanup after success, failure, timeout, cancellation, and abandoned uploads.
8. Verify job status and download across separate function instances.
9. Run build, typecheck, unit, integration, and security checks.
10. Promote to production only after all gates pass and rollback is ready.
