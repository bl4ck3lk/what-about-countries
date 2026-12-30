import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PhraseBook, voiceFor } from '../components/PhraseBook';
import { ALL_COUNTRIES, getCountryByIso2, loadDossier, peekDossier } from '../data/countries';

await Promise.all(ALL_COUNTRIES.map(loadDossier));

function voice(lang: string): SpeechSynthesisVoice {
  return { lang, default: false, localService: true, name: lang, voiceURI: lang };
}

const page = (code: string) => renderToStaticMarkup(<PhraseBook country={peekDossier(getCountryByIso2(code)!)!} />);

describe('Phrase audio', () => {
  it('prefers a regional voice and never substitutes another language', () => {
    const voices = [voice('en_US'), voice('pt-PT'), voice('pt_BR')];
    expect(voiceFor(voices, 'pt-BR')).toBe(voices[2]);
    expect(voiceFor(voices, 'ja-JP')).toBeUndefined();
  });

  it('keeps Mandarin and Cantonese voices distinct', () => {
    const voices = [voice('zh-HK'), voice('zh-CN')];
    expect(voiceFor(voices, 'yue-HK')).toBe(voices[0]);
    expect(voiceFor(voices.slice(0, 1), 'zh-CN')).toBeUndefined();
  });

  it('selects the language of each phrase, with a readable fallback when no voice exists', () => {
    const nz = page('NZ');
    expect(nz).toContain('lang="mi-NZ"');
    expect(nz).toContain('lang="en-NZ"');
    expect(nz).toContain('No matching voice');
    expect(nz).toContain(peekDossier(getCountryByIso2('NZ')!)!.phrases[0].transliteration);
    expect(page('CA')).toContain('Audio unavailable for this phrase');
  });
});
