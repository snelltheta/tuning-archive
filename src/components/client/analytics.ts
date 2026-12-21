// Cookie-free event counting. Sends to GoatCounter or Plausible when one is set up in
// site.config.ts (the page then loads that counter's script); otherwise does nothing
// except fire a `ta-event` DOM event, which tests listen for.

export type EventName = 'play' | 'key' | 'link_follow' | 'download' | 'midi_on' | 'search' | 'app_click' | 'app_signup';

declare global {
  interface Window {
    goatcounter?: { count: (o: { path: string; title?: string; event?: boolean }) => void };
    plausible?: (name: string, o?: { props?: Record<string, string> }) => void;
  }
}

export function pageContext(): { page: string; family: string } {
  return { page: document.body.dataset.page ?? location.pathname, family: document.body.dataset.family ?? '' };
}

export function track(name: EventName, props: Record<string, string | number> = {}) {
  const p: Record<string, string> = {};
  for (const [k, v] of Object.entries(props)) p[k] = String(v);
  window.dispatchEvent(new CustomEvent('ta-event', { detail: { name, props: p } }));
  try {
    if (window.plausible) window.plausible(name, { props: p });
    else if (window.goatcounter?.count) {
      const detail = Object.entries(p)
        .map(([k, v]) => `${k}=${v}`)
        .join('&');
      window.goatcounter.count({ path: `${name}${detail ? '?' + detail : ''}`, title: name, event: true });
    }
  } catch {
    /* never let counting break the page */
  }
}
