import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CountryDossier } from '../components/CountryDossier';
import { voiceFor } from '../components/PhraseBook';
import { ALL_COUNTRIES, getCountryByIso2, loadDossier } from '../data/countries';
import type { FocusSection } from '../data/explore';

// The panel shows a page at once only if its region file has loaded.
await Promise.all(ALL_COUNTRIES.map(loadDossier));

function voice(lang: string): SpeechSynthesisVoice {
  return { lang, default: false, localService: true, name: lang, voiceURI: lang };
}

function page(code: string, focusSection?: FocusSection) {
  return renderToStaticMarkup(
    <CountryDossier country={getCountryByIso2(code)!} exploredIso2s={new Set([code])}
      onClose={() => {}} onSelectCountry={() => {}}
      sheetPosition="half" onSheetPositionChange={() => {}} focusSection={focusSection} />
  );
}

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
    expect(nz).toContain(getCountryByIso2('NZ')!.hello.transliteration);
    expect(page('CA')).toContain('Audio unavailable for this phrase');
  });
});

describe('Discovery answers', () => {
  it('opens with the requested phrase or story', () => {
    const japan = page('JP', 'icebreaker');
    expect(japan.indexOf('お疲れ様です')).toBeGreaterThan(0);
    expect(japan.indexOf('Break the ice')).toBeLessThan(japan.indexOf('Say hello'));
    const peru = page('PE', 'fact');
    expect(peru.indexOf('Did you know?')).toBeGreaterThan(0);
    expect(peru.indexOf('Did you know?')).toBeLessThan(peru.indexOf('Through local eyes'));
    expect(peru.indexOf('Did you know?')).toBeLessThan(peru.indexOf('Say hello'));
  });

  it('shows the selected song and external link before the phrasebook', () => {
    const pageHtml = page('CV', 'song');
    expect(pageHtml).toContain('<h4>Sodade</h4>');
    expect(pageHtml).toContain('https://music.youtube.com/watch?v=ku_WZoTtT8Q');
    expect(pageHtml.indexOf('YouTube Music')).toBeLessThan(pageHtml.indexOf('Say hello'));
  });
});
