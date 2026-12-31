import { useEffect, useRef } from 'react';
import { Moon, Sun } from 'lucide-react';
import { SUBJECTS, routePath, type Route } from './atlas/route';
import { inText } from './atlas/format';
import { useStamps } from './atlas/passport';
import { switchTheme, useDark } from './atlas/theme';
import { Flag } from './components/Flag';
import type { Place } from './types/country';
import { Search } from './Search';

export function Header({ route }: { route: Route }) {
  const { length } = useStamps();
  return (
    <header className="head">
      <a className="logo" href="/">What About <span>Countries</span></a>
      <Search route={route} />
      <nav aria-label="Site">
        <a href={routePath({ subject: 'overview', stat: 'gdppc' })} aria-current={!route.cc && !!route.stat ? 'page' : undefined}>Compare countries</a>
        <a href="/about" aria-current={route.about ? 'page' : undefined}>About the data</a>
        <a href="/passport" aria-current={route.passport ? 'page' : undefined}>Passport{length > 0 && <b>{length}<span className="sr-only"> countries</span></b>}</a>
      </nav>
      <ThemeButton />
    </header>
  );
}

/** Both signs are in the page, and the style sheet shows the right one also before the app has started. */
function ThemeButton() {
  const text = `Switch to ${useDark() ? 'light' : 'dark'} mode`;
  return <button type="button" className="theme" aria-label={text} title={text} onClick={switchTheme}><Moon /><Sun /></button>;
}

/** The subjects of the open country. Each one changes the map and the figures together. */
export function SubjectBar({ country, route }: { country: Place; route: Route }) {
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const own = bar.current?.querySelector<HTMLElement>('[aria-current]');
    if (own && bar.current) bar.current.scrollTo({ left: own.offsetLeft - bar.current.offsetLeft - (bar.current.clientWidth - own.clientWidth) / 2, behavior: 'smooth' });
  }, [route.subject]);
  return (
    <div className="subjects">
      <a className="subjects-place" href={routePath({ cc: country.iso2, subject: 'overview' })}><Flag place={country} /><b>{country.name}</b></a>
      <nav ref={bar} aria-label={`Subjects for ${inText(country.name)}`}>
        {SUBJECTS.map(s => <a key={s.id} href={routePath({ cc: country.iso2, subject: s.id })} aria-current={s.id === route.subject ? 'page' : undefined}>{s.name}</a>)}
      </nav>
    </div>
  );
}
