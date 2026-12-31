import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Search as Lens, X } from 'lucide-react';
import { track } from './atlas/analytics';
import { INDICATORS, loadSearch, type SearchList } from './atlas/data';
import { people, simple } from './atlas/format';
import { go, slug, type Route } from './atlas/route';
import { Flag } from './components/Flag';
import { ALL_COUNTRIES, COUNTRY_BY_ISO2 } from './data/countries';

export interface Found { group: 'Countries' | 'Regions' | 'Cities and towns' | 'Statistics'; id: string; name: string; note?: string; cc?: string; route?: Route; town?: number; region?: number }

/** 3 = the whole name, 2 = the start of the name, 1 = the start of a word in it, 0 = no match */
export function matches(name: string, query: string) {
  const text = simple(name);
  if (text === query) return 3;
  if (text.startsWith(query)) return 2;
  // "Aquila" is a word of "L’Aquila".
  return text.includes(` ${query}`) || /['’‘ʻ]/.test(name) && ` ${simple(name, ' ')}`.includes(` ${query}`) ? 1 : 0;
}

/** Countries, regions, cities and statistics whose names fit, the best match first. */
export function find(text: string, list?: SearchList): Found[] {
  const query = simple(text);
  if (!query) return [];
  const best = (names: (string | undefined)[]) => Math.max(...names.map(n => n ? matches(n, query) : 0));
  const pick = <T,>(rows: T[], names: (row: T) => (string | undefined)[], limit: number, weight: (row: T) => number = () => 0) =>
    rows.map(row => ({ row, score: best(names(row)) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score || weight(b.row) - weight(a.row)).slice(0, limit).map(x => x.row);
  const short = query.length < 2;
  return [
    ...pick(ALL_COUNTRIES, c => [c.name, c.nativeName, ...(c.aliases ?? []), query.length === 2 ? c.iso2 : undefined], 5).map((c): Found => ({ group: 'Countries', id: c.iso2, name: c.name, cc: c.iso2, route: { cc: c.iso2, subject: 'overview' } })),
    ...(short || !list ? [] : pick(list.regions, r => [r[2], r[3]], 4).map((r): Found => ({ group: 'Regions', id: `r${r[0]}${r[1]}`, name: r[2], note: COUNTRY_BY_ISO2.get(r[0])?.name, cc: r[0], region: r[1] }))),
    ...(short || !list ? [] : pick(list.towns, t => [t[2], t[4]], 6, t => t[3]).map((t): Found => ({ group: 'Cities and towns', id: `t${t[0]}${t[1]}`, name: t[2], note: [COUNTRY_BY_ISO2.get(t[0])?.name, t[3] ? `${people(t[3])} people` : ''].filter(Boolean).join(', '), cc: t[0], town: t[1] }))),
    ...(short ? [] : pick(Object.entries(INDICATORS), ([, t]) => [t.label], 3).map(([id, t]): Found => ({ group: 'Statistics', id, name: t.label, note: 'all countries', route: { subject: 'overview', stat: id } }))),
  ];
}

export function Search({ route }: { route: Route }) {
  const [text, setText] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0), [list, setList] = useState<SearchList>(), [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null), id = useId();
  const found = useMemo(() => find(text, list), [text, list]);
  const load = () => { if (!list) loadSearch().then(setList, () => setFailed(true)); };

  useEffect(() => {
    const press = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, select, textarea')) return;
      e.preventDefault(); input.current?.focus();
    };
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', press); document.addEventListener('pointerdown', away);
    return () => { document.removeEventListener('keydown', press); document.removeEventListener('pointerdown', away); };
  }, []);
  useEffect(() => { setText(''); setOpen(false); }, [route]);
  useEffect(() => { document.getElementById(`${id}-${at}`)?.scrollIntoView({ block: 'nearest' }); }, [at, id]);

  async function choose(item: Found) {
    setOpen(false); setText(''); input.current?.blur();
    if (item.route) {
      if (item.group === 'Countries') track('country_selected', { source: 'search', country: item.id });
      go(item.route);
      return;
    }
    // The address of a region or a town comes from the file of its country.
    const { loadPlace } = await import('./atlas/data'), { regionSlug, townSlugs } = await import('./atlas/route');
    const map = await loadPlace(item.cc!).catch(() => undefined);
    if (item.region !== undefined) go({ cc: item.cc, subject: 'overview', region: map?.regions ? regionSlug(map.regions[item.region]) : undefined });
    else go({ cc: item.cc, subject: 'overview', city: map?.towns ? townSlugs(map.towns)[item.town!] : slug(item.name) });
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') { if (text) setText(''); else input.current?.blur(); setOpen(false); return; }
    if (e.key === 'Enter' && found[at]) { e.preventDefault(); void choose(found[at]); return; }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || !found.length) return;
    e.preventDefault(); setOpen(true); setAt((at + step + found.length) % found.length);
  }
  const shown = open && text.trim().length > 0;
  return (
    <div ref={box} className="search" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Lens aria-hidden="true" />
      <input ref={input} type="text" role="combobox" aria-expanded={shown} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={shown && found[at] ? `${id}-${at}` : undefined}
        aria-label="Search for a country, a region, a city or a statistic" placeholder="Search for a country, region or city" autoComplete="off" spellCheck={false} value={text}
        onFocus={() => { load(); setOpen(true); }} onChange={e => { load(); setText(e.target.value); setAt(0); setOpen(true); }} onKeyDown={key} />
      {text && <button type="button" aria-label="Clear the search" onClick={() => { setText(''); input.current?.focus(); }}><X aria-hidden="true" /></button>}
      {shown && <div id={`${id}-list`} role="listbox" aria-label="Search results" className="results">
        {found.map((item, i) => <div key={item.group + item.id}>
          {item.group !== found[i - 1]?.group && <p aria-hidden="true">{item.group}</p>}
          <div id={`${id}-${i}`} role="option" aria-selected={i === at} onPointerMove={() => setAt(i)} onPointerDown={e => e.preventDefault()} onClick={() => void choose(item)}>
            {item.cc && <Flag place={{ iso2: item.cc }} />}<span>{item.name}</span>{item.note && <small>{item.note}</small>}
          </div>
        </div>)}
        {!found.length && <p role="status">{list ? `Nothing in the atlas matches “${text.trim()}”.` : failed ? 'The names of regions and cities did not load. Check your connection. The search for countries and statistics still works.' : 'Searching…'}</p>}
      </div>}
    </div>
  );
}
