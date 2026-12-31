import { useEffect, useState } from 'react';
import { useLoaded } from '../components/useLoaded';
import { loadHolidays, localDate, nextHoliday } from '../data/almanac';
import { closed } from '../atlas/format';
import { usePanel } from './context';

export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
export const clock = (tz: string, now: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(now);

/** "East Jerusalem / Ramallah (admin.)" → "Ramallah". Where no town is the capital, the time zone names one: "Antarctica/McMurdo" → "McMurdo". */
export function townOfTime(capital: string, tz: string) {
  if (!capital || capital.startsWith('None')) return tz.split('/').at(-1)!.replaceAll('_', ' ');
  const towns = capital.split(' / ');
  return (towns.find(t => /\((admin|de facto)/.test(t)) ?? towns[0]).replace(/ \(.*\)$/, '');
}

/** The time in the capital and the next public holiday. */
export function LocalTime() {
  const { country, almanac, still } = usePanel();
  const now = useNow(), holidays = useLoaded(loadHolidays), tz = almanac?.[country.iso2]?.tz;
  if (!tz || /uninhabited|no permanent/i.test(country.capital ?? '')) return null;
  if (still) return <p className="soft">{'\u00a0'}</p>; // keeps the space of the line
  const holiday = nextHoliday(holidays?.[country.iso2], localDate(tz, now));
  const day = holiday && new Date(holiday.date).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long' });
  return <p className="soft">{closed(`${clock(tz, now)} in ${townOfTime(country.capital, tz)}`)}{holiday && ` ${holiday.today ? 'Public holiday today' : `Next public holiday: ${day}`}, ${holiday.name.replaceAll("'", '’')}.`}</p>;
}
