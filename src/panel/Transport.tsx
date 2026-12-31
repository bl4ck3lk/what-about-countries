import { ordinal, sentence, statValue, whole } from '../atlas/format';
import { usePanel } from './context';
import { Stats } from './Stats';
import { BoxSource, Topic } from './Texts';
import { Facts, Part, Source, useMore } from './parts';

export function Transport() {
  const { profile: { facts: f, now }, map, onLocate } = usePanel();
  const airports = useMore(map?.airports ?? [], 10, 'airports'), ports = useMore(map?.ports ?? [], 16, 'ports'), fields = f.airports?.[1] ?? 0;
  return (
    <>
      <h1>Transport</h1>
      <p className="lead">{[
        now.rail && `${statValue('rail', now.rail[0])} of railway${now.rail[1] < 2020 ? ` in ${now.rail[1]}` : ''}${now.rail[2] && now.rail[2] <= 20 && now.rail[2] > 1 ? `, the ${ordinal(now.rail[2])} longest network in the world` : now.rail[2] === 1 ? ', the longest network in the world' : ''}.`,
        map?.airports?.length && `${whole(map.airports.length)} ${map.airports.length === 1 ? 'airport has' : 'airports have'} scheduled flights.`,
        now.internet && `${statValue('internet', now.internet[0], 'short')} of the people use the internet.`,
      ].filter(Boolean).join(' ')}</p>
      <Topic id="transport" />
      <Stats ids={['rail', 'airpax', 'airfreight', 'containers', 'logistics']} />
      {!!map?.airports?.length && <Part title="Airports with scheduled flights">
        <ul className="codes">{airports.shown.map(([name, code, lng, lat, , city]) => <li key={code + name}><b>{code}</b><div><button type="button" className="link" onClick={() => onLocate([lng, lat], name)}>{city || name}</button>{city && <small>{name}</small>}</div></li>)}</ul>
        {airports.button}
        <Source names={['airports']}>{fields > map.airports.length && `With small airfields, the list of this source has ${whole(fields)} airports in the country.`}</Source>
      </Part>}
      {ports.shown.length > 0 && <Part title="Sea ports">
        <ul className="names">{ports.shown.map(([name, lng, lat]) => <li key={name + lng}><button type="button" className="link" onClick={() => onLocate([lng, lat], name)}>{name}</button></li>)}</ul>
        {ports.button}
        <Source names={['earth']} />
      </Part>}
      <Part title="Phone and internet"><Stats ids={['internet', 'mobile', 'broadband']} /></Part>
      {(f.calling || f.tld || f.drives) && <Part title="Codes and rules">
        <Facts rows={[['Calling code', f.calling], ['Internet domain', f.tld], ['Side of the road', f.drives && sentence(f.drives)]]} />
        <BoxSource wikidata />
      </Part>}
    </>
  );
}
