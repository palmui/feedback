# Palm UI Feedback

Framework-independent helpers for tour indexing and spotlight placement, consent policy normalization and versioned persistence, setup checklist progress, timeline date grouping, notification counts and route progress. `createRouteProgressController()` constructs an SSR-safe snapshot and starts timing only after `connect()`. Call `destroy()` to cancel work. `configure()` applies external state; `start()` and `finish()` manage activation. The scheduler is injectable for deterministic testing.

Consent helpers do not access storage or write cookies. The application owns policy, persistence and actual consent enforcement. Timeline grouping uses the requested IANA time zone, preserves encounter order and treats invalid dates as undated. The model accepts platform Intl data and does not ship its own database.

Import @palmui/tokens/palm.css and @palmui/styles/index.css before @palmui/feedback/styles.css. DOM and Vue rendering adapters are a separate layer.

### Native DOM adapters

`mountRouteProgress(host, options)`, `mountNotificationBell(host, options)` and `mountCommentSubscriptionButton(host, options)` append their own elements and return an idempotent `destroy()` method. Use `update(partialOptions)` to change options without remounting. Route progress also exposes `start()`, `finish()`, and `getSnapshot()`. A notification click is emitted through `onClick`; subscription user activation updates `subscribed` and calls `onChange`. Programmatic updates do not emit user events. Import the shared styles as above; no Vue runtime is required.
