// Token Sweater: an ugly Christmas sweater knitted from your AI coding bill.
// Every stitch is a cell on a 72 x 76 grid. The inputs set an "ugliness" between 0 and 1,
// which decides how many colours clash, which motifs appear and how much gets glued on top.
import './style.css';

type Bitmap = readonly string[];
type State = { spend: number; waste: number; agents: number; knit: number; line1: string; line2: string };

const W = 72;
const H = 76;
const C = 10; // logical pixels per stitch

const EMPTY = 0;
const BODY = 1;
const SLEEVE_L = 2;
const SLEEVE_R = 3;
const RIB = 4;
const COLLAR = 5;

const BODY_X0 = 18;
const BODY_X1 = 54; // exclusive
const BODY_W = BODY_X1 - BODY_X0;
const TOP = 10;
const HEM = 70;
const CUFF = 58;
const SLEEVE_END = 62;

// ---------- 3 x 5 knitting font ----------
const FONT: Record<string, Bitmap> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'], D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'], H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'], J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'], N: ['##.', '#.#', '#.#', '#.#', '#.#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'], P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'], R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'], T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'], V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#.#', '#.#', '###', '###', '#.#'], X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'], Z: ['###', '..#', '.#.', '#..', '###'],
  '0': ['###', '#.#', '#.#', '#.#', '###'], '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'], '3': ['##.', '..#', '.#.', '..#', '##.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'], '5': ['###', '#..', '##.', '..#', '##.'],
  '6': ['.##', '#..', '###', '#.#', '###'], '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'], '9': ['###', '#.#', '###', '..#', '##.'],
  $: ['.####', '#.#..', '.###.', '..#.#', '####.'], '%': ['##..#', '##.#.', '..#..', '.#.##', '#..##'],
  '/': ['..#', '..#', '.#.', '#..', '#..'], '!': ['.#.', '.#.', '.#.', '...', '.#.'],
  '?': ['##.', '..#', '.#.', '...', '.#.'], '.': ['...', '...', '...', '...', '.#.'],
  ',': ['...', '...', '...', '.#.', '#..'], '-': ['...', '...', '###', '...', '...'],
  '+': ['...', '.#.', '###', '.#.', '...'], ':': ['...', '.#.', '...', '.#.', '...'],
  ' ': ['..', '..', '..', '..', '..'],
};

// ---------- motifs: '#' main motif colour, 'o' second colour ----------
const SNOWFLAKE: Bitmap = ['...#...', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '...#...'];
const TOKEN: Bitmap = ['..###..', '.#####.', '##...##', '###.###', '###.###', '.##.##.', '..###..'];
const TREE: Bitmap = ['...#...', '..###..', '.#####.', '..###..', '.#####.', '#######', '...o...'];
const SPARKLE: Bitmap = ['...#...', '...#...', '..###..', '#######', '..###..', '...#...', '...#...'];
const HEART: Bitmap = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...', '.......'];
const MINI_BOT: Bitmap = ['..o..', '#####', '#o#o#', '#####', '.#.#.'];
const ROBO_DEER: Bitmap = [
  '#.#.....#.#',
  '.#.......#.',
  '.##.....##.',
  '..#######..',
  '..#o###o#..',
  '..#######..',
  '...##o##...',
  '...#####...',
  '.#########.',
  '.#.#####.#.',
  '...#...#...',
];

const CLASSIC = ['#a3202b', '#1d4d34', '#f3ecdc', '#1e2f57'];
const MID = ['#e0a526', '#6b4226', '#3f8fd2', '#c94f7c', '#7a9a3a'];
const CLASH = ['#39ff14', '#ff2bd6', '#ff7a00', '#00e5ff', '#b388ff', '#d4ff00', '#ff1744'];
const BULBS = ['#ff1744', '#ffd600', '#00e5ff', '#76ff03', '#ff2bd6', '#ff9100'];

const VERDICTS: ReadonlyArray<[number, string]> = [
  [0.2, 'Grandma approved'],
  [0.4, 'Office party safe'],
  [0.6, 'Questionable'],
  [0.8, 'Festive crime'],
  [1.01, 'Context window overflow'],
];

// ---------- helpers ----------
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], rnd: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number): number => clamp(Math.round(amount < 0 ? v * (1 + amount) : v + (255 - v) * amount), 0, 255);
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `rgb(${r},${g},${b})`;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

function ugliness(s: State): number {
  const uWaste = s.waste / 90;
  const uSpend = Math.log10(1 + s.spend) / Math.log10(2001);
  const uAgents = (s.agents - 1) / 11;
  return clamp(0.55 * uWaste + 0.3 * uSpend + 0.15 * uAgents, 0, 1);
}

function cleanLine(text: string): string {
  return text
    .toUpperCase()
    .split('')
    .filter((ch) => ch in FONT)
    .join('')
    .slice(0, 9);
}

function glyph(ch: string): Bitmap {
  return FONT[ch] ?? FONT[' '] ?? [];
}

function textBitmap(text: string): Bitmap {
  const rows = ['', '', '', '', ''];
  [...text].forEach((ch, i) => {
    const g = glyph(ch);
    for (let r = 0; r < 5; r++) rows[r] += (i > 0 ? '.' : '') + (g[r] ?? '');
  });
  return rows;
}

// Drops letters from the end until the line fits across the chest.
function fitLine(text: string): string {
  let t = text;
  while (t.length > 0 && (textBitmap(t)[0] ?? '').length > BODY_W) t = t.slice(0, -1);
  return t;
}

function scaleBitmap(bm: Bitmap, k: number): Bitmap {
  const out: string[] = [];
  for (const row of bm) {
    const wide = [...row].map((ch) => ch.repeat(k)).join('');
    for (let i = 0; i < k; i++) out.push(wide);
  }
  return out;
}

// ---------- the sweater shape ----------
const region = new Uint8Array(W * H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    let r = EMPTY;
    const dx = Math.abs(x - 35.5);
    if (y >= TOP && x >= BODY_X0 && x < BODY_X1) {
      if (y < TOP + 6 && dx < 7 - (y - TOP) * 1.2) r = EMPTY;
      else if (y < TOP + 7 && dx < 9.5 - (y - TOP) * 1.2) r = COLLAR;
      else if (y >= HEM) r = RIB;
      else r = BODY;
    } else if (y >= TOP && y <= SLEEVE_END) {
      const t = (y - TOP) * 0.28;
      const left = BODY_X0 - t;
      const right = BODY_X1 - 1 + t;
      if (Math.abs(x - left) <= 5.2) r = y >= CUFF ? RIB : SLEEVE_L;
      if (Math.abs(x - right) <= 5.2) r = y >= CUFF ? RIB : SLEEVE_R;
    }
    region[y * W + x] = r;
  }
}

const regionAt = (x: number, y: number): number =>
  x < 0 || y < 0 || x >= W || y >= H ? EMPTY : (region[y * W + x] ?? EMPTY);

function sleeveCenter(y: number, side: 'L' | 'R'): number {
  const t = (y - TOP) * 0.28;
  return side === 'L' ? BODY_X0 - t : BODY_X1 - 1 + t;
}

// ---------- knitting ----------
type Knit = { grid: Uint8Array; palette: string[]; u: number; seed: number };

function knit(s: State): Knit {
  const u = ugliness(s);
  const seed = (s.spend * 73856093) ^ (s.waste * 19349663) ^ (s.agents * 83492791) ^ (s.knit * 2654435761);
  const rnd = mulberry32(seed);
  const grid = new Uint8Array(W * H);

  // Palette: tasteful when cheap, neon when wasteful.
  const n = 3 + Math.round(u * 5);
  const main =
    u > 0.5 && rnd() < u ? (shuffle(CLASH, rnd)[0] as string) : (shuffle([CLASSIC[0], CLASSIC[1], CLASSIC[3]], rnd)[0] as string);
  const pools = u > 0.6 ? [CLASH, MID, CLASSIC] : u > 0.35 ? [CLASSIC, MID, CLASH] : [CLASSIC, MID];
  const candidates = pools.flatMap((p) => shuffle(p, rnd)).filter((c) => c !== main);
  const palette = [main];
  if (u < 0.5) palette.push('#f3ecdc');
  for (const c of candidates) {
    if (palette.length >= n) break;
    if (!palette.includes(c)) palette.push(c);
  }
  const acc = (i: number): number => 1 + (((i % (palette.length - 1)) + palette.length - 1) % (palette.length - 1));
  const wild = (): number => 1 + Math.floor(rnd() * (palette.length - 1));
  // A colour that stays readable on top of palette[bg].
  const far = (bg: number): number => {
    const base = luminance(palette[bg] ?? '#000000');
    const options = palette
      .map((_, i) => i)
      .filter((i) => i !== bg && Math.abs(luminance(palette[i] ?? '#000000') - base) > 0.3);
    if (options.length === 0) {
      palette.push(base > 0.5 ? '#1b1712' : '#f3ecdc');
      return palette.length - 1;
    }
    return options[Math.floor(rnd() * options.length)] ?? 0;
  };

  const put = (x: number, y: number, ci: number, allowTrim = false): void => {
    const r = regionAt(x, y);
    if (r === EMPTY) return;
    if (!allowTrim && (r === RIB || r === COLLAR)) return;
    grid[y * W + x] = ci;
  };
  const stamp = (bm: Bitmap, x0: number, y0: number, colors: Record<string, number>): void => {
    bm.forEach((row, ry) => {
      [...row].forEach((ch, rx) => {
        const ci = colors[ch];
        if (ci !== undefined) put(x0 + rx, y0 + ry, ci);
      });
    });
  };
  const bodyRows = (y0: number, y1: number, ci: number): void => {
    for (let y = y0; y <= y1; y++) for (let x = BODY_X0; x < BODY_X1; x++) put(x, y, ci);
  };

  // Dropped stitches, knitted first so the lettering and motifs stay on top.
  const noise = u * u * 0.09;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (regionAt(x, y) !== EMPTY && rnd() < noise) put(x, y, wild());
    }
  }

  // Yoke: a band of motifs under the collar.
  const yokeBg = u > 0.5 ? acc(2) : 0;
  bodyRows(15, 23, yokeBg);
  const yokeMotifs = u < 0.4 ? [SNOWFLAKE] : u < 0.7 ? [SNOWFLAKE, TOKEN] : [TOKEN, SPARKLE, TREE, HEART];
  for (let k = 0; k < 4; k++) {
    const motif = yokeMotifs[k % yokeMotifs.length] ?? SNOWFLAKE;
    const ink = u > 0.5 ? far(yokeBg) : acc(0);
    stamp(motif, BODY_X0 + 1 + k * 9, 16, { '#': ink, o: acc(1) });
  }

  // Zigzag.
  for (let x = BODY_X0; x < BODY_X1; x++) {
    if (x % 4 === 1) put(x, 25, acc(1));
    if (x % 4 === 0 || x % 4 === 2) put(x, 26, acc(1));
  }

  // Chest lettering.
  const spendText = `$${s.spend}/MO`;
  const wasteText = `${s.waste}% WASTE`;
  const lines = [cleanLine(s.line1) || cleanLine(spendText), cleanLine(s.line2) || cleanLine(wasteText)].map(fitLine);
  let textBg = 0;
  if (u > 0.6) {
    textBg = palette.reduce((best, c, i) => (luminance(c) < luminance(palette[best] ?? '#ffffff') ? i : best), 0);
    bodyRows(28, 41, textBg);
  }
  lines.forEach((text, li) => {
    const bm = textBitmap(text);
    const width = (bm[0] ?? '').length;
    const x0 = BODY_X0 + Math.floor((BODY_W - width) / 2);
    const y0 = 29 + li * 7 + (u > 0.88 && li === 1 ? 1 : 0);
    if (u > 0.6) {
      let cx = x0;
      for (const ch of text) {
        stamp(glyph(ch), cx, y0, { '#': far(textBg) });
        cx += (glyph(ch)[0] ?? '').length + 1;
      }
    } else {
      stamp(bm, x0, y0, { '#': acc(0) });
    }
  });

  // Dotted divider.
  for (let x = BODY_X0; x < BODY_X1; x++) if (x % 3 === 1) put(x, 43, acc(2));

  // Centrepiece.
  const deer = { '#': acc(0), o: palette.includes('#a3202b') ? palette.indexOf('#a3202b') : acc(1) };
  if (u < 0.45) {
    stamp(ROBO_DEER, BODY_X0 + 12, 47, deer);
    stamp(TREE, BODY_X0 + 2, 50, { '#': acc(1), o: acc(2) });
    stamp(TREE, BODY_X0 + 27, 50, { '#': acc(1), o: acc(2) });
  } else if (u < 0.75) {
    stamp(ROBO_DEER, BODY_X0 + 12, 47, deer);
    stamp(TOKEN, BODY_X0 + 2, 49, { '#': acc(2) });
    stamp(TOKEN, BODY_X0 + 27, 49, { '#': acc(2) });
    stamp(SPARKLE, BODY_X0 + 3, 58 - 1, { '#': acc(3) });
  } else {
    const dollar = scaleBitmap(FONT['$'] ?? [], 2);
    stamp(dollar, BODY_X0 + 13, 49, { '#': far(0) });
    stamp(ROBO_DEER, BODY_X0 + 1, 49, { '#': far(0), o: wild() });
    stamp(ROBO_DEER, BODY_X0 + 24, 49, { '#': far(0), o: wild() });
  }

  // One little robot per agent along the hem, extras climb the sleeves.
  const onBody = Math.min(s.agents, 6);
  const startX = BODY_X0 + Math.floor((BODY_W - onBody * 6 + 1) / 2);
  for (let i = 0; i < onBody; i++) {
    stamp(MINI_BOT, startX + i * 6, 63, { '#': u > 0.6 ? far(0) : acc(0), o: acc(1) });
  }
  for (let i = 0; i < s.agents - 6; i++) {
    const side = i % 2 === 0 ? 'L' : 'R';
    const y = 22 + Math.floor(i / 2) * 7;
    stamp(MINI_BOT, Math.round(sleeveCenter(y, side)) - 2, y, { '#': wild(), o: acc(1) });
  }

  // Sleeves: stripes, mismatched when it gets bad.
  const stripe = acc(1);
  for (let y = TOP + 6; y < CUFF; y++) {
    for (let x = 0; x < W; x++) {
      const r = regionAt(x, y);
      if (r !== SLEEVE_L && r !== SLEEVE_R) continue;
      if (grid[y * W + x] !== 0) continue;
      if (r === SLEEVE_R && u > 0.55) {
        if ((x + y) % 2 === 0 && y % 6 < 3) put(x, y, acc(2));
      } else if ((y - TOP) % 6 < 2) {
        put(x, y, stripe);
      }
    }
  }
  if (u > 0.65) {
    stamp(SPARKLE, Math.round(sleeveCenter(40, 'L')) - 3, 37, { '#': acc(3) });
    stamp(TOKEN, Math.round(sleeveCenter(40, 'R')) - 3, 37, { '#': acc(0) });
  }

  // Trim: collar, cuffs and hem. Mismatched cuffs past 70%.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const r = regionAt(x, y);
      if (r === COLLAR) put(x, y, u > 0.7 ? acc(1) : 0, true);
      if (r === RIB) put(x, y, u > 0.7 && x < BODY_X0 ? acc(2) : 0, true);
    }
  }

  return { grid, palette, u, seed };
}

// ---------- drawing ----------
const canvas = document.querySelector<HTMLCanvasElement>('#sweater');
if (canvas === null) throw new Error('Missing #sweater canvas');
const ctxOrNull = canvas.getContext('2d');
if (ctxOrNull === null) throw new Error('No 2D canvas');
const ctx: CanvasRenderingContext2D = ctxOrNull;

const PAD_X = 0;
const PAD_Y = 0;
const CW = W * C;
const CH = H * C + 30;

function sizeCanvas(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (!canvas) return;
  canvas.width = CW * dpr;
  canvas.height = CH * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawStitches(k: Knit): void {
  // Soft shadow under the whole garment.
  ctx.save();
  ctx.filter = 'blur(8px)';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  const silhouette = new Path2D();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (regionAt(x, y) !== EMPTY) silhouette.rect(PAD_X + x * C + 6, PAD_Y + y * C + 10, C, C);
    }
  }
  ctx.fill(silhouette);
  ctx.restore();

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const r = regionAt(x, y);
      if (r === EMPTY) continue;
      const hex = k.palette[k.grid[y * W + x] ?? 0] ?? '#a3202b';
      const px = PAD_X + x * C;
      const py = PAD_Y + y * C;
      ctx.fillStyle = shade(hex, -0.45);
      ctx.fillRect(px, py, C, C);
      if (r === RIB || r === COLLAR) {
        ctx.fillStyle = x % 2 === 0 ? hex : shade(hex, -0.18);
        ctx.fillRect(px + 1, py, C - 2, C);
        ctx.fillStyle = shade(hex, 0.18);
        ctx.fillRect(px + C / 2 - 1, py, 1, C);
        continue;
      }
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.ellipse(px + C * 0.3, py + C * 0.52, C * 0.27, C * 0.56, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(px + C * 0.7, py + C * 0.52, C * 0.27, C * 0.56, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.ellipse(px + C * 0.28, py + C * 0.36, C * 0.1, C * 0.24, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(px + C * 0.72, py + C * 0.36, C * 0.1, C * 0.24, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGarland(k: Knit, rnd: () => number): void {
  const x0 = (BODY_X0 - 6) * C;
  const x1 = (BODY_X1 + 6) * C;
  const yTop = 41 * C;
  const sag = 3 * C;
  const pt = (t: number): [number, number] => [x0 + (x1 - x0) * t, yTop + Math.sin(Math.PI * t) * sag];
  ctx.save();
  ctx.strokeStyle = '#123a24';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const [x, y] = pt(i / 60);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  const count = Math.round(8 + k.u * 14);
  for (let i = 0; i < count; i++) {
    const [x, y] = pt((i + 0.5) / count);
    const color = BULBS[(i + Math.floor(rnd() * 3)) % BULBS.length] ?? '#ffd600';
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y + 7, 4.5, 7, (rnd() - 0.5) * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(x - 2.5, y - 1, 5, 4);
  }
  ctx.restore();
}

function drawBaubles(k: Knit, rnd: () => number): void {
  const count = Math.round((k.u - 0.5) * 14);
  for (let i = 0; i < count; i++) {
    const x = (BODY_X0 + 2 + rnd() * (BODY_W - 4)) * C;
    const y = (32 + rnd() * 34) * C;
    const r = 9 + rnd() * 7;
    const color = BULBS[Math.floor(rnd() * BULBS.length)] ?? '#ff1744';
    ctx.save();
    ctx.strokeStyle = 'rgba(240,220,160,0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y - r - 14);
    ctx.lineTo(x, y - r);
    ctx.stroke();
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, color);
    g.addColorStop(1, shade(color.startsWith('#') ? color : '#ff1744', -0.55));
    ctx.fillStyle = g;
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#c9a227';
    ctx.fillRect(x - 3, y - r - 3, 6, 4);
    ctx.restore();
  }
}

function drawSparkles(k: Knit, rnd: () => number): void {
  const count = Math.round(k.u * 24);
  ctx.save();
  for (let i = 0; i < count; i++) {
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 10; tries++) {
      x = Math.floor(rnd() * W);
      y = Math.floor(rnd() * H);
      if (regionAt(x, y) !== EMPTY) break;
    }
    const cx = x * C + C / 2;
    const cy = y * C + C / 2;
    const s = 4 + rnd() * 5;
    ctx.fillStyle = rnd() < 0.5 ? '#fff7c2' : '#ffffff';
    ctx.shadowColor = '#fff7c2';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s * 0.25, cy - s * 0.25);
    ctx.lineTo(cx + s, cy);
    ctx.lineTo(cx + s * 0.25, cy + s * 0.25);
    ctx.lineTo(cx, cy + s);
    ctx.lineTo(cx - s * 0.25, cy + s * 0.25);
    ctx.lineTo(cx - s, cy);
    ctx.lineTo(cx - s * 0.25, cy - s * 0.25);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawTag(s: State): void {
  const cx = sleeveCenter(SLEEVE_END, 'R') * C;
  const cy = (SLEEVE_END + 1) * C;
  ctx.save();
  ctx.translate(cx, cy + 8);
  ctx.rotate(0.18);
  ctx.strokeStyle = '#d9c9a3';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(0, 4);
  ctx.stroke();
  ctx.fillStyle = '#fffaf0';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 6;
  ctx.fillRect(-34, 4, 68, 22);
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#b8232f';
  ctx.font = '700 11px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(s.waste >= 70 ? 'NO REFUNDS' : 'FINAL SALE', 0, 19);
  ctx.restore();
}

function render(s: State): void {
  const k = knit(s);
  const rnd = mulberry32(k.seed ^ 0x9e3779b9);
  ctx.clearRect(0, 0, CW, CH);
  drawStitches(k);
  if (k.u > 0.3) drawGarland(k, rnd);
  if (k.u > 0.55) drawBaubles(k, rnd);
  if (k.u > 0.65) drawSparkles(k, rnd);
  if (k.u > 0.8) drawTag(s);
  updateText(s, k.u);
}

// ---------- page ----------
const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (el === null) throw new Error(`Missing #${id}`);
  return el as T;
};

const spendIn = $<HTMLInputElement>('spend');
const wasteIn = $<HTMLInputElement>('waste');
const agentsIn = $<HTMLInputElement>('agents');
const line1In = $<HTMLInputElement>('line1');
const line2In = $<HTMLInputElement>('line2');

const state: State = { spend: 400, waste: 35, agents: 3, knit: 0, line1: '', line2: '' };

function readHash(): void {
  const params = new URLSearchParams(location.hash.slice(1));
  const num = (key: string, lo: number, hi: number, fallback: number): number => {
    const v = Number(params.get(key));
    return params.has(key) && Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : fallback;
  };
  state.spend = num('spend', 0, 2000, state.spend);
  state.waste = num('waste', 0, 90, state.waste);
  state.agents = num('agents', 1, 12, state.agents);
  state.knit = num('knit', 0, 9999, state.knit);
  state.line1 = cleanLine(params.get('l1') ?? '');
  state.line2 = cleanLine(params.get('l2') ?? '');
  spendIn.value = String(state.spend);
  wasteIn.value = String(state.waste);
  agentsIn.value = String(state.agents);
  line1In.value = state.line1;
  line2In.value = state.line2;
}

function writeHash(): void {
  const params = new URLSearchParams({
    spend: String(state.spend),
    waste: String(state.waste),
    agents: String(state.agents),
    knit: String(state.knit),
  });
  if (state.line1) params.set('l1', state.line1);
  if (state.line2) params.set('l2', state.line2);
  history.replaceState(null, '', `#${params.toString()}`);
}

function updateText(s: State, u: number): void {
  $<HTMLOutputElement>('spend-out').textContent = `$${s.spend}/mo`;
  $<HTMLOutputElement>('waste-out').textContent = `${s.waste}%`;
  $<HTMLOutputElement>('agents-out').textContent = String(s.agents);
  const verdict = VERDICTS.find(([limit]) => u < limit)?.[1] ?? 'Context window overflow';
  $('verdict-label').textContent = verdict;
  $('verdict-score').textContent = `${Math.round(u * 100)}% ugly`;
  const wasted = Math.round((s.spend * s.waste) / 100);
  const sweaters = Math.round((wasted * 12) / 39);
  $('stat').textContent =
    wasted === 0
      ? 'Zero wasted tokens. Suspiciously tasteful.'
      : `That's $${wasted} a month per engineer going nowhere, or about ${sweaters} ugly sweaters a year.`;
  line1In.placeholder = cleanLine(`$${s.spend}/MO`);
  line2In.placeholder = cleanLine(`${s.waste}% WASTE`);
}

function sync(): void {
  state.spend = Number(spendIn.value);
  state.waste = Number(wasteIn.value);
  state.agents = Number(agentsIn.value);
  state.line1 = cleanLine(line1In.value);
  state.line2 = cleanLine(line2In.value);
  writeHash();
  render(state);
}

for (const el of [spendIn, wasteIn, agentsIn, line1In, line2In]) el.addEventListener('input', sync);

$('reknit').addEventListener('click', () => {
  state.knit += 1;
  writeHash();
  render(state);
});

$('download').addEventListener('click', () => {
  canvas.toBlob((blob) => {
    if (blob === null) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'token-sweater.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
});

$('copy').addEventListener('click', async () => {
  const button = $<HTMLButtonElement>('copy');
  try {
    await navigator.clipboard.writeText(location.href);
    button.textContent = 'Link copied';
  } catch {
    button.textContent = 'Copy from the address bar';
  }
  setTimeout(() => (button.textContent = 'Copy link'), 1800);
});

$('controls').addEventListener('submit', (e) => e.preventDefault());

readHash();
sizeCanvas();
render(state);
document.fonts?.ready.then(() => render(state)).catch(() => undefined);
