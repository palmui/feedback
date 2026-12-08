# Palm UI Feedback

Native consent banners, tours, timelines, polls, setup checklists, progress indicators and themed notifications. Provides headless state and presentation helpers for custom renderers.

## Setup

Source-package documentation for 0.1.0; registry availability is not assumed. Obtain compatible source-built archives of core, tokens, styles, feedback; modal for the dialogs subpath; Notifys 2.x for notifications; the [gallery bootstrap](https://github.com/palmui/palmui.github.io/blob/main/scripts/bootstrap.mjs) records the pinned dependency set and packaging order. Install the matching archives in the consumer application. For styled DOM controls, import:

```ts
import '@palmui/tokens/palm.css';
import '@palmui/styles/index.css';
import '@palmui/feedback/styles.css';
```

## Usage

Given a connected `<div id="progress"></div>`:

```ts
import { mountProgress } from '@palmui/feedback';

const progress = mountProgress(document.querySelector<HTMLElement>('#progress')!, {
  value: 30, max: 100, label: 'Upload', showValue: true,
});
progress.update({ value: 75 });
// On teardown: progress.destroy();
```

## API overview

`createRouteProgressController()` constructs an SSR-safe snapshot and starts timing only after `connect()`. Call `destroy()` to cancel work. `configure()` applies external state; `start()` and `finish()` manage activation. The scheduler is injectable for deterministic testing.

Consent helpers do not access storage or write cookies. The application owns policy, persistence and actual consent enforcement. Timeline grouping uses the requested IANA time zone, preserves encounter order and treats invalid dates as undated. The model accepts platform Intl data and does not ship its own database.

### Native DOM adapters

`mountRouteProgress(host, options)`, `mountNotificationBell(host, options)` and `mountCommentSubscriptionButton(host, options)` append their own elements and return an idempotent `destroy()` method. Use `update(partialOptions)` to change options without remounting. Route progress also exposes `start()`, `finish()`, and `getSnapshot()`. A notification click is emitted through `onClick`; subscription user activation updates `subscribed` and calls `onChange`. Programmatic updates do not emit user events. Import the shared styles as above; no Vue runtime is required.

`mountTimeline(host, options)` renders the shared timeline model as semantic lists, with sticky days, localized time zones, current/status markers, expandable details, optional loading and load-more. Rows are keyed by unique IDs and reused during expansion, reorder and grouping changes. `expandedKeys` or `defaultExpandedKeys` initializes expansion; `controlledExpanded` proposes changes through `onExpandedChange` until the owner commits via `setExpandedKeys`. Optional render callbacks return plain text or fresh detached DOM nodes from the supplied document. `update`, `getSnapshot`, `subscribe`, `focus`, and `destroy` provide lifecycle. Use immutable item objects when changing content.

### Poll

`calculatePollResults(options, selected)` uses exact integer totals and largest-remainder allocation, so nonempty result percentages sum to 100. `totalExact` is a bigint, while `total` retains the numeric compatibility contract. `mountPoll(host, options)` supports controlled and uncontrolled selection, pending/disabled gates, safe node or text render callbacks, and focus transfer between voting and results. The application owns the vote counts; no network or persistence is performed. Import `@palmui/feedback/poll.css` or the aggregate styles.

`mountSetupChecklist(host, options)` renders card, inline or floating setup tasks with shared required/optional progress, expandable descriptions, action buttons/links, keyboard navigation, collapse and dismissal. Completed and dismissed values can be controlled independently; user proposals use callbacks and external updates remain silent. In controlled mode adopt completion synchronously during `onCompletedChange` to emit the completion event. `getSnapshot`, `subscribe`, `setCompleted`, `setDismissed`, `open`, `close`, `update`, `focus`, and `destroy` provide lifecycle. Unique task IDs are required, item objects are immutable by contract, and unsafe action URL schemes are not installed as links. Render custom icons as fresh detached nodes.

### Native dialog-based feedback

Import `mountCookieConsent` from `@palmui/feedback/dialogs` and install the optional `@palmui/modal` peer. Include modal and feedback styles after tokens and shared styles. The root entry does not import the modal runtime. Consent preserves required categories, stages settings until Save, handles Escape and focus through the shared Modal, and persists only accepted user decisions when `storageKey` is supplied. Optional `storage` allows injected persistence; failures do not block consent. `selection: null` shows the banner; non-null initial selections take precedence. Uncontrolled instances restore the saved version on mount and storage/version changes; controlled instances use the authoritative external value. Controlled proposals must be acknowledged synchronously using `setSelection` or `openSettings`/`closeSettings`; rejected choices are not persisted. Programmatic updates are silent and do not write storage. `onDecide` signals accepted decisions; applications must enforce the selected categories themselves. No third-party scripts or cookies are installed. Close, destroy and settings changes discard uncommitted drafts.

`mountTour` is available from the same optional dialogs subpath. It uses the common modal controller, tour index and placement helpers. It supports fraction/dots/bar/no progress, previous/next/finish/skip, controlled open and step changes, custom detached content, missing or late-mounted anchors, viewport tracking, optional scroll-to-target, and cleanup. The highlighted element is decorative: the modal background remains inert. `start(index)`, `setOpen`, `setStep` and `update` are authoritative programmatic commands. User requests invoke the controlled callbacks, and finish/skip are emitted only after accepted dismissal. Empty step sets close the tour. No background observer is retained when the tour closes.

Consent persistence is scoped to the policy snapshot at the start of the decision. Reentrant policy replacement cannot write the old decision to the new policy version. Tour observes relevant DOM visibility changes while open and restores focus when a step removes its focused control.

`observeTourPlacement` is a renderer-independent browser observer for the Tour card. It resolves selector/function/element targets, coalesces viewport and relevant DOM mutations in one animation frame, deduplicates geometry snapshots, handles missing or invisible targets, and releases observers on destroy. Unanchored steps install no observers. Importing the helper has no browser side effects.

`progressValue()` normalizes bounds, buffer and segments for all renderers. `createSpinnerController()` owns the cancellable delay and is SSR-safe until `connect()`; changing style options does not restart the delay. `mountProgress()` renders bar, segmented or ring variants; `mountSpinner()` renders ring, sweeping-arc, dots, bars, pulse, orbit and spokes. Both use the shared base styles and expose `update()` and `destroy()`; Spinner also exposes `restart()` and observable visibility. Progress distinguishes indeterminate from zero and exposes its normalized snapshot.

### Notifications

Install the independent [Notifys](https://github.com/Shelamkoff/notifys) 2.x engine separately. The adapter maps notifications to the active Palm theme.

```ts
import { Notifier } from 'notifys';
import 'notifys/style.css';
import '@palmui/feedback/notifications.css';
import { createPalmNotifier } from '@palmui/feedback/notifications';

const notifier = createPalmNotifier(new Notifier('bottom-right'));
notifier.show('success', { message: 'Changes saved', duration: 4000, showProgress: true });
// On teardown: notifier.destroy();
```

The adapter treats notification messages as plain text, including when a caller passes allowHtml. For explicitly trusted HTML, use the underlying engine API instead. The body-level notification portal inherits Palm tokens from the document root. The adapter owns the notifier instance; do not destroy it separately.

## Component guides

[feedback components](https://github.com/palmui/palmui.github.io/blob/main/docs/components/feedback-components.md) · [timeline](https://github.com/palmui/palmui.github.io/blob/main/docs/components/timeline.md) · [poll](https://github.com/palmui/palmui.github.io/blob/main/docs/components/poll.md) · [notifications](https://github.com/palmui/palmui.github.io/blob/main/docs/components/notifications.md). [Vue adapter](https://github.com/palmui/vue/tree/main/packages/feedback). The gallery uses pinned dependencies; its examples are not a complete reference for every source revision.

MIT — [license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md).
