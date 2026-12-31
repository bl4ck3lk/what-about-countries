import { INDICATORS } from '../atlas/data';
import { sentence, statValue } from '../atlas/format';
import { usePanel } from './context';
import { Stats } from './Stats';
import { BoxSource } from './Texts';
import { Facts, Part } from './parts';

export function Finance() {
  const { profile: { facts, now } } = usePanel();
  const { inflation, debt, balance } = now;
  return (
    <>
      <h1>Finance</h1>
      <p className="lead">{[
        inflation && `Prices ${inflation[0] < 0 ? 'fell' : 'rose'} by ${statValue('inflation', Math.abs(inflation[0]), 'short')} in ${inflation[1]}.`,
        debt && `Public debt is ${statValue('debt', debt[0])}.`,
        balance && `The state ${balance[0] < 0 ? 'spent more than it took in: a deficit' : 'took in more than it spent: a surplus'} of ${statValue('balance', Math.abs(balance[0]))}.`,
      ].filter(Boolean).join(' ')}</p>
      {facts.currency && <><Facts rows={[['Currency', sentence(facts.currency)]]} /><BoxSource wikidata /></>}
      {Object.keys(now).some(id => INDICATORS[id].subject === 'finance') && <p className="soft">The map shades every country by the statistic that is open.</p>}
      <Part title="Prices and interest rates"><Stats ids={['inflation', 'exchange', 'lending', 'deposit', 'realrate']} /></Part>
      <Part title="Public finance"><Stats ids={['debt', 'balance', 'revenue', 'tax', 'expense']} /></Part>
      <Part title="Money from and to other countries"><Stats ids={['current', 'reserves', 'cover', 'extdebt', 'fdi', 'remittances']} /></Part>
      <Part title="Banks and markets"><Stats ids={['credit', 'money', 'badloans', 'bankcapital', 'stocks', 'accounts']} /></Part>
    </>
  );
}
