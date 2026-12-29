/**
 * THE SWITCH. Evening the stations out (#247) is kept to the Mac's page, like the two knobs
 * (`features/knobs/shown.ts`), until Miles has listened and says so. To put it on the public site
 * too, make this `true` for both.
 */
export const evened = (publicSite: boolean): boolean => !publicSite;
