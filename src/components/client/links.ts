// Sends link_follow when a family, sideways or chord link is followed.
import { track, pageContext } from './analytics';

document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[data-link-type]');
  if (!a) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return;
  track('link_follow', { from: pageContext().page, to: url.pathname, type: a.dataset.linkType! });
});
