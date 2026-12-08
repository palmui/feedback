import { createRouteProgressController, type RouteProgressOptions, type RouteProgressController } from './route-progress.js';
import { notificationCount } from './model.js';
import { feedbackAttribute as attr, feedbackStyle as style } from './dom-helpers.js';

export type NativeFeedbackTone = 'white' | 'accent' | 'blue' | 'green' | 'yellow' | 'red';
export type NativeFeedbackSize = 'sm' | 'md' | 'lg';

function element<K extends keyof HTMLElementTagNameMap>(document: Document, tag: K, className: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}
function svg(document: Document, className: string, paths: readonly string[], width = '1.5', size?: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const node = document.createElementNS(ns, 'svg');
  node.setAttribute('class', className);
  node.setAttribute('viewBox', '0 0 24 24');
  node.setAttribute('fill', 'none');
  node.setAttribute('stroke', 'currentColor');
  node.setAttribute('stroke-width', width);
  node.setAttribute('stroke-linecap', 'round');
  node.setAttribute('stroke-linejoin', 'round');
  node.setAttribute('aria-hidden', 'true');
  if (size !== undefined) { node.setAttribute('width', String(size)); node.setAttribute('height', String(size)); }
  for (const data of paths) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', data);
    node.append(path);
  }
  return node;
}
function iconButton(document: Document, className: string) {
  const button = element(document, 'button', className);
  button.type = 'button';
  const content = element(document, 'span', 'palm-ui-button__content');
  const icon = element(document, 'span', 'palm-ui-button__icon');
  icon.setAttribute('aria-hidden', 'true');
  content.append(icon);
  button.append(content);
  return { button, icon };
}
function flag(node: Element, attribute: string, value: boolean) {
  if (value) node.setAttribute(attribute, 'true'); else node.removeAttribute(attribute);
}

export interface NativeRouteProgressOptions extends RouteProgressOptions {
  label?: string | undefined;
  tone?: NativeFeedbackTone | 'current' | undefined;
  position?: 'fixed' | 'inline' | undefined;
}
export interface NativeRouteProgressBinding {
  readonly element: HTMLDivElement;
  getSnapshot: RouteProgressController['getSnapshot'];
  update(options: Partial<NativeRouteProgressOptions>): void;
  start(): void;
  finish(): void;
  destroy(): void;
}
/** Append one owned progress indicator; the host and its other children are preserved. */
export function mountRouteProgress(host: HTMLElement, initial: NativeRouteProgressOptions = {}): NativeRouteProgressBinding {
  const document = host.ownerDocument;
  const root = element(document, 'div', 'palm-ui-route-progress');
  const progress = element(document, 'div', 'palm-ui-progress');
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-valuemin', '0');
  progress.setAttribute('aria-valuemax', '100');
  progress.dataset.variant = 'bar';
  progress.dataset.size = 'sm';
  const track = element(document, 'div', 'palm-ui-progress__track');
  track.setAttribute('aria-hidden', 'true');
  track.append(element(document, 'span', 'palm-ui-progress__fill'));
  progress.append(track);
  let options = { ...initial }, disposed = false;
  const controller = createRouteProgressController(initial);
  function render() {
    const state = controller.getSnapshot();
    attr(root,'data-position',options.position ?? 'fixed');
    attr(progress,'data-tone',options.tone ?? 'accent');
    attr(progress,'aria-label',options.label ?? 'Загрузка страницы');
    attr(progress,'aria-valuenow',String(state.value));
    style(progress,'--palm-ui-progress-value',String(state.value / 100));
    if (state.shown) {
      if (progress.parentNode !== root) root.append(progress);
    } else progress.remove();
  }
  const unsubscribe = controller.subscribe(render);
  render();
  host.append(root);
  controller.connect();
  return {
    element: root, getSnapshot: controller.getSnapshot,
    update(next) {
      if (disposed) return;
      options = { ...options, ...next };
      controller.configure(next);
      render();
    },
    start() { if (!disposed) controller.start(); },
    finish() { if (!disposed) controller.finish(); },
    destroy() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      controller.destroy();
      root.remove();
    },
  };
}

export interface NativeNotificationBellOptions {
  count?: number | undefined;
  max?: number | undefined;
  size?: NativeFeedbackSize | undefined;
  tone?: NativeFeedbackTone | undefined;
  disabled?: boolean | undefined;
  animate?: boolean | undefined;
  label?: string | undefined;
  unreadLabel?: string | undefined;
  onClick?: ((event: MouseEvent) => void) | undefined;
}
export interface NativeNotificationBellBinding {
  readonly element: HTMLButtonElement;
  update(options: Partial<NativeNotificationBellOptions>): void;
  destroy(): void;
}
const ringDuration = 1000;
/** The count is externally owned. Only a user click invokes onClick. */
export function mountNotificationBell(host: HTMLElement, initial: NativeNotificationBellOptions = {}): NativeNotificationBellBinding {
  const document = host.ownerDocument;
  const { button, icon } = iconButton(document, 'palm-ui-button palm-ui-button--secondary palm-ui-button--icon palm-ui-notification-bell');
  button.style.setProperty('--palm-ui-bell-ring-duration', ringDuration + 'ms');
  let options = { ...initial }, disposed = false, ringing = false, previousBadge: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let current = notificationCount(options.count ?? 0, options.max ?? 99);
  function cancelRing() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    ringing = false;
    previousBadge = undefined;
  }
  function attributes() {
    button.disabled = Boolean(options.disabled);
    button.classList.toggle('palm-ui-button--sm', options.size === 'sm');
    button.classList.toggle('palm-ui-button--lg', options.size === 'lg');
    button.setAttribute('aria-label', (options.label ?? 'Уведомления') + ', ' + (options.unreadLabel ?? 'непрочитанных') + ': ' + current.unread);
  }
  function render() {
    const tone = options.tone ?? 'red';
    const glyph = element(document, 'span', 'palm-ui-notification-bell__glyph');
    flag(glyph, 'data-ring', ringing);
    const body = svg(document, 'palm-ui-notification-bell__body', [
      'M18 8a6 6 0 0 0-12 0c0 5-1.5 6.5-3 8a.6.6 0 0 0 .4 1h17.2a.6.6 0 0 0 .4-1c-1.5-1.5-3-3-3-8Z',
      'M10 21a2.2 2 0 0 0 4 0',
    ]);
    body.lastElementChild?.setAttribute('class', 'palm-ui-notification-bell__clapper');
    glyph.append(body);
    if (ringing) glyph.append(svg(document, 'palm-ui-notification-bell__waves palm-ui-tone--' + tone, [
      'M3.2 4C1.8 5.4 1.1 7.1 1 9', 'M20.8 4c1.4 1.4 2.1 3.1 2.2 5',
    ]));
    icon.replaceChildren(glyph);
    if (current.unread) {
      const count = element(document, 'span', 'palm-ui-notification-bell__count palm-ui-tone--' + tone);
      count.setAttribute('aria-hidden', 'true');
      flag(count, 'data-ring', ringing);
      const reel = element(document, 'span', 'palm-ui-notification-bell__reel');
      flag(reel, 'data-rolling', previousBadge !== undefined);
      if (previousBadge !== undefined) {
        const previous = element(document, 'span', 'palm-ui-notification-bell__digit palm-ui-notification-bell__digit--previous');
        previous.textContent = previousBadge;
        reel.append(previous);
      }
      const digit = element(document, 'span', 'palm-ui-notification-bell__digit');
      digit.textContent = current.badge;
      reel.append(digit);
      count.append(reel);
      icon.append(count);
    }
  }
  function click(event: MouseEvent) {
    if (!disposed && !button.matches(':disabled')) options.onClick?.(event);
  }
  button.addEventListener('click', click);
  attributes(); render(); host.append(button);
  return {
    element: button,
    update(next) {
      if (disposed) return;
      const before = current, previousOptions = options;
      options = { ...options, ...next };
      current = notificationCount(options.count ?? 0, options.max ?? 99);
      const changed = current.unread !== before.unread;
      const motionChanged = (options.animate ?? true) !== (previousOptions.animate ?? true);
      if (changed || motionChanged) {
        cancelRing();
        if ((options.animate ?? true) && current.unread > before.unread) {
          ringing = true;
          const previous = notificationCount(before.unread, current.limit).badge;
          if (before.unread > 0 && previous !== current.badge) previousBadge = previous;
          timer = setTimeout(() => { cancelRing(); if (!disposed) render(); }, ringDuration);
        }
      }
      attributes();
      if (changed || motionChanged || current.badge !== before.badge || options.tone !== previousOptions.tone) render();
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      cancelRing();
      button.removeEventListener('click', click);
      button.remove();
    },
  };
}

export interface NativeCommentSubscriptionOptions {
  subscribed?: boolean | undefined;
  pending?: boolean | undefined;
  disabled?: boolean | undefined;
  animate?: boolean | undefined;
  label?: string | undefined;
  onChange?: ((subscribed: boolean) => void) | undefined;
}
export interface NativeCommentSubscriptionBinding {
  readonly element: HTMLButtonElement;
  readonly subscribed: boolean;
  update(options: Partial<NativeCommentSubscriptionOptions>): void;
  destroy(): void;
}
/** Native button semantics; update is silent, user activation emits once. */
export function mountCommentSubscriptionButton(host: HTMLElement, initial: NativeCommentSubscriptionOptions = {}): NativeCommentSubscriptionBinding {
  const document = host.ownerDocument;
  const { button, icon } = iconButton(document, 'palm-ui-button palm-ui-button--ghost palm-ui-button--icon palm-ui-comment-subscription');
  button.dataset.effect = 'scale-fill';
  let options = { ...initial }, disposed = false;
  let subscribed = Boolean(options.subscribed);
  let glyph: SVGSVGElement | undefined;
  function attributes() {
    button.disabled = Boolean(options.disabled || options.pending);
    button.setAttribute('aria-label', options.label ?? 'Подписка на комментарии');
    button.setAttribute('aria-pressed', String(subscribed));
    flag(button, 'aria-busy', Boolean(options.pending));
  }
  function end(event: Event) { if (event.target === glyph) glyph?.removeAttribute('data-ringing'); }
  function render(ring: boolean) {
    glyph?.removeEventListener('animationend', end);
    // Tabler Icons v3.51.0, MIT; see THIRD_PARTY_NOTICES.md.
    glyph = svg(document, 'palm-ui-comment-subscription__icon', [
      'M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6',
      'M9 17v1a3 3 0 0 0 6 0v-1',
    ], '2', 24);
    flag(glyph, 'data-ringing', ring);
    glyph.addEventListener('animationend', end);
    icon.replaceChildren(glyph);
  }
  function motion() {
    return (options.animate ?? true) && !document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }
  function click() {
    if (disposed || button.matches(':disabled')) return;
    subscribed = !subscribed;
    options = { ...options, subscribed };
    attributes(); render(motion());
    options.onChange?.(subscribed);
  }
  button.addEventListener('click', click);
  attributes(); render(false); host.append(button);
  return {
    element: button,
    get subscribed() { return subscribed; },
    update(next) {
      if (disposed) return;
      const before = subscribed, animated = options.animate ?? true;
      options = { ...options, ...next };
      subscribed = Boolean(options.subscribed);
      attributes();
      if (before !== subscribed) render(motion());
      else if (animated !== (options.animate ?? true) && !motion()) glyph?.removeAttribute('data-ringing');
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      button.removeEventListener('click', click);
      glyph?.removeEventListener('animationend', end);
      button.remove();
    },
  };
}
