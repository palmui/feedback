/** Structural adapter for the independent Notifys engine. */
export type PalmNotificationTone = 'simple' | 'success' | 'info' | 'warning' | 'error';
export interface PalmNotificationOptions {
  message: string;
  classes?: string;
  allowHtml?: boolean;
}
export interface PalmNotifierEngine {
  simple(options: PalmNotificationOptions): unknown;
  success(options: PalmNotificationOptions): unknown;
  info(options: PalmNotificationOptions): unknown;
  warning(options: PalmNotificationOptions): unknown;
  error(options: PalmNotificationOptions): unknown;
  removeAll(): void;
  destroy(): void;
}
const owned = new WeakSet<PalmNotifierEngine>();
/** Adopts the notifier instance and owns its queue and lifetime. */
export function createPalmNotifier<N extends PalmNotifierEngine>(instance: N) {
  if (owned.has(instance)) throw new Error('Notifier is already owned');
  owned.add(instance);
  let active = true;
  function assertActive() {
    if (!active) throw new Error('Notifier is destroyed');
  }
  return {
    instance,
    show<T extends PalmNotificationTone, O extends PalmNotificationOptions>(tone: T, options: O): ReturnType<N[T]> {
      assertActive();
      switch (tone) {
        case 'simple': case 'success': case 'info': case 'warning': case 'error': break;
        default: throw new TypeError('Unknown notification tone');
      }
      const classes = [...new Set(['palm-ui-notification', ...(options.classes ?? '').split(/\s+/).filter(Boolean)])].join(' ');
      // This adapter deliberately accepts text only. Trusted HTML is available through the engine itself.
      return instance[tone]({ ...options, classes, allowHtml: false }) as ReturnType<N[T]>;
    },
    removeAll() {
      assertActive();
      instance.removeAll();
    },
    destroy() {
      if (!active) return;
      active = false;
      instance.destroy();
    },
  };
}
