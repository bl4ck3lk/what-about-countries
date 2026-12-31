import { useState } from 'react';
import { TRADE_SECTORS } from '../atlas/data';
import { inText, large, ordinal, percent, sentence, statValue, whole } from '../atlas/format';
import { latestIncome, nationalIncome, regionWord, relativeIncome } from '../atlas/regions';
import { regionSlug, routePath } from '../atlas/route';
import { Bars, Segments, type Part as Slice } from '../charts/Bars';
import { Figure } from '../charts/Figure';
import { Flag } from '../components/Flag';
import { COUNTRY_BY_ISO2 } from '../data/countries';
import { usePanel } from './context';
import { Stats } from './Stats';
import { Topic } from './Texts';
import { Choice, Method, Part, Source, useMore } from './parts';

export function Economy() {
  const { profile } = usePanel();
  const { gdp, gdppc, gdppcppp } = profile.now;
  return (
    <>
      <h1>Economy</h1>
      <p className="lead">{[
        gdp && `Output of ${statValue('gdp', gdp[0])} in ${gdp[1]}${gdp[2] ? `, the ${gdp[2] === 1 ? '' : `${ordinal(gdp[2])} `}largest economy of ${gdp[3]}` : ''}.`,
        gdppc && `That is ${statValue('gdppc', gdppc[0])} per person${gdppcppp && statValue('gdppcppp', gdppcppp[0]) !== statValue('gdppc', gdppc[0]) ? `, or ${statValue('gdppcppp', gdppcppp[0])} after adjusting for local prices` : ''}.`,
      ].filter(Boolean).join(' ')}</p>
      <Topic id="economy" />
      <Part title="Size and income"><Stats ids={['gdp', 'gdpppp', 'gdppc', 'gdppcppp', 'growth']} /></Part>
      <Output />
      <RegionIncome />
      <Trade />
      <Part title="How the money is spent"><Stats ids={['households', 'publicuse', 'investment', 'saving', 'exports', 'imports', 'hightech']} /></Part>
      <Part title="Work"><Stats ids={['labour', 'participation', 'womenwork', 'unemployment', 'youthunemployment', 'workfarm', 'workindustry', 'workservices']} /></Part>
      <Part title="Poverty, inequality and research"><Stats ids={['poverty', 'gini', 'top10', 'research']} /></Part>
    </>
  );
}

function Output() {
  const { profile: { now } } = usePanel();
  const { agri, industry, services } = now;
  const known = [['Agriculture', agri, 'var(--sector-1)'], ['Industry and construction', industry, 'var(--sector-2)'], ['Services', services, 'var(--sector-3)']] as const;
  const total = known.reduce((sum, [, v]) => sum + (v?.[0] ?? 0), 0), rest = 100 - total;
  const parts: Slice[] = known.flatMap(([name, v, colour]) => v ? [{ name, value: v[0], colour, text: percent(v[0]) }] : []);
  if (rest > 0.5) parts.push({ name: 'Taxes on products, less subsidies', value: rest, colour: 'var(--mid)', text: percent(rest) });
  return (
    <Part title="Where the output comes from">
      {parts.length > 2 && total < 104 && <Segments parts={parts} label="Output by sector" />}
      <Stats ids={['agri', 'industry', 'manufacturing', 'services']} />
    </Part>
  );
}

function RegionIncome() {
  const { country, map, onOutline } = usePanel();
  const regions = map?.regions ?? [], average = nationalIncome(regions), [, many] = regionWord(map);
  const rows = regions.map((r, i) => ({ r, i, own: latestIncome(r), share: relativeIncome(r, average) })).filter(x => x.own !== null).sort((a, b) => b.own! - a.own!);
  const list = useMore(rows, 8, many);
  if (rows.length < 2) return null;
  return (
    <Part title="Income by region" estimate>
      <p>Output per person in 2024, in dollars of equal buying power. The average of the whole country is ${whole(Number(average[average.length - 1]!.toPrecision(3)))}.</p>
      <Bars onPoint={key => onOutline(key === undefined ? undefined : Number(key))} bars={list.shown.map(({ r, i, own, share }) => ({
        key: String(i), value: own!, text: `$${whole(Number(own!.toPrecision(3)))}`, note: `${whole(share!)}% of the average`,
        label: <a href={routePath({ cc: country.iso2, subject: 'economy', region: regionSlug(r) })}>{r.n}</a>,
      }))} />
      {list.button}
      <Method kinds={['income']} />
    </Part>
  );
}

function Trade() {
  const { country, profile: { trade } } = usePanel();
  const [side, setSide] = useState<'exports' | 'imports'>('exports');
  const flow = trade?.[side] ?? trade?.exports ?? trade?.imports;
  const goods = useMore(flow?.goods ?? [], 8, 'products'), partners = useMore(flow?.partners ?? [], 8, 'partners');
  if (!trade || !flow) return null;
  const selling = flow === trade.exports, money = (v: number) => `$${large(v)}`;
  const sectors = TRADE_SECTORS.map((name, i) => ({ key: name, label: name, value: flow.sectors[i], text: percent(flow.sectors[i]) })).filter(s => s.value > 0).sort((a, b) => b.value - a.value);
  return (
    <Part title="Trade in goods">
      {trade.exports && trade.imports && <Choice label="Direction of trade" value={side} onChange={setSide} options={[['exports', 'Exports'], ['imports', 'Imports']] as const} />}
      <p className="lead">{sentence(inText(country.name))} {selling ? 'sold' : 'bought'} goods for {money(flow.total)} in 2024.</p>
      <Figure title={selling ? 'What it sells' : 'What it buys'} unit={`% of all ${selling ? 'exports' : 'imports'}`}><Bars bars={sectors} /></Figure>
      <Figure title="Main products" unit="value in 2024, share of the total" table={() => ({ head: ['Product', 'Value', '% of the total', '% of world trade'], rows: flow.goods.map(([n, v, s, w]) => [n, money(v), percent(s), percent(w)]) })}>
        <Bars bars={goods.shown.map(([name, value, share, world]) => ({ key: name, label: name, value, text: percent(share), note: `${money(value)}${world >= 1 ? `, ${percent(world)} of world trade` : ''}` }))} />{goods.button}
      </Figure>
      <Figure title={selling ? 'Main buyers' : 'Main suppliers'} unit={`% of all ${selling ? 'exports' : 'imports'}`} table={() => ({ head: ['Country', 'Value', '% of the total'], rows: flow.partners.map(([cc, v, s]) => [COUNTRY_BY_ISO2.get(cc)?.name ?? cc, money(v), percent(s)]) })}>
        <Bars bars={partners.shown.map(([cc, value, share]) => ({ key: cc, value, text: percent(share), note: money(value), label: <a href={routePath({ cc, subject: 'economy' })}><Flag place={{ iso2: cc }} />{COUNTRY_BY_ISO2.get(cc)?.name ?? cc}</a> }))} />{partners.button}
      </Figure>
      <Source names={['baci']} />
    </Part>
  );
}
