import type { Zone } from './homePlanner';

// Small plan-view symbols. These are illustrative, not furniture specifications.
// Each symbol faces the passage from the left wing. The renderer reflects it
// for the opposite wing and scales it uniformly to leave room for the door.
const bed = `<rect x="4" y="7" width="71" height="51" rx="2"/>
  <path d="M9 7V58 M29 7V58 M34 7V58 M35 47L46 58"/>
  <rect x="13" y="11" width="12" height="19" rx="3"/>
  <rect x="13" y="35" width="12" height="19" rx="3"/>
  <rect x="4" y="-12" width="15" height="15"/><circle cx="11.5" cy="-4.5" r="4"/>
  <rect x="4" y="62" width="15" height="15"/><circle cx="11.5" cy="69.5" r="4"/>`;
const sofa = `<rect x="1" y="1" width="28" height="82" rx="5"/>
  <path d="M9 1V83M9 9H29M9 31H29M9 53H29M9 75H29"/>
  <rect x="43" y="20" width="24" height="45" rx="6" fill="#f4eddd"/>
  <circle cx="55" cy="32" r="6"/><path d="M49 53h12v5H49Z"/>
  <rect x="80" y="22" width="8" height="42"/><path d="M78 28V58"/>`;
const kitchen = `<path d="M1 1H84V20H20V66H1Z" fill="#e4ece8"/>
  <rect x="26" y="4" width="25" height="13" rx="2"/>
  <circle cx="38" cy="11" r="1.4"/><path d="M36 2v7h3"/>
  <rect x="4" y="23" width="13" height="25"/>
  <circle cx="10.5" cy="29" r="4"/><circle cx="10.5" cy="41" r="4"/>
  <rect x="58" y="1" width="26" height="19"/><path d="M60 18L82 3"/>
  <rect x="40" y="38" width="43" height="20" rx="2"/>
  <path d="M46 38v-6h11v6M65 38v-6h11v6M46 58v6h11v-6M65 58v6h11v-6"/>`;
const bath = `<rect x="1" y="1" width="35" height="36" fill="#eef5f3"/>
  <path d="M1 1L36 37M36 1L1 37"/><circle cx="18" cy="19" r="3"/>
  <rect x="45" y="1" width="20" height="7" rx="1"/>
  <path d="M47 8V21a8 8 0 0 0 16 0V8Z"/>
  <rect x="74" y="1" width="25" height="19" rx="2"/><ellipse cx="86.5" cy="11" rx="9" ry="6"/>`;
const puja = `<path d="M1 1h80v17H1ZM7 18v6h68v-6M13 24v5h56v-5"/>
  <circle cx="11" cy="9" r="4"/><circle cx="71" cy="9" r="4"/>
  <path d="M41 16Q30 5 41 1Q52 5 41 16M41 16Q25 17 25 6Q36 6 41 16M41 16Q57 17 57 6Q46 6 41 16"/>`;
const office = `<rect x="1" y="1" width="75" height="30"/>
  <rect x="22" y="6" width="30" height="5"/><rect x="25" y="16" width="24" height="9" rx="1"/>
  <rect x="26" y="34" width="22" height="18" rx="6"/><path d="M24 46Q37 59 50 46M7 5h9v18H7Z"/>`;
const car = `<rect x="4" y="2" width="47" height="103" rx="12"/>
  <path d="M8 32Q27 24 47 32L42 46H13ZM8 89L13 74H42L47 89Q27 94 8 89Z" fill="#dae4e1"/>
  <path d="M9 40L12 48V70L9 78ZM46 40L43 48V70L46 78ZM11 7H19M36 7H44M12 99H20M35 99H43"/>
  <path d="M4 37L1 40H4M51 37L54 40H51"/>`;
const stair = `<rect x="1" y="1" width="90" height="78"/>
  <path d="M1 19H91M43 19V79M49 19V79${Array.from({ length: 7 }, (_, i) => `M1 ${26 + i * 7}h42m6 0h42`).join('')}"/>
  <path d="M22 74V10H71V69M65 61L71 70L77 61" stroke="#156259" stroke-width="2"/>`;
const symbols: Partial<Record<Zone, [number, number, string]>> = {
  bedroom: [80, 90, `<g transform="translate(0 12)">${bed}</g>`],
  masterBedroom: [80, 90, `<g transform="translate(0 12)">${bed}</g>`],
  kitchen: [86, 68, kitchen],
  livingRoom: [90, 84, sofa],
  toilet: [100, 38, bath],
  pujaRoom: [82, 30, puja],
  studyRoom: [78, 55, office],
  parking: [55, 107, car],
  staircase: [92, 80, stair],
};

export function furniture(kind: Zone, x: number, y: number, w: number, h: number, reflect: boolean) {
  const symbol = symbols[kind];
  if (!symbol || w < 8 || h < 8) return '';
  const [sw, sh, body] = symbol;
  const scale = Math.min(w / sw, h / sh);
  const left = x + (w + (reflect ? 1 : -1) * sw * scale) / 2;
  return `<g transform="translate(${left} ${y + (h - sh * scale) / 2}) scale(${reflect ? -scale : scale} ${scale})" fill="none" stroke="#637472" stroke-width="1.35" stroke-linejoin="round">${body}</g>`;
}
