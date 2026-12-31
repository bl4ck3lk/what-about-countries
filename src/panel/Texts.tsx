import type { ReactNode } from 'react';
import { READ, loadTexts, type TopicId } from '../atlas/data';
import { useFile } from '../atlas/useFile';
import { usePanel } from './context';
import { Prose, external } from './parts';

const article = (title: string) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`;
const LICENCE = <a {...external} href="https://creativecommons.org/licenses/by-sa/4.0/">CC{'\u00a0'}BY-SA{'\u00a0'}4.0</a>;
const Wikipedia = ({ title }: { title: string }) => <><a {...external} href={article(title)}>Wikipedia, “{title.replaceAll("'", '’')}”</a>, {READ}</>;

/** The start of a Wikipedia article, with its link and licence. */
function Article({ title, text, limit }: { title: string; text: string; limit: number }) {
  return (
    <div className="about-place">
      <Prose text={text} limit={limit} />
      <p className="source">Source: <Wikipedia title={title} />, shortened, {LICENCE}.</p>
    </div>
  );
}

/** About a region or a town */
export function Texts({ kind, index }: { kind: 'regions' | 'towns'; index: number }) {
  const { country } = usePanel();
  const file = useFile(loadTexts, country.iso2), found = file.value?.[kind]?.[index];
  return found ? <Article title={found[0]} text={found[1]} limit={520} /> : null;
}

/** About one side of the open country: its history, its economy, its flag */
export function Topic({ id, limit = 460 }: { id: TopicId; limit?: number }) {
  const found = usePanel().profile.texts?.[id];
  return found ? <Article title={found[0]} text={found[1]} limit={limit} /> : null;
}

/** The source of facts that Wikipedia lists in the table beside its article about the country. */
export function BoxSource({ wikidata, children }: { wikidata?: boolean; children?: ReactNode }) {
  const { country, profile } = usePanel(), title = profile.texts?.about?.[0] ?? country.name;
  return <p className="source">Source: table of facts in <Wikipedia title={title} />, {LICENCE}{wikidata && <>; <a {...external} href="https://www.wikidata.org/">Wikidata</a></>}.{children && <> {children}</>}</p>;
}
