import { useEffect, useState } from 'react';
import { fullDate } from '../atlas/format';
import { clearStamps, useStamps, wet } from '../atlas/passport';
import { routePath } from '../atlas/route';
import { INKS } from '../atlas/scales';
import { Bars } from '../charts/Bars';
import { Stamp, stampLabel } from '../components/Stamp';
import { ALL_COUNTRIES, COUNTRY_BY_ISO2 } from '../data/countries';
import type { Region } from '../types/country';
import { usePanel } from './context';
import { CONTINENTS, Places } from './World';
import { Choice, Part, useMore } from './parts';

/** The countries that this reader has opened, as stamps, and the ones that are left. */
export function Passport({ still }: { still?: boolean }) {
  const stamps = useStamps(), list = useMore(stamps, 12, 'stamps'), [asking, setAsking] = useState(false);
  const left = ALL_COUNTRIES.filter(c => !stamps.some(s => s.cc === c.iso2)), open = CONTINENTS.filter(name => left.some(c => c.region === name));
  const [chosen, setChosen] = useState<Region>('Africa'), continent = open.includes(chosen) ? chosen : open[0];
  const since = stamps.flatMap(s => s.date ?? []).sort()[0];
  return (
    <>
      <h1>My passport</h1>
      <p className="lead">{stamps.length
        ? `You have explored ${stamps.length} of ${ALL_COUNTRIES.length} countries and territories${since ? ` since ${fullDate(since).replace(' ', '\u00a0')}` : ''}.`
        : 'Each country that you open leaves its stamp here, with the date.'}</p>
      {stamps.length > 0 && <ol className="stamps">{list.shown.map(({ cc, date }) => {
        const place = COUNTRY_BY_ISO2.get(cc)!, label = stampLabel(place, date);
        return <li key={cc}><a href={routePath({ cc, subject: 'overview' })} title={label} aria-label={label}><Stamp place={place} date={date} /></a></li>;
      })}</ol>}
      {list.button}
      {!still && <>
        {stamps.length > 0 && <Part title="By continent">
          <Bars most={1} bars={CONTINENTS.map(name => {
            const all = ALL_COUNTRIES.filter(c => c.region === name).length, own = all - left.filter(c => c.region === name).length;
            return { key: name, label: name, value: own / all, text: `${own} of ${all}`, colour: INKS[name][0] };
          })} />
        </Part>}
        {left.length > 0 && <Part title="Still to explore">
          <Choice label="Continent" options={open.map(c => [c, c] as const)} value={continent} onChange={setChosen} />
          <Places places={left.filter(c => c.region === continent)} />
        </Part>}
      </>}
      <Part title="Your data">
        <p>The stamps stay in this browser. The atlas does not send them anywhere.</p>
        {stamps.length > 0 && (asking
          ? <p>Remove all {stamps.length} stamps? <button type="button" className="quiet" onClick={() => { clearStamps(); setAsking(false); }}>Remove them</button> <button type="button" className="quiet" autoFocus onClick={() => setAsking(false)}>Keep them</button></p>
          : <button type="button" className="quiet" onClick={() => setAsking(true)}>Clear my passport</button>)}
      </Part>
    </>
  );
}

/** The stamp of the open country, beside its name. Its space is there before the stamp. */
export function OwnStamp() {
  const { country } = usePanel(), own = useStamps().find(s => s.cc === country.iso2);
  return <div className="own-stamp">{own && <Pressed key={own.cc} cc={own.cc} date={own.date} />}</div>;
}
function Pressed({ cc, date }: { cc: string; date?: string }) {
  const place = COUNTRY_BY_ISO2.get(cc)!, [fresh] = useState(() => wet.has(cc));
  useEffect(() => { wet.delete(cc); }, [cc]);
  return <a href="/passport" title="My passport" aria-label={`My passport. ${stampLabel(place, date)}`}><Stamp place={place} date={date} fresh={fresh} /></a>;
}
