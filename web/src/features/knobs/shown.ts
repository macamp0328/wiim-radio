/**
 * THE SWITCH. The two knobs are on the Mac's page only, so that Miles can try them at home on his
 * phone and correct the places first (#275). To put them on the public site too, make this `true` for
 * both.
 */
export const knobsShown = (publicSite: boolean): boolean => !publicSite;
