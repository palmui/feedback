# Palm UI Feedback

Framework-independent helpers for tour indexing and spotlight placement, consent policy normalization and versioned persistence, setup checklist progress, timeline date grouping, notification counts and route progress. `createRouteProgressController()` constructs an SSR-safe snapshot and starts timing only after `connect()`. Call `destroy()` to cancel work. `configure()` applies external state; `start()` and `finish()` manage activation. The scheduler is injectable for deterministic testing.

Consent helpers do not access storage or write cookies. The application owns policy, persistence and actual consent enforcement. Timeline grouping uses the requested IANA time zone, preserves encounter order and treats invalid dates as undated. The model accepts platform Intl data and does not ship its own database.

Import @palmui/tokens/palm.css and @palmui/styles/index.css before @palmui/feedback/styles.css. DOM and Vue rendering adapters are a separate layer.

### Native DOM adapters

`mountRouteProgress(host, options)`, `mountNotificationBell(host, options)` and `mountCommentSubscriptionButton(host, options)` append their own elements and return an idempotent `destroy()` method. Use `update(partialOptions)` to change options without remounting. Route progress also exposes `start()`, `finish()`, and `getSnapshot()`. A notification click is emitted through `onClick`; subscription user activation updates `subscribed` and calls `onChange`. Programmatic updates do not emit user events. Import the shared styles as above; no Vue runtime is required.

`mountTimeline(host, options)` renders the shared timeline model as semantic lists, with sticky days, localized time zones, current/status markers, expandable details, optional loading and load-more. Rows are keyed by unique IDs and reused during expansion, reorder and grouping changes. `expandedKeys` or `defaultExpandedKeys` initializes expansion; `controlledExpanded` proposes changes through `onExpandedChange` until the owner commits via `setExpandedKeys`. Optional render callbacks return plain text or fresh detached DOM nodes from the supplied document. `update`, `getSnapshot`, `subscribe`, `focus`, and `destroy` provide lifecycle. Use immutable item objects when changing content.

### Poll

`calculatePollResults(options, selected)` uses exact integer totals and largest-remainder allocation, so nonempty result percentages sum to 100. `totalExact` is a bigint, while `total` retains the numeric compatibility contract. `mountPoll(host, options)` supports controlled and uncontrolled selection, pending/disabled gates, safe node or text render callbacks, and focus transfer between voting and results. The application owns the vote counts; no network or persistence is performed. Import `@palmui/feedback/poll.css` or the aggregate styles.

`mountSetupChecklist(host, options)` renders card, inline or floating setup tasks with shared required/optional progress, expandable descriptions, action buttons/links, keyboard navigation, collapse and dismissal. Completed and dismissed values can be controlled independently; user proposals use callbacks and external updates remain silent. In controlled mode adopt completion synchronously during `onCompletedChange` to emit the completion event. `getSnapshot`, `subscribe`, `setCompleted`, `setDismissed`, `open`, `close`, `update`, `focus`, and `destroy` provide lifecycle. Unique task IDs are required, item objects are immutable by contract, and unsafe action URL schemes are not installed as links. Render custom icons as fresh detached nodes.
