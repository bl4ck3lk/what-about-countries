import { useId } from 'react';
import type { CountryDossier } from '../types/country';

type Place = { country: CountryDossier };
type Palette = [ink: string, sun: string, wash: string, sky: string];

const paper = '#fff1d7';
const palettes: Palette[] = [
  ['#173e5d', '#e75434', '#538e99', '#f7ddb3'],
  ['#7c3426', '#e98542', '#bc5b3f', '#ffd799'],
  ['#0e4755', '#efb340', '#288a80', '#abe0cd'],
  ['#263559', '#fff1be', '#3682a4', '#8acbcf'],
  ['#58334e', '#e97351', '#a25c63', '#f3c198'],
  ['#174938', '#ffad3a', '#649354', '#f7e092'],
  ['#38435e', '#ffa06d', '#737ca6', '#f1cdbb'],
  ['#273c4a', '#fbc25d', '#397289', '#ed9971'],
];

const custom: Record<string, Palette> = {
  JP: ['#1f3d56', '#d93f2b', '#4d8999', '#ffe4c3'],
  MA: ['#65302c', '#ffe396', '#ca593b', '#f6a95e'],
  IS: ['#193853', '#d6ffc8', '#24718f', '#7ac7c1'],
  BR: ['#075044', '#ffb92d', '#32a38d', '#f8e8ad'],
  PE: ['#612c39', '#ef6632', '#c2864d', '#ffdc96'],
  BT: ['#3c4041', '#fe7731', '#628485', '#fad896'],
  NZ: ['#133c43', '#ffbc6a', '#418c8c', '#bcded3'],
  GH: ['#543128', '#f7bd32', '#aa542f', '#f9d18a'],
  CV: ['#203969', '#ff7a3e', '#368faa', '#f6dfa6'],
  PT: ['#213f72', '#f99840', '#648fba', '#ffeab7'],
  FR: ['#253655', '#e95749', '#647c95', '#ffd7b4'],
  IN: ['#442541', '#ff9842', '#aa484e', '#f6cf97'],
  EG: ['#573427', '#fff4c0', '#b86637', '#f5bb66'],
  KR: ['#293958', '#d74a44', '#537c9b', '#ffecce'],
  MX: ['#493546', '#ffbd37', '#cf5857', '#ffd695'],
  VN: ['#143f49', '#fb8956', '#519480', '#ffdd90'],
};

// ISO letters provide a stable edition number for the composition and ink.
function edition(code: string) {
  return (code.charCodeAt(0) - 65) * 26 + code.charCodeAt(1) - 65;
}

function palette({ iso2, lat }: CountryDossier): Palette {
  return custom[iso2] ?? palettes[(edition(iso2) + Math.floor(Math.abs(lat))) % palettes.length];
}

export function countryInk(country: CountryDossier) {
  return palette(country)[0];
}

const birds = 'M0 0q7 -3 12 5q2 -8 10 -9q-8 5 -9 13q-6 -6 -13 -9M32 9q6 -2 9 3q2 -5 8 -5q-5 2 -8 9zM50 -8q6 -2 9 3q2 -5 8 -5q-5 2 -8 9z';
const palm = 'M-4 0Q15 -65 -6 -109Q-15 -104 -20 -79Q-25 -97 -12 -111Q-27 -109 -41 -91Q-38 -113 -16 -116Q-36 -122 -53 -111Q-38 -133 -11 -120Q-20 -139 -35 -141Q-16 -145 -6 -123Q-1 -144 19 -141Q5 -137 0 -122Q29 -140 42 -122Q22 -126 7 -115Q33 -114 33 -90Q24 -105 3 -110Q16 -93 10 -82Q6 -99 -2 -108Q18 -68 6 0Z';
const peaks = 'M-10 118L36 74L71 102L107 62L129 72L182 21L190 30L200 26L259 96L302 48L350 95L387 70L406 83L447 44L490 98V212H-10Z';
const snow = 'M130 71L182 21L190 30L200 26L246 81L202 49L203 67L188 48L174 61L179 40L143 79L156 55ZM279 74L302 48L341 85L305 64L312 77L295 65ZM413 77L447 44L477 82L448 58L438 72L441 61Z';
const waves = 'M0 148H97M114 148H196M384 148H479M154 153H233M321 152H406M50 162H174M255 166H321M405 168H485M176 175H212M83 183H154M315 183H380M195 191H313M23 193H88';
const sail = 'M83 143L116 57V143ZM120 143V77L149 143ZM68 147H160L147 159H82Z';
const tower = 'M100 8L103 26H106Q111 108 141 148H122Q100 98 78 148H59Q89 108 94 26H97ZM82 107H118L100 62Z';

function Landscape({ country, colors }: Place & { colors: Palette }) {
  const { iso2 } = country;
  const seed = edition(iso2);
  const [ink, sun, wash, sky] = colors;
  const sunX = iso2 === 'JP' ? 340 : iso2 === 'MA' ? 305 : 248 + seed % 154;
  const sunY = 54 + (seed * 7) % 46;
  const shift = (seed % 9) * 9;
  const islands = country.region === 'Oceania' || /Caribbean|Indian Ocean/.test(country.subregion)
    || ['CV', 'MV', 'SC', 'MU', 'ST', 'PH', 'ID', 'LK', 'KM'].includes(iso2);

  function terrain() {
    switch (iso2) {
      case 'JP':
        return <>
          <path fill={wash} d="M-10 148Q126 115 201 41L233 41Q318 113 490 146V210H-10Z"/>
          <path fill={paper} d="M135 91Q172 70 201 41L233 41Q263 65 308 86L247 63L261 77L223 54L228 75L209 57L189 77L195 57Z"/>
          <path fill={ink} opacity=".62" d="M217 46L253 89L242 84L260 110L242 96L273 149H430L300 105L238 65Z"/>
          <path fill={ink} d="M0 105Q48 100 62 114T129 124T211 145L0 171ZM480 112Q446 98 426 114T372 121L313 142L480 159Z"/>
          <path fill={wash} d="M0 145H480V200H0Z"/>
          <path d={waves} stroke={paper} fill="none" strokeWidth="2"/>
          <path fill={ink} d="M0 174L78 162L139 167L243 201H0ZM481 164L382 170L312 201H481Z"/>
          <path fill={ink} d="M40 56Q91 69 144 56L139 66L111 71V82H128V88H111L116 169H104L101 88H78L76 168H65L70 88H56V82H70V71L46 66ZM78 72V82H101V72H93V82H88V72Z" fillRule="evenodd"/>
        </>;
      case 'MA':
        return <>
          <path fill={wash} d="M0 120L68 87L99 94L149 64L200 98L244 79L308 111L415 76L480 113V200H0Z"/>
          <path fill={ink} d="M0 121H42V106H69V134H97V114H119V61H124V53H129V42H140V53H145V61H150V117H184V133H197V118H219Q234 79 249 118H270V131H312V114H369V132H404V96H428V111H480V201H0Z"/>
          <path d="M134 43V24M126 61H143M126 100H143M235 112V94" stroke={ink} strokeWidth="3"/>
          <path fill={sun} d="M129 88V77Q134 67 140 77V88ZM111 175V141Q134 111 157 141V175ZM323 141V123H334V141ZM344 141V123H355V141Z"/>
          <path fill={wash} d="M0 151L93 169L210 151L305 177L480 145V201H0Z"/>
          <path fill={ink} d={palm} transform="translate(400 174) scale(.93)"/>
          <path fill={ink} d={palm} transform="translate(369 173) scale(-.55 .55)"/>
          <path d="M0 0H480V201H0ZM29 210H451V131Q451 50 333 32Q268 24 240 5Q212 24 147 32Q29 50 29 131Z" fill={ink} fillRule="evenodd"/>
        </>;
      case 'BR':
        return <>
          <path fill={wash} d="M0 126Q35 92 87 96C106 92 116 46 154 44C190 45 185 119 257 117L351 130H480V200H0Z"/>
          <path fill={ink} d="M0 137C99 136 96 86 115 72Q133 40 154 44Q130 52 134 88T182 137ZM201 140Q267 120 306 102C331 87 359 101 365 122Q375 139 480 114V146Z"/>
          <path d={waves} stroke={paper} fill="none" strokeWidth="2"/>
          <path fill={paper} d="M0 146Q135 131 172 168Q166 190 352 200H0Z"/>
          <path fill={sun} d="M0 153Q130 137 160 170Q165 193 303 200H0Z"/>
          <path fill={ink} d={palm} transform="translate(35 200) scale(-1.25 1.25)"/>
          <path fill={ink} d="M326 200Q307 151 322 133Q353 159 346 197Q348 133 404 93Q402 168 358 200Q402 147 480 153V201Z"/>
        </>;
      case 'PE':
        return <>
          <path fill={wash} d={peaks}/>
          <path fill={ink} d="M0 130Q86 123 138 77C167 64 180 32 194 32Q212 33 237 91L273 135L480 94V201H0Z"/>
          {Array.from({ length: 6 }, (_, i) => <path key={i} d="M-10 111H91V122H125V133H201V148H261V121H313V109H375V92H481" fill="none" stroke={sky} strokeWidth="4" transform={`translate(${-i * 5} ${i * 13})`}/>)}
          <path fill={ink} d="M0 167L94 151L132 160L185 201H0ZM480 129L392 163L307 201H480Z"/>
        </>;
      case 'GH':
        return <>
          <path fill={wash} d="M0 130Q100 71 250 125Q413 86 480 107V201H0Z"/>
          <path fill={ink} d="M0 146Q130 125 265 147T480 132V201H0Z"/>
          <path fill={ink} d={palm} transform="translate(110 155) scale(.99)"/>
          <path fill={ink} d={palm} transform="translate(63 149) scale(-.67 .67)"/>
          {Array.from({ length: 13 }, (_, i) => <g key={i} transform={`translate(${i * 40} 161)`}>
            <path d="M0 20L20 0L40 20L20 40Z" fill={i % 2 ? sun : wash}/>
            <path d="M11 20L20 11L29 20L20 29Z" fill={ink}/>
          </g>)}
        </>;
      case 'IN':
        return <>
          <path fill={wash} d="M0 109Q70 98 110 111T289 117T482 117V201H0Z"/>
          <path fill={ink} d="M0 130H63V54H72V130H93V91H117V74H132C111 47 161 35 163 14C168 33 214 51 195 74H210V91H234V130H255V54H264V130H480V140H0Z"/>
          <path fill={sky} d="M143 131V110Q143 97 163 87Q183 97 183 110V131ZM99 122V103Q105 92 111 103V122ZM216 122V103Q222 92 228 103V122Z"/>
          <path fill={ink} d="M61 50Q60 42 67 34Q75 42 74 50ZM253 50Q252 42 259 34Q267 42 266 50Z"/>
          <path d={waves} fill="none" stroke={sky} strokeWidth="2"/>
          <path fill={ink} d="M0 140L131 148L231 200H0ZM480 140L373 179L328 201H480Z"/>
        </>;
      case 'FR':
      case 'PT':
      case 'IT':
      case 'TR':
      case 'ES':
      case 'GR':
      case 'MT':
      case 'MC':
      case 'HR':
      case 'ME':
      case 'CY':
      case 'SM':
        return <>
          <path fill={wash} d="M0 135V86Q142 44 261 116Q360 155 480 104V201H0Z"/>
          {iso2 === 'FR' && <path d={tower} fill={ink} fillRule="evenodd"/>}
          {Array.from({ length: 13 }, (_, i) => {
            const y = 75 + (seed * (i + 7) * 13) % 35 + i * 3;
            return <g key={i} transform={`translate(${i * 24} ${y})`}>
              <path fill={i % 3 ? paper : sky} d="M0 0H24V72H0Z"/>
              <path fill={i % 2 ? ink : sun} d="M-1 0L6 -9H19L25 0Z"/>
              <path fill={ink} d="M4 6H9V15H4ZM14 6H19V15H14ZM4 22H9V31H4ZM14 22H19V31H14Z"/>
            </g>;
          })}
          <path fill={wash} d="M0 147H480V200H0Z"/>
          <path fill={ink} d="M0 135L261 144L321 164L0 176Z"/>
          <path d={sail} fill={ink} transform="translate(298 53) scale(.7)"/>
          <path d={waves} fill="none" stroke={paper} strokeWidth="2"/>
        </>;
      case 'EG':
      case 'AE':
      case 'OM':
      case 'SA':
      case 'JO':
      case 'KW':
      case 'QA':
      case 'NA':
      case 'MR':
      case 'LY':
      case 'DZ':
      case 'NE':
      case 'EH':
      case 'TD':
      case 'SD':
      case 'TN':
        return <>
          {iso2 === 'EG' && <>
            <path fill={wash} d="M0 141L122 29L230 141ZM164 141L235 67L306 141Z"/>
            <path fill={ink} d="M122 29L135 141H230ZM235 67L249 141H306Z"/>
          </>}
          <path fill={wash} d={`M0 ${97 + shift}Q139 160 280 115T485 98V201H0Z`}/>
          <path fill={ink} opacity=".6" d="M213 145Q373 106 409 89Q346 133 279 163Z"/>
          <path fill={ink} d="M0 124Q81 115 214 156T480 137V201H0Z"/>
          <path fill={wash} d="M0 124Q81 115 214 156Q122 145 62 201H0Z"/>
          <path fill={ink} d={palm} transform={`translate(${345 + shift} 175) scale(.63)`}/>
        </>;
      case 'KR':
      case 'CN':
      case 'TH':
      case 'KH':
      case 'TW':
      case 'VN':
      case 'MM':
      case 'LA':
        return <>
          <path fill={wash} d="M-10 130Q83 10 176 95Q195 55 272 95Q292 53 318 95Q411 139 481 79V201H0Z"/>
          <path fill={ink} d="M0 92L65 122L166 128L220 140L137 176L0 157ZM481 106L401 127L361 128L316 141H481Z"/>
          <g transform={`translate(${80 + shift} 134)`} fill={ink}>
            {[1, .8, .6].map((scale, i) => <path key={scale} transform={`translate(0 ${-i * 29}) scale(${scale})`} d="M-29 0V-27Q-49 -27 -58 -42Q-33 -37 0 -67Q33 -37 58 -42Q49 -27 29 -27V0Z"/>)}
          </g>
          <path d={waves} fill="none" stroke={paper} strokeWidth="2"/>
          <path d={sail} fill={ink} transform="translate(203 104) scale(.41)"/>
        </>;
      case 'IS':
      case 'BT':
      case 'NZ':
      case 'AQ':
      case 'NP':
      case 'CH':
      case 'GL':
      case 'NO':
      case 'AT':
      case 'CA':
      case 'CL':
      case 'KG':
      case 'TJ':
      case 'SJ':
      case 'LI':
      case 'BV':
      case 'GS':
      case 'HM':
      case 'TF':
        return <>
          {iso2 === 'IS' && <path fill={sun} opacity=".7" d="M0 6Q100 70 190 28T380 0Q280 6 240 51T0 47Z"/>}
          <g transform={`translate(-${shift} 0) scale(1.16 1)`}>
            <path fill={wash} d={peaks}/>
            <path fill={paper} d={snow}/>
          </g>
          <path fill={ink} d="M-5 56L67 92L83 116L225 140L-5 176ZM485 74L417 97L373 124L287 142L485 164Z"/>
          <path fill={wash} d="M0 141H480V200H0Z"/>
          <path d={waves} stroke={paper} fill="none" strokeWidth="2"/>
          <path fill={ink} d="M0 148L140 189L270 201H0ZM480 163L385 186L313 201H480Z"/>
          {iso2 === 'BT' && <g transform="rotate(-9 210 40)">
            <path d="M-15 3Q220 91 502 10" stroke={ink} strokeWidth="2" fill="none"/>
            {Array.from({length: 19}, (_, i) => <rect key={i} x={i * 24} y={49 - ((i - 10) ** 2 * .4)} width="17" height="25" fill={[sun, paper, ink, wash][i % 4]}/>)}
          </g>}
          {iso2 === 'NZ' && <path fill={ink} d="M-5 200V118L41 142L9 86L47 115L31 65L60 96L67 60L80 114L99 89L94 137L126 102L113 148L156 124L117 171L175 154L114 197Z"/>}
        </>;
    }
    if (islands) return <>
      <path fill={wash} d="M0 128H480V201H0Z"/>
      {['MV', 'TV', 'MH', 'KI', 'BS', 'CC', 'IO', 'TK', 'UM', 'TC'].includes(iso2)
        ? <path fill={ink} d="M222 128Q312 103 389 120L480 117V128Z"/>
        : <path fill={ink} transform={`translate(${shift} 0)`} d="M148 128L187 118L221 95L240 102L268 76L296 95L308 90L341 118L384 128Z"/>}
      <path d={waves} fill="none" stroke={paper} strokeWidth="2"/>
      <path fill={ink} d="M0 141Q130 163 209 201H0Z"/>
      {(iso2 === 'CV' || seed % 3 !== 1) && <path fill={ink} d={sail} transform={`translate(${iso2 === 'CV' ? 0 : 58 + shift / 2} 0)`}/>}
      {iso2 !== 'CV' && <path d={palm} fill={ink} transform={`translate(${36 + shift} 171) scale(-1 1)`}/>}
    </>;
    return <>
      <path fill={wash} d={`M0 ${105 - shift}Q89 108 218 109T482 ${58 + shift}V201H0Z`}/>
      <path fill={ink} opacity=".55" d={`M0 115Q91 ${45 + shift} 265 123T480 115V201H0Z`}/>
      <path fill={ink} d={`M0 158Q140 ${84 + shift} 275 148T480 126V201H0Z`}/>
      <path fill={sky} d="M197 131Q335 143 235 155T311 201H226Q129 173 220 155T197 131Z"/>
      {Array.from({length: 5}, (_, i) => <path key={i} transform={`translate(0 ${i * 6})`} fill="none" stroke={wash} strokeWidth="2" d="M0 160Q93 147 185 171M306 183Q351 149 480 144"/>)}
    </>;
  }

  return <>
    <rect width="480" height="200" fill={sky}/>
    <circle cx={sunX} cy={sunY} r={34 + seed % 22} fill={sun}/>
    <path d="M0 47H89L70 50H0ZM22 57H142L84 60H19ZM337 83H480V87ZM252 92H409L375 95Z" fill={paper} opacity=".65"/>
    {terrain()}
    <path d={birds} transform={`translate(${iso2 === 'MA' ? 170 : 20 + seed % 40} ${27 + seed % 26}) scale(.72)`} fill={ink}/>
  </>;
}

export function CountryArt({ country }: Place) {
  const id = useId();
  const colors = palette(country);
  return <svg viewBox="0 0 480 200" width="100%" style={{ display: 'block' }} aria-hidden="true">
    <pattern id={id} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(33)">
      <circle cx="2" cy="2" r="1.05" fill={colors[0]}/>
    </pattern>
    <Landscape country={country} colors={colors}/>
    <rect width="480" height="200" fill={`url(#${id})`} opacity=".16"/>
  </svg>;
}

export function MediaArt({ country, kind }: Place & { kind: 'movie' | 'book' | 'song' }) {
  const [ink, sun, wash, sky] = palette(country);
  const angle = edition(country.iso2) % 45;
  return <svg viewBox={kind === 'song' ? '0 0 100 100' : '0 0 100 150'} width="100%" style={{display: 'block'}} aria-hidden="true">
    <rect width="100" height="150" fill={kind === 'movie' ? ink : sky}/>
    {kind === 'movie' && <>
      <svg x="6" y="8" width="88" height="102" viewBox="0 0 480 200" preserveAspectRatio="xMidYMid slice">
        <Landscape country={country} colors={[ink, sun, wash, sky]}/>
      </svg>
      <path d="M0 89L43 106L100 70V150H0Z" fill={ink}/>
      <path d="M48 106L52 106L73 150H24Z" fill={sky}/>
    </>}
    {kind === 'book' && <>
      <g transform={`rotate(${angle - 35} 50 75)`}>
        <circle cx="64" cy="62" r="36" fill={sun}/>
        {Array.from({ length: 7 }, (_, i) => <path key={i} transform={`translate(0 ${i * 10})`} d="M-35 38Q60 132 138 0" stroke={i % 3 ? ink : wash} strokeWidth="5" fill="none"/>)}
      </g>
      <rect width="8" height="150" fill={ink}/>
      <path d="M12 0V150" stroke={ink} strokeWidth="1"/>
    </>}
    {kind === 'song' && <>
      <path d="M0 0H100L0 100Z" fill={wash}/>
      <circle cx="50" cy="50" r="44" fill={ink}/>
      {[23, 27, 31, 35, 39].map((r) => <circle key={r} cx="50" cy="50" r={r} fill="none" stroke={sky} opacity=".4"/>)}
      <circle cx="50" cy="50" r="18" fill={sun}/>
      <circle cx="50" cy="50" r="3" fill={ink}/>
    </>}
  </svg>;
}

export function StampArt({ country, date }: Place & { date?: string }) {
  const id = useId();
  const ink = countryInk(country);
  const seed = edition(country.iso2);
  const name = country.name.toUpperCase();
  const local = country.nativeName.split(' / ').find(value => value !== country.name) ?? country.nativeName;
  return <svg viewBox="0 0 160 160" width="100%" style={{display: 'block'}} aria-hidden="true">
    <g fill={ink} transform={`rotate(${seed % 15 - 7} 80 80)`} textAnchor="middle" fontFamily="var(--sans, sans-serif)" fontWeight="700">
      <circle cx="80" cy="80" r="76" fill="none" stroke={ink} strokeWidth="3" strokeDasharray="71 1 19 2 87 1"/>
      <circle cx="80" cy="80" r="71" fill="none" stroke={ink}/>
      <circle cx="80" cy="80" r="51" fill="none" stroke={ink} strokeWidth="1.5"/>
      <path id={id} d="M21 80A59 59 0 0 1 139 80" fill="none"/>
      <path id={id + '-local'} d="M15 80A65 65 0 0 0 145 80" fill="none"/>
      <text fontSize={Math.min(15, 224 / name.length)} letterSpacing={name.length < 15 ? 1.6 : 0}>
        <textPath href={`#${id}`} startOffset="50%">{name}</textPath>
      </text>
      <text fontSize={Math.min(15, 250 / local.length)}>
        <textPath href={`#${id}-local`} startOffset="50%">{local}</textPath>
      </text>
      <text x="80" y="52" fontSize="17" letterSpacing="2">{country.iso2}</text>
      <svg x="33" y="58" width="94" height="40" viewBox="0 0 480 200">
        <Landscape country={country} colors={[ink, ink, ink + '80', 'none']}/>
      </svg>
      <text x="80" y="114" fontSize="10" fontFamily="var(--mono, monospace)">{date ?? '✦'}</text>
    </g>
  </svg>;
}
