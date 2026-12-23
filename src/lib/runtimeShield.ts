/**
 * RENZU Client Runtime Inspection & Console Protection
 *
 * Masks console output into opaque hashes, discourages casual DevTools inspection
 * shortcuts, and scrubs global React DevTools hooks while keeping normal user
 * interaction (inputs, textareas, copy buttons, accessibility) fully functional.
 */

let shieldInitialized = false;

function hashSignature(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x6b8b4567;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `0x${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}

export function initRenzuRuntimeShield(): void {
  if (shieldInitialized || typeof window === 'undefined') return;
  shieldInitialized = true;

  const isProd = import.meta.env.PROD;

  // 1. Scrub React DevTools global hook in production so component state/props cannot be dumped
  if (isProd) {
    try {
      const hookKey = '__REACT_DEVTOOLS_GLOBAL_HOOK__';
      const hook = (window as unknown as Record<string, any>)[hookKey];
      if (hook && typeof hook === 'object') {
        for (const key of Object.keys(hook)) {
          if (key === 'renderers' && hook.renderers && typeof hook.renderers.clear === 'function') {
            hook.renderers.clear();
          } else if (typeof hook[key] === 'function') {
            hook[key] = () => undefined;
          }
        }
      }
    } catch {
      // Ignore immutable host environments
    }
  }

  // 2. Harden browser console output so arbitrary logs never expose readable app internals
  try {
    const nativeLog = console.log.bind(console);
    const bootSig = hashSignature(`renzu-guard-${Date.now()}`);
    if (isProd) {
      try {
        console.clear();
      } catch {
        // Ignore
      }
    }
    nativeLog(
      `%cRENZU SECURITY%c ${bootSig}`,
      'background:#FF2020;color:#fff;font-weight:800;padding:3px 8px;border-radius:4px;letter-spacing:0.14em;',
      'color:#71717a;font-family:monospace;font-size:11px;'
    );

    const maskedConsole = (...args: unknown[]) => {
      if (!isProd) {
        // Keep critical React error diagnostics minimally masked as hashed trace only in prod;
        // silence routine object dumps everywhere.
        const sig = hashSignature(String(args.length) + String(Date.now()));
        void sig;
      }
    };

    const guardedMethods: Array<keyof Console> = [
      'log',
      'info',
      'debug',
      'warn',
      'table',
      'dir',
      'dirxml',
      'trace',
      'group',
      'groupCollapsed',
    ];

    for (const method of guardedMethods) {
      try {
        Object.defineProperty(console, method, {
          value: maskedConsole,
          writable: false,
          configurable: false,
        });
      } catch {
        try {
          (console as unknown as Record<string, unknown>)[method] = maskedConsole;
        } catch {
          // Ignore locked console hosts
        }
      }
    }

    if (isProd) {
      const hashedError = (...args: unknown[]) => {
        const sig = hashSignature(args.map((a) => typeof a).join('|') + Date.now());
        nativeLog(`%c[RZ-${sig}]`, 'color:#52525b;font-family:monospace;font-size:10px;');
      };
      try {
        Object.defineProperty(console, 'error', {
          value: hashedError,
          writable: false,
          configurable: false,
        });
      } catch {
        // Ignore
      }
    }
  } catch {
    // Ignore locked console environments
  }

  // 3. Discourage DevTools keyboard shortcuts & casual right-click inspection outside editable controls
  window.addEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      const isInspectCombo =
        e.key === 'F12' ||
        (ctrlOrMeta && e.shiftKey && (key === 'i' || key === 'j' || key === 'c')) ||
        (ctrlOrMeta && key === 'u') ||
        (e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'u'));

      if (isInspectCombo) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    { capture: true }
  );

  window.addEventListener(
    'contextmenu',
    (e: MouseEvent) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
    },
    { capture: true }
  );
}
