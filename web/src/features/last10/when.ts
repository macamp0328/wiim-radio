/** What the margin beside a line says: the time, and the day when it was not today. */
export interface MarginTime {
  /** Empty today, "Sat" within the last six days, else "Dec 5". */
  day: string;
  /** "4:31", in the phone's own way but without AM or PM: the margin is narrow. */
  time: string;
}

export function marginTime(seconds: number, now: Date, locale?: string): MarginTime {
  const d = new Date(seconds * 1000);
  const time = new Intl.DateTimeFormat(locale ?? [], { hour: 'numeric', minute: '2-digit' })
    .formatToParts(d)
    .filter((part) => part.type !== 'dayPeriod')
    .map((part) => part.value)
    .join('')
    .trim();
  if (d.toDateString() === now.toDateString()) return { day: '', time };
  const age = now.getTime() - d.getTime();
  const lately = age >= 0 && age < 6 * 24 * 60 * 60 * 1000;
  const day = d.toLocaleDateString(
    locale ?? [],
    lately ? { weekday: 'short' } : { month: 'short', day: 'numeric' },
  );
  return { day, time };
}
