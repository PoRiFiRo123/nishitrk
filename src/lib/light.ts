export type Light = 'morning' | 'day' | 'gold' | 'evening' | 'night';

/** The light in the room at a given minute of the day in Bengaluru. Import-free: see hero-view.ts. */
export function lightAt(minute: number): Light {
  return minute < 345 || minute >= 1335
    ? 'night'
    : minute < 600
      ? 'morning'
      : minute < 975
        ? 'day'
        : minute < 1075
          ? 'gold'
          : 'evening';
}

/** Minutes since midnight in Bengaluru. */
export function minuteInBengaluru(): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(new Date())
    .split(':');
  return (Number(h) % 24) * 60 + Number(m);
}
