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

## Component guides

[feedback components](https://github.com/palmui/palmui.github.io/blob/main/docs/components/feedback-components.md) · [timeline](https://github.com/palmui/palmui.github.io/blob/main/docs/components/timeline.md) · [poll](https://github.com/palmui/palmui.github.io/blob/main/docs/components/poll.md) · [notifications](https://github.com/palmui/palmui.github.io/blob/main/docs/components/notifications.md). [Vue adapter](https://github.com/palmui/vue/tree/main/packages/feedback). The gallery uses pinned dependencies; its examples are not a complete reference for every source revision.

MIT — [license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md).
