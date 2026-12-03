# V63 CLEAN CORE PRO — migration

The production build consumes only `clean-core/server.mjs`, `clean-core/catalog.mjs` and `clean-core/public/` plus existing runtime dependencies and catalog images. It does not execute upgrade scripts. The old scripts remain in version control for provenance and recovery; the one-time migration recipe is `migration/Dockerfile.v62`.

The V62 baseline passed the full isolated transaction and browser regression suite. During migration the V52-derived design, V61 order actions, V62 finance and authentication controls remain intact; duplicate main navigation items are removed. The migration externalizes admin scripts into named same-origin source files in their original execution order, with a restricted static allowlist and CSP hashes updated accordingly. Source manifests are migration fingerprints, not runtime configuration. New source changes should be made in clean-core, not in the archived upgrade chain.

No production secrets, SQLite volume, user records, orders, receipt files or backup data are copied. All application acceptance tests use isolated synthetic data. Existing environment variable names, /data, database schema, API paths and public paths remain unchanged. Production deployment must not be performed until clean-core is committed and the exact committed source passes the regression suite. There is no database reset or migration to a different hosting service.

This is an incremental consolidation of tested behavior, not a from-scratch rewrite of all transaction engines. Internal version-prefixed identifiers are retained intentionally for compatibility. Further module-specific redesigns can be made in the consolidated files without adding new runtime upgrade scripts.
