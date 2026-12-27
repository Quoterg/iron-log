import { fmt, t } from '../lib/i18n';
import { leftText } from '../lib/totals';

// The day's energy as a sunset (M89, "Rosa molnen"): the sun rises at 0 kcal and has gone down over the
// horizon when the target is reached. Plain shapes and gradients, no filters; colours are the theme's
// (styles.css). Drawn 390 wide with the horizon at the bottom edge; what is below it is the sea.
const R = 164;
const X = 195;
const H = 214;
const CLOUDS: [path: string, opacity: number][] = [
  ['M-70 74C-24 52 34 45 68 59S137 63 160 74C102 84-1 82-70 74Z', 0.3],
  ['M-40 94C-6 78 36 73 62 83S113 86 130 94C88 101 11 100-40 94Z', 0.4],
  ['M210 158C262 134 327 127 366 141S444 146 470 158C405 169 288 166 210 158Z', 0.45],
  ['M250 180C294 162 349 157 382 167S448 171 470 180C415 188 316 186 250 180Z', 0.55],
  ['M-60 182C-18 162 34 156 66 168S129 172 150 182C98 191 3 189-60 182Z', 0.5],
  ['M20 196C54 184 96 180 122 188S173 190 190 196C148 201 71 200 20 196Z', 0.6],
];
/** The sun's glitter on the water, from its own x: [x, y, width, height, opacity]. */
const GLITTER = [
  [-5, 3, 9, 2, 0.72], [0, 8, 8, 2, 0.63], [-11, 14, 21, 2.3, 0.7], [-18, 21, 26, 2.7, 0.45], [-13, 28, 35, 3, 0.31], [-25, 37, 44, 3.5, 0.19],
];

interface Props {
  eaten: number;
  goal: number | null;
  /** The day is over. */
  past: boolean;
}

export function Sunset({ eaten, goal, past }: Props) {
  // Without a target there is no arc to travel: the sun just stands in the afternoon.
  const share = goal ? Math.min(Math.max(eaten / goal, 0), 1) : 0.75;
  const a = Math.PI * (1 - share);
  const x = X + R * Math.cos(a);
  const y = H - R * Math.sin(a);
  const [num, words] = goal ? leftText(eaten, goal, past) : [fmt(Math.round(eaten)), 'kcal'];
  const turn = { transform: `rotate(${share * 180}deg)` };
  return (
    <div class="sky">
      <svg viewBox={`0 0 390 ${H}`} aria-hidden="true">
        <defs>
          <radialGradient id="sun-glow">
            <stop class="glow-stop" offset="0" stop-opacity=".85" />
            <stop class="glow-stop" offset=".35" stop-opacity=".35" />
            <stop class="glow-stop" offset="1" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="shade">
            <stop class="shade-stop" offset=".3" />
            <stop class="shade-stop" offset="1" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="sun-path" gradientUnits="userSpaceOnUse" x1={X - R} x2={Math.max(x, X - R + 1)} y1="0" y2="0">
            <stop class="shine-stop" offset="0" stop-opacity=".15" />
            <stop class="sun-stop" offset="1" />
          </linearGradient>
          <clipPath id="above">
            <path d={`M-900-300H1300V${H}H-900Z`} />
          </clipPath>
        </defs>
        <g clip-path="url(#above)">
          <circle class="turn" style={turn} cx={X - R} cy={H} r="84" fill="url(#sun-glow)" />
        </g>
        {CLOUDS.map(([d, o]) => (
          <path key={d} class="cloud" d={d} opacity={o} />
        ))}
        {/* Behind the number only, so its small words stay readable on the pink; the sun is in front of it. */}
        <ellipse cx={X} cy="146" rx="195" ry="72" fill="url(#shade)" />
        <path class="swell" d={`M62 ${H + 9}q16-1.6 32 0M150 ${H + 16}q26-2.2 52 0M108 ${H + 22}q35-2.8 70 0M243 ${H + 8}q15-1.5 30 0M256 ${H + 23}q36-2.9 72 0M165 ${H + 40}q60-4.5 119 0M108 ${H + 38}q57-4.3 113 0`} />
        <g class="move" style={{ transform: `translateX(${x}px)` }}>
          {GLITTER.map(([gx, gy, w, h, o]) => (
            <rect key={gy} class="shine" x={gx} y={H + gy} width={w} height={h} rx={h / 2} opacity={o} />
          ))}
        </g>
        <path class="horizon" d={`M-900 ${H}H1300`} />
        {goal && (
          <>
            {share < 1 && <path class="arc-left" d={`M${x} ${y}A${R} ${R} 0 0 1 ${X + R} ${H}`} />}
            {share > 0 && <path class="arc" pathLength={100} stroke-dasharray={`${share * 100} 200`} d={`M${X - R} ${H}A${R} ${R} 0 0 1 ${X + R} ${H}`} />}
          </>
        )}
        <g clip-path="url(#above)">
          <circle class="turn sun" style={turn} cx={X - R} cy={H} r="18" />
        </g>
      </svg>
      <div class="hero">
        <h2 class="visually-hidden">{t('energy')}</h2>
        <p>
          <span class="hero-num num">{num}</span> <span class="hero-left num">{words}</span>
        </p>
      </div>
    </div>
  );
}
