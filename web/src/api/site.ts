// What the site is called, where it is, and which build it is.

/** The name may change (Miles, 22 Dec 2026), so it is written here once. */
export const SITE_NAME = 'On Air';

/** What the public site says when its server does not answer. The Mac has its own words. */
export const UNREACHABLE = `Could not reach ${SITE_NAME}.`;
/** The Mac's own words for the same. */
export const UNREACHABLE_HOUSE = 'Dashboard server not reachable.';

/** The site's own address, as the browser has it: it is never typed into the code. */
export const siteAddress = (): string => `${window.location.origin}/`;

/** A build for the public site (web/README.md, "The lock"). The Mac's build is not one. */
export const hostedBuild = (): boolean => import.meta.env.VITE_ONAIR_HOSTED === '1';
