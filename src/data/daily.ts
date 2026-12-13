import { ALL_COUNTRIES } from './countries';
import type { Place } from '../types/country';

export const dailyKey = 'wac_daily';
export interface DailyRecord { date: string; picked: string; streak: number; best: number }

function seeded(text: string) {
  let state = 2166136261;
  for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507);
    state = Math.imul(state ^ (state >>> 13), 3266489909);
    return ((state ^= state >>> 16) >>> 0) / 4294967296;
  };
}

// A greeting that several places share cannot have one right answer.
const count = new Map<string, number>();
for (const { hello } of ALL_COUNTRIES) count.set(hello.native, (count.get(hello.native) ?? 0) + 1);
const unique = ALL_COUNTRIES.filter(place => count.get(place.hello.native) === 1);

/** The question for a date (YYYY-MM-DD). Everyone gets the same one. */
export function dailyRound(date: string) {
  const random = seeded(date);
  const answer = unique[Math.floor(random() * unique.length)];
  const pool = unique.filter(place => place !== answer);
  const nearby = pool.filter(place => place.region === answer.region);
  const options: Place[] = [answer];
  while (options.length < 4) {
    // Two options from the same region make the question a fair test.
    const from = options.length < 3 && nearby.length > 3 ? nearby : pool;
    const next = from[Math.floor(random() * from.length)];
    if (!options.includes(next)) options.push(next);
  }
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return { answer, options };
}

export function readDaily(raw: string | null): DailyRecord | undefined {
  try {
    const record = JSON.parse(raw ?? 'null');
    if (typeof record?.date === 'string' && typeof record.picked === 'string' &&
      Number.isInteger(record.streak) && Number.isInteger(record.best)) return record;
  } catch { /* Ignore malformed local data. */ }
}

/** The record after an answer. A streak continues only from the day before. */
export function scoreDaily(previous: DailyRecord | undefined, date: string, picked: string): DailyRecord {
  const yesterday = new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10);
  const correct = picked === dailyRound(date).answer.iso2;
  const wasCorrect = previous && previous.picked === dailyRound(previous.date).answer.iso2;
  const streak = !correct ? 0 : previous?.date === yesterday && wasCorrect ? previous.streak + 1 : 1;
  return { date, picked, streak, best: Math.max(streak, previous?.best ?? 0) };
}

export function today(now = new Date()) {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
