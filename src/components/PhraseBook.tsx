import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Play, Square, Turtle } from 'lucide-react';
import type { CountryDossier } from '../types/country';

// These are languages of the phrases, not the official languages. Pairs refer
// to the two different phrases. Leave mixed or uncertain text unvoiced.
const languages: Record<string, string | [string, string]> = {
  DZ: 'ar', BW: 'tn', BF: 'mos', BI: 'rn', CV: 'kea', CF: 'sg', TD: ['ar', ''],
  CG: 'ln', CD: 'ln', CI: ['', 'fr'], DJ: 'so', EG: 'ar', ER: 'ti', SZ: 'ss',
  ET: 'am', GA: ['', 'fr'], GH: ['ak', ''], GW: 'pov', KE: 'sw', LS: 'st',
  LY: 'ar', MG: 'mg', MW: 'ny', ML: 'bm', MR: 'ar', MU: 'mfe', MA: 'ar',
  NE: ['ha', ''], RW: 'rw', ST: ['pt', ''], SN: 'wo', SC: 'crs', SL: 'kri',
  SO: 'so', ZA: ['', 'en'], SD: 'ar', TZ: 'sw', TG: 'ee', TN: 'ar',
  UG: ['lg', ''], ZW: ['sn', ''],
  AR: 'es', BS: 'en', BZ: ['', 'en'], BO: ['', 'es'], BR: 'pt', CA: ['', 'en'],
  CL: 'es', CO: 'es', CR: 'es', CU: 'es', DO: 'es', EC: 'es', SV: 'es',
  GT: 'es', HT: 'ht', HN: 'es', JM: 'jam', MX: 'es', NI: 'es', PA: 'es',
  PY: 'gn', PE: ['', 'es'], SR: 'srn', US: 'en', UY: 'es', VE: 'es',
  AF: 'fa', AM: 'hy', AZ: 'az', BH: 'ar', BD: 'bn', BT: 'dz', BN: 'ms',
  KH: 'km', CN: 'zh', GE: 'ka', IN: ['hi', ''], ID: 'id', IR: 'fa', IQ: 'ar',
  IL: 'he', JP: 'ja', JO: 'ar', KZ: 'kk', KW: 'ar', KG: 'ky', LA: 'lo',
  LB: 'ar', MY: 'ms', MV: 'dv', MN: 'mn', MM: 'my', NP: 'ne', KP: 'ko',
  OM: 'ar', PK: 'ur', PS: 'ar', PH: 'fil', QA: 'ar', SA: 'ar', SG: ['', 'en'],
  KR: 'ko', LK: ['', 'si'], SY: 'ar', TW: ['', 'zh'], TJ: 'tg', TH: 'th',
  TL: 'tet', TR: 'tr', TM: 'tk', AE: 'ar', UZ: 'uz', VN: 'vi', YE: 'ar',
  AL: 'sq', AD: 'ca', AT: 'de', BY: 'be', BE: ['', 'nl'], BA: 'bs', BG: 'bg',
  HR: 'hr', CY: ['', 'el'], CZ: 'cs', DK: 'da', EE: 'et', FI: 'fi', FR: 'fr',
  DE: 'de', GR: 'el', HU: 'hu', IS: 'is', IE: ['ga', 'en'], IT: 'it', XK: 'sq',
  LV: 'lv', LI: 'de', LT: 'lt', LU: 'lb', MT: 'mt', MD: 'ro', MC: ['', 'lij'],
  ME: 'cnr', NL: 'nl', MK: 'mk', NO: 'nb', PL: 'pl', PT: 'pt', RO: 'ro',
  RU: 'ru', SM: 'it', RS: 'sr', SK: 'sk', SI: 'sl', ES: 'es', SE: 'sv',
  CH: 'gsw', UA: 'uk', GB: 'en', VA: ['it', 'la'],
  AU: 'en', FJ: 'fj', KI: 'gil', MH: 'mh', FM: 'pon', NR: 'na', NZ: ['mi', 'en'],
  PW: 'pau', PG: 'tpi', WS: 'sm', SB: 'pis', TO: 'to', TV: 'tvl', VU: 'bi',
  AQ: 'en', AW: 'pap', AS: 'sm', AX: 'sv', BL: 'fr', BM: 'en', BQ: ['', 'pap'],
  BV: ['nb', 'en'], CC: 'ms', CK: 'rar', CW: 'pap', CX: 'en', EH: 'ar',
  FK: 'en', FO: 'fo', GG: ['', 'en'], GI: ['', 'en'], GL: 'kl', GS: 'en',
  GU: ['ch', ''], HK: 'yue', HM: 'en', IM: ['gv', 'en'], JE: ['', 'en'],
  KY: ['', 'en'], MF: 'fr', MO: ['', 'yue'], MP: ['', 'ch'], MS: ['', 'en'],
  NC: 'fr', NF: ['', 'en'], NU: 'niu', PF: 'ty', PM: 'fr', PN: ['', 'en'],
  PR: 'es', RE: 'rcf', SH: 'en', SJ: 'nb', SX: 'en', TC: ['', 'en'], TF: 'fr',
  TK: ['tkl', ''], UM: 'en', VG: 'en', VI: 'en', WF: 'wls',
};

export function voiceFor(voices: SpeechSynthesisVoice[], locale: string) {
  const language = locale.split('-')[0];
  const candidates = voices.filter(voice => {
    const tag = voice.lang.replaceAll('_', '-').toLowerCase();
    if (tag.startsWith('zh-') && /-(hk|mo)$/.test(tag)) return language === 'yue';
    return tag.split('-')[0] === language;
  });
  return candidates.find(v => v.lang.replaceAll('_', '-').toLowerCase() === locale.toLowerCase())
    ?? candidates.find(v => v.localService) ?? candidates[0];
}

// Replies correspond to the first greeting in each country's phrasebook.
const replies: Record<string, [string, string]> = {
  BR: ['Tudo bem, e você?', 'I’m good, and you?'],
  CV: ['Tudo dretu!', 'All good!'],
  FR: ['Bonjour, ça va ?', 'Hello, how are you?'],
  MA: ['وعليكم السلام، الحمد لله', 'Peace be upon you too. I’m well, thank God.'],
  IN: ['नमस्ते!', 'Hello!'],
  KR: ['네, 안녕하세요!', 'Oh, hello!'],
  JP: ['こんにちは！', 'Hello!'],
  NZ: ['Kia ora!', 'Hello!'],
  ES: ['Bien, ¿y tú?', 'Good, and you?'],
  PT: ['Bom dia!', 'Good morning!'],
  IT: ['Ciao, come stai?', 'Hi, how are you?'],
  US: ['Pretty good, how about you?', 'A casual reply to a friend.'],
  GB: ['Not too bad, you?', 'A casual way to ask the question back.'],
};

interface Playback {
  index: number;
  slow: boolean;
  word?: [number, number];
}

// Speech engines report words. Pace the printed syllables approximately,
// restarting at each real boundary when the two texts have matching words.
function guide(text: string, native: string, playback?: Playback) {
  if (!playback?.word) return text;
  const words = Array.from(native.matchAll(/[^\s/]+/g));
  const position = playback.word[0];
  const index = words.findIndex(w => position >= w.index && position < w.index + w[0].length);
  const parts = text.split(/([\s/]+)/);
  if (index < 0 || parts.length !== words.length * 2 - 1) return text;
  return parts.map((part, i) => i !== index * 2 ? part :
    <span key={position}>{part.split(/(-)/).map((syllable, j) =>
      j % 2 ? syllable : <span className="spoken-syllable" key={j}
        style={{ animationDelay: (j / 2) * (playback.slow ? 300 : 185) + 'ms' }}>{syllable}</span>)}</span>);
}

export function PhraseBook({ country, icebreakerFirst }: { country: CountryDossier; icebreakerFirst: boolean }) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [playing, setPlaying] = useState<Playback | null>(null);
  const [failed, setFailed] = useState<number | null>(null);
  const [copy, setCopy] = useState<{ index: number; ok: boolean } | null>(null);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const language = languages[country.iso2];

  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance) return;
    const update = () => setVoices(synth.getVoices());
    synth.addEventListener('voiceschanged', update);
    update();
    return () => {
      synth.removeEventListener('voiceschanged', update);
      if (utterance.current) {
        utterance.current = null;
        synth.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!copy) return;
    const timer = window.setTimeout(() => setCopy(null), 2400);
    return () => window.clearTimeout(timer);
  }, [copy]);

  async function copyPhrase(index: number) {
    const phrase = country.phrases[index];
    try {
      await navigator.clipboard.writeText(`${phrase.native} (${phrase.transliteration})`);
      setCopy({ index, ok: true });
    } catch {
      setCopy({ index, ok: false });
    }
  }

  function play(index: number, slow: boolean, voice: SpeechSynthesisVoice) {
    if (utterance.current) {
      utterance.current = null;
      window.speechSynthesis.cancel();
      setPlaying(null);
      if (index === playing?.index && slow === playing.slow) return;
    }
    const text = country.phrases[index].native;
    const speech = new SpeechSynthesisUtterance(text);
    utterance.current = speech;
    speech.voice = voice;
    speech.lang = voice.lang;
    speech.rate = slow ? 0.65 : 1;
    setFailed(null);
    setPlaying({ index, slow });
    speech.onboundary = e => {
      if (utterance.current !== speech || e.name !== 'word') return;
      const start = e.charIndex;
      const length = e.charLength || text.slice(start).match(/^\S+/)?.[0].length || 0;
      setPlaying({ index, slow, word: [start, start + length] });
    };
    function finish(error = false) {
      if (utterance.current !== speech) return;
      utterance.current = null;
      setPlaying(null);
      if (error) setFailed(index);
    }
    speech.onend = () => finish();
    speech.onerror = () => finish(true);
    try {
      window.speechSynthesis.speak(speech);
    } catch {
      finish(true);
    }
  }

  const phrases = Array.from(country.phrases.entries());
  if (icebreakerFirst) phrases.reverse();
  return phrases.map(([index, phrase]) => {
    const code = Array.isArray(language) ? language[index] : language;
    const locale = code ? `${code}-${country.iso2}` : undefined;
    const voice = locale && voiceFor(voices, locale);
    const word = index === playing?.index && playing.word;
    const copied = copy?.index === index && copy.ok;
    const reply = index === 0 && replies[country.iso2];
    return (
      <article key={index} className="atlas-phrase">
        <div className="phrase-actions">
          <h3>{phrase.type === 'greeting' ? 'Say hello' : phrase.type === 'funny' ? 'Local slang' : 'Break the ice'}</h3>
          <button type="button" aria-label={copied ? 'Copied' : `Copy ${phrase.native}`}
            title={copied ? 'Copied' : 'Copy phrase'} onClick={() => copyPhrase(index)}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
          </button>
        </div>
        <p className="phrase-original" dir="auto" lang={locale}>
          {word ? <>{phrase.native.slice(0, word[0])}<mark>{phrase.native.slice(...word)}</mark>{phrase.native.slice(word[1])}</> : phrase.native}
        </p>
        <p className="phrase-guide">{guide(phrase.transliteration, phrase.native, playing?.index === index ? playing : undefined)}</p>
        <p className="phrase-meaning">“{phrase.english}”</p>
        {voice && (
          <div className="phrase-audio">
            {[false, true].map(slow => {
              const active = playing?.index === index && playing.slow === slow;
              const Icon = active ? Square : slow ? Turtle : Play;
              const label = active ? 'Stop' : slow ? 'Slow' : 'Play';
              return (
                <button type="button" key={String(slow)} aria-label={`${label} ${phrase.native}`}
                  onClick={() => play(index, slow, voice)}>
                  <Icon size={15} fill={active || !slow ? 'currentColor' : 'none'} /> {label}
                </button>
              );
            })}
            <small>Synthetic voice · {voice.lang}</small>
          </div>
        )}
        <div role="status" className="phrase-status">
          {copy?.index === index && !copy.ok ? 'Select the phrase to copy it manually.'
            : failed === index ? 'Playback failed. Try another voice in your device settings.'
            : !voice ? (locale ? 'No matching voice on this device.' : 'Audio unavailable for this phrase.') : null}
        </div>
        <p>{phrase.context}</p>
        {reply && <div className="phrase-reply">
          <strong>Try replying</strong> <bdi lang={locale}>{reply[0]}</bdi>
          <p>{reply[1]}</p>
        </div>}
      </article>
    );
  });
}
