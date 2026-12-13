import { PORTFOLIO } from '../world/catalog.ts';

/** The public case-study page for a Work Street building. */
export function workHref(slug: string): string {
  return `${PORTFOLIO}work/${slug}/`;
}
