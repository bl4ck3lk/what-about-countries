import { useEffect, useMemo, useState } from 'react';
import { track, trackPage } from './atlas/analytics';
import { loadFarmland, loadGeo, loadPlace, loadProfile, loadWorldValues } from './atlas/data';
import { inText } from './atlas/format';
import { FIRST_STAT, pageTitle } from './atlas/page';
import { stamp, useStamps } from './atlas/passport';
import { findRegion, go, regionSlug, townSlugs, type Route } from './atlas/route';
import { useFile } from './atlas/useFile';
import { useLoaded } from './components/useLoaded';
import { loadAlmanac, loadVisas } from './data/almanac';
import { getCountryByIso2 } from './data/countries';
import { AtlasMap } from './map/AtlasMap';
import { leadingCrops, type PlaceOnMap } from './map/controller';
import { exploredView, statView, viewsFor } from './map/scenes';
import { Header, SubjectBar } from './Header';
import { Panel } from './panel/Panel';

/** `still`: the page is written once, when the site is built. It leaves out what depends on the current time. */
export default function App({ route, still }: { route: Route; still?: boolean }) {
  const { cc, subject } = route;
  const country = getCountryByIso2(cc);
  const geo = useFile(loadGeo, cc), map = useFile(loadPlace, cc), profile = useFile(loadProfile, cc);
  const farm = useFile(loadFarmland, subject === 'farming' ? cc : undefined);
  const almanac = useLoaded(loadAlmanac), stamps = useStamps();
  useEffect(() => { if (cc) stamp(cc); }, [cc]);

  // What the reader chose on the map. A new subject or country starts again with the first view.
  const [choice, setChoice] = useState<{ at: string; view?: string; pick?: string; stat?: string }>({ at: '' });
  const at = `${cc}/${subject}`;
  const own = choice.at === at ? choice : { at };
  const { view: viewId, pick } = own as typeof choice;
  const choose = (change: { view?: string; pick?: string; stat?: string }) => setChoice({ ...own, ...change });
  // The statistic that is open in the list. An empty text means that the reader closed the first one.
  const opened = (own as typeof choice).stat ?? (cc ? FIRST_STAT[subject] : undefined);
  const [year, setYear] = useState<number>();
  useEffect(() => setYear(undefined), [route.stat]);
  const stat = route.stat ?? (opened || FIRST_STAT[subject] || 'gdppc');
  const worldValues = useFile(loadWorldValues, route.stat || opened || (cc && FIRST_STAT[subject]) ? stat : undefined);
  const visas = useLoaded(!!cc && subject === 'culture' && loadVisas);

  const place = useMemo<PlaceOnMap | undefined>(() => cc && geo.value && map.value
    ? { cc, geo: geo.value, map: map.value } : undefined, [cc, geo.value, map.value]);
  const crops = useMemo(() => farm.value ? leadingCrops(farm.value) : farm.failed ? [] : undefined, [farm.value, farm.failed]);
  const views = useMemo(() => {
    if (!cc) return [route.passport ? exploredView(stamps) : route.stat ? statView(route.stat, worldValues.value, year) : { id: 'relief', name: 'Relief', paint: { kind: 'relief' as const } }];
    const list = viewsFor({ cc, subject, map: map.value, crops, stat, world: worldValues.value, visas, pick });
    return opened && subject !== 'finance' ? [...list, statView(opened, worldValues.value)] : list;
  }, [cc, subject, map.value, crops, stat, opened, route.stat, route.passport, stamps, worldValues.value, visas, pick, year]);
  const view = views.find(v => v.id === viewId) ?? views[0];

  const towns = useMemo(() => townSlugs(map.value?.towns ?? []), [map.value]);
  const region = useMemo(() => findRegion(map.value?.regions, route.region), [map.value, route.region]);
  const town = useMemo(() => { const i = route.city ? towns.indexOf(route.city) : -1; return i < 0 ? undefined : i; }, [towns, route.city]);
  const [outlined, setOutlined] = useState<number>();
  const [spot, setSpot] = useState<{ at: [number, number]; name: string }>();
  useEffect(() => { setSpot(undefined); setOutlined(undefined); }, [route]);
  useEffect(() => {
    // Escape goes up one level: from a region or town to its country, from a country to the world.
    const press = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || (e.target as HTMLElement).closest('input, select, [role="dialog"]')) return;
      if (route.region || route.city) go({ cc, subject }); else if (cc) go({ subject: 'overview' });
    };
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  }, [route, cc, subject]);

  const name = country ? inText(country.name) : 'the world', openRegion = (i: number, replace = false) => cc && map.value?.regions?.[i] && go({ cc, subject, region: regionSlug(map.value.regions[i]) }, replace);
  useEffect(() => {
    document.title = pageTitle(route, region !== undefined ? map.value?.regions?.[region].n : town !== undefined ? map.value?.towns?.[town][0] : undefined);
    if (region !== undefined) openRegion(region, true); // an old link names the region by its code
    trackPage();
  }, [route, map.value, region, town]);

  const openTown = (i: number) => cc && go({ cc, subject, city: towns[i] });
  return (
    <div className={`atlas ${country ? 'has-country' : ''}`}>
      <a className="skip" href="#content" onClick={e => { e.preventDefault(); document.getElementById('content')?.focus(); }}>Skip to the figures</a>
      <Header route={route} />
      {country && <SubjectBar country={country} route={route} />}
      <AtlasMap open={cc} place={place} views={views} view={view} pick={pick} region={region} town={town} outlined={outlined} spot={spot} name={name}
        onView={id => {
          choose({ view: id, pick: undefined });
          if (id === 'passport' && view.id !== id) track('visa_map_opened');
        }} onPick={value => choose({ pick: value })}
        onCountry={code => {
          track('country_selected', { source: 'map', country: code });
          go({ cc: code, subject: cc ? subject : 'overview' });
        }}
        onRegion={i => i === region ? go({ cc, subject }) : openRegion(i)} onTown={openTown} />
      <Panel route={route} country={country} profile={profile} map={map} region={region} town={town} towns={towns}
        almanac={almanac} view={view.id} pick={pick} stat={opened} onStat={id => choose({ stat: id ?? '' })}
        onShow={(id, value) => choose({ view: id, pick: value })} onOutline={setOutlined} onLocate={(point, name) => setSpot({ at: point, name })}
        world={worldValues} year={year} onYear={setYear} still={still} />
    </div>
  );
}
