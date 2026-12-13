export type Region =
  | 'Africa'
  | 'Americas'
  | 'Asia'
  | 'Europe'
  | 'Oceania'
  | 'Antarctica';

export type RegionFilter = Region | 'All' | 'Territories';

export type PhraseType = 'greeting' | 'funny' | 'icebreaker';

export interface Phrase {
  /** Phrase written in native script / language */
  native: string;
  /** Phonetic transliteration / pronunciation guide for English speakers */
  transliteration: string;
  /** Natural English translation */
  english: string;
  /** Brief cultural usage note or why locals love hearing it */
  context: string;
  type: PhraseType;
}

export interface MediaPick {
  title: string;
  creator: string;
  year: number;
  note: string;
}

/** The short entry that the first page load needs. `scripts/build-places.mjs` writes these. */
export interface Place {
  /** ISO 3166-1 alpha-2 code (uppercase), plus XK for Kosovo */
  iso2: string;
  name: string;
  nativeName: string;
  /** Emoji flag. The interface draws SVG flags; see components/Flag.tsx. */
  flag: string;
  region: Region;
  subregion: string;
  capital: string;
  /** 'Sovereign State' or e.g. 'Overseas Territory of France', 'Crown Dependency of the UK' */
  sovereignty: string;
  lat: number;
  lng: number;
  /** Camera altitude when flying to this country (0.45 for microstates, 1.0-1.9 for larger) */
  zoomAltitude: number;
  /** True for microstates & tiny island territories that also render a glowing pinpoint beacon */
  isMicrostate?: boolean;
  officialLanguages: string[];
  /** Neighboring or nearby ISO2 codes for quick border-hopping */
  neighbors?: string[];
  /** The first phrase of the full page */
  hello: Pick<Phrase, 'native' | 'transliteration' | 'english'>;
  /** Other names that people search for */
  aliases?: string[];
  /** True when the bundled map has no shape for this place, so the globe shows a dot */
  noOutline?: boolean;
  /** The region file that holds the full page */
  file: string;
}

/** The full page of a place. It loads on demand; see `loadDossier`. */
export interface CountryDossier extends Place {
  phrases: Phrase[];
  /** Surprising/curious fact most outsiders do not know */
  curiousFact: string;
  /** Everyday cultural truth or unspoken norm that natives know but outsiders rarely realize */
  insiderKnowledge: string;
  culture: {
    movie: MediaPick;
    book: MediaPick;
    song: MediaPick;
  };
}

export interface GlobeHandle {
  flyTo: (lat: number, lng: number, altitude?: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
}
