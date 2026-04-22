
export type Color = "Red" | "Green" | "Violet";
export type Size = "Big" | "Small";

export interface PeriodResult {
  period: number;
  color: Color;
  size: Size;
  number: number;
}

export interface AlgorithmResult {
  name: string;
  color: Color | null;
  size: Size | null;
  confidence: number;
  weight: number;
}

export interface Prediction {
  color: Color;
  size: Size;
  confidence: number;
  algorithms: AlgorithmResult[];
  period: number;
  timestamp: number;
}

export function numberToColor(n: number): Color {
  if (n === 0 || n === 5) return "Violet";
  if ([1, 3, 7, 9].includes(n)) return "Red";
  return "Green";
}

export function numberToSize(n: number): Size {
  return n >= 5 ? "Big" : "Small";
}

const WEIGHTS: Record<string, number> = {
  Trend_Flip: 1.4, Pattern_3: 1.3, Bayesian: 1.5, Delta_Shift: 1.2,
  MomentumHot_Cold: 1.3, Anti_Pattern: 1.1, Fibonacci: 1.0, Sin_Wave: 0.9,
  Streak: 1.2, Reversal: 1.1, Markov: 1.4, Regression: 1.1,
  Chi_Square: 1.0, ZScore: 1.1, SMA_Cross: 1.2, EMA_Fast: 1.3,
  RSI: 1.1, MACD: 1.2, Bollinger: 1.0, Stochastic: 1.0,
  WilliamsR: 0.9, CCI: 1.0, ATR: 0.9, Entropy: 0.8,
  Volatility: 0.9, RunLength: 1.0, Correlation: 1.1,
};

function majority(colors: Color[]): Color {
  const c: Record<string, number> = { Red: 0, Green: 0, Violet: 0 };
  for (const x of colors) c[x]++;
  return Object.keys(c).reduce((a, b) => c[a] > c[b] ? a : b) as Color;
}
function majoritySize(sizes: Size[]): Size {
  return sizes.filter(s => s === "Big").length >= sizes.length / 2 ? "Big" : "Small";
}

function algo(name: string, color: Color | null, size: Size | null, confidence: number): AlgorithmResult {
  return { name, color, size, confidence, weight: WEIGHTS[name] ?? 1.0 };
}
function noData(name: string): AlgorithmResult {
  return algo(name, null, null, 0.5);
}

export function trendFlip(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 3) return noData("Trend_Flip");
  const last3 = h.slice(-3);
  const allSame = last3.every(r => r.color === last3[0].color);
  const color = allSame ? (last3[0].color === "Red" ? "Green" : "Red") : last3[2].color;
  const l3s = last3.map(r => r.size);
  const size = l3s.every(s => s === l3s[0]) ? (l3s[0] === "Big" ? "Small" : "Big") : l3s[2];
  return algo("Trend_Flip", color, size, allSame ? 0.78 : 0.62);
}

export function pattern3(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 6) return noData("Pattern_3");
  const last3 = h.slice(-3).map(r => r.color).join(",");
  const prev3 = h.slice(-6, -3).map(r => r.color).join(",");
  const color = last3 === prev3 ? h[h.length - 1].color : majority(h.slice(-3).map(r => r.color));
  return algo("Pattern_3", color, majoritySize(h.slice(-3).map(r => r.size)), 0.71);
}

export function bayesian(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 4) return noData("Bayesian");
  const counts: Record<string, number> = { Red: 1, Green: 1, Violet: 1 };
  for (const r of h) counts[r.color]++;
  const total = h.length + 3;
  const probs: Record<string, number> = {};
  for (const k of Object.keys(counts)) probs[k] = counts[k] / total;
  const last2 = h.slice(-2).map(r => r.color);
  if (last2[0] === last2[1]) probs[last2[0]] *= 0.7;
  const maxKey = Object.keys(probs).reduce((a, b) => probs[a] > probs[b] ? a : b) as Color;
  const bigCount = h.filter(r => r.size === "Big").length + 1;
  const size: Size = bigCount / (h.length + 2) > 0.5 ? "Big" : "Small";
  return algo("Bayesian", maxKey, size, Math.min(0.6 + probs[maxKey] * 0.3, 0.92));
}

export function deltaShift(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 4) return noData("Delta_Shift");
  const nums = h.slice(-4).map(r => r.number);
  const deltas = nums.slice(1).map((n, i) => n - nums[i]);
  const avgDelta = deltas.reduce((a, b) => a + b, 0) / deltas.length;
  const pred = Math.max(0, Math.min(9, Math.round(nums[3] + avgDelta)));
  return algo("Delta_Shift", numberToColor(pred), numberToSize(pred), 0.66);
}

export function momentumHotCold(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 5) return noData("MomentumHot_Cold");
  const recent = h.slice(-10);
  const counts: Record<string, number> = { Red: 0, Green: 0, Violet: 0 };
  for (const r of recent) counts[r.color]++;
  const hot = Object.keys(counts).reduce((a, b) => counts[a] > counts[b] ? a : b) as Color;
  const cold = Object.keys(counts).reduce((a, b) => counts[a] < counts[b] ? a : b) as Color;
  const last2 = h.slice(-2).map(r => r.color);
  const color = last2.every(c => c === hot) ? cold : hot;
  const bigCount = recent.filter(r => r.size === "Big").length;
  return algo("MomentumHot_Cold", color, bigCount >= 5 ? "Small" : "Big", 0.70);
}

export function antiPattern(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 4) return noData("Anti_Pattern");
  const last = h[h.length - 1];
  const color: Color = last.color === "Red" ? "Green" : last.color === "Green" ? "Red" : "Violet";
  return algo("Anti_Pattern", color, last.size === "Big" ? "Small" : "Big", 0.58);
}

export function fibonacci(h: PeriodResult[]): AlgorithmResult {
  const fibs = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
  const val = fibs[h.length % fibs.length] % 10;
  return algo("Fibonacci", numberToColor(val), numberToSize(val), 0.55);
}

export function sinWave(h: PeriodResult[]): AlgorithmResult {
  const val = Math.round(Math.sin(h.length * 0.628) * 4.5 + 4.5) % 10;
  return algo("Sin_Wave", numberToColor(val), numberToSize(val), 0.53);
}

export function streak(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 2) return noData("Streak");
  const last = h[h.length - 1];
  let len = 1;
  for (let i = h.length - 2; i >= 0; i--) { if (h[i].color === last.color) len++; else break; }
  const color: Color = len >= 3 ? (last.color === "Red" ? "Green" : "Red") : last.color;
  const size: Size = len >= 3 ? (last.size === "Big" ? "Small" : "Big") : last.size;
  return algo("Streak", color, size, Math.min(0.65 + len * 0.04, 0.85));
}

export function reversal(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 5) return noData("Reversal");
  const nums = h.slice(-5).map(r => r.number);
  const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
  const last = nums[4];
  const pred = last > avg ? Math.max(0, Math.round(avg - 1)) : Math.min(9, Math.round(avg + 1));
  return algo("Reversal", numberToColor(pred), numberToSize(pred), 0.62);
}

export function markov(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 3) return noData("Markov");
  const t: Record<string, Record<string, number>> = {
    Red: { Red: 0, Green: 0, Violet: 0 },
    Green: { Red: 0, Green: 0, Violet: 0 },
    Violet: { Red: 0, Green: 0, Violet: 0 },
  };
  for (let i = 0; i < h.length - 1; i++) t[h[i].color][h[i + 1].color]++;
  const cur = h[h.length - 1].color;
  const next = Object.keys(t[cur]).reduce((a, b) => t[cur][a] > t[cur][b] ? a : b) as Color;
  const st: Record<string, Record<string, number>> = { Big: { Big: 0, Small: 0 }, Small: { Big: 0, Small: 0 } };
  for (let i = 0; i < h.length - 1; i++) st[h[i].size][h[i + 1].size]++;
  const cs = h[h.length - 1].size;
  const ns = Object.keys(st[cs]).reduce((a, b) => st[cs][a] > st[cs][b] ? a : b) as Size;
  return algo("Markov", next, ns, 0.73);
}

export function regression(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 5) return noData("Regression");
  const nums = h.slice(-5).map(r => r.number);
  const n = nums.length, xMean = (n - 1) / 2;
  const yMean = nums.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (i - xMean) * (nums[i] - yMean); den += (i - xMean) ** 2; }
  const slope = den !== 0 ? num / den : 0;
  const pred = Math.round(Math.max(0, Math.min(9, (yMean - slope * xMean) + slope * n)));
  return algo("Regression", numberToColor(pred), numberToSize(pred), 0.65);
}

export function chiSquare(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 6) return noData("Chi_Square");
  const expected = h.length / 3;
  const obs: Record<string, number> = { Red: 0, Green: 0, Violet: 0 };
  for (const r of h) obs[r.color]++;
  const dev: Record<string, number> = {};
  for (const k of Object.keys(obs)) dev[k] = Math.abs(obs[k] - expected);
  const due = Object.keys(dev).reduce((a, b) => dev[a] > dev[b] ? a : b) as Color;
  const big = h.filter(r => r.size === "Big").length;
  return algo("Chi_Square", due, big < h.length - big ? "Big" : "Small", 0.63);
}

export function zScore(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 5) return noData("ZScore");
  const nums = h.map(r => r.number);
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const std = Math.sqrt(nums.map(n => (n - mean) ** 2).reduce((a, b) => a + b, 0) / nums.length) || 1;
  const z = (nums[nums.length - 1] - mean) / std;
  const pred = z > 1.5 ? Math.max(0, Math.round(nums[nums.length - 1] - 2))
    : z < -1.5 ? Math.min(9, Math.round(nums[nums.length - 1] + 2))
    : Math.round(mean);
  return algo("ZScore", numberToColor(pred), numberToSize(pred), 0.67);
}

export function smaCross(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 6) return noData("SMA_Cross");
  const nums = h.map(r => r.number);
  const sma3 = nums.slice(-3).reduce((a, b) => a + b, 0) / 3;
  const sma6 = nums.slice(-6).reduce((a, b) => a + b, 0) / 6;
  const pred = Math.max(0, Math.min(9, Math.round(sma3 > sma6 ? sma3 + 1 : sma3 - 1)));
  return algo("SMA_Cross", numberToColor(pred), numberToSize(pred), 0.66);
}

export function emaFast(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 4) return noData("EMA_Fast");
  const k = 2 / 4, nums = h.map(r => r.number);
  let ema = nums[0];
  for (let i = 1; i < nums.length; i++) ema = nums[i] * k + ema * (1 - k);
  const pred = Math.max(0, Math.min(9, Math.round(ema)));
  return algo("EMA_Fast", numberToColor(pred), numberToSize(pred), 0.68);
}

export function rsi(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 5) return noData("RSI");
  const nums = h.slice(-5).map(r => r.number);
  const gains = nums.slice(1).map((n, i) => Math.max(0, n - nums[i]));
  const losses = nums.slice(1).map((n, i) => Math.max(0, nums[i] - n));
  const ag = gains.reduce((a, b) => a + b, 0) / gains.length || 0.001;
  const al = losses.reduce((a, b) => a + b, 0) / losses.length || 0.001;
  const r2 = 100 - 100 / (1 + ag / al);
  const last = nums[4];
  const pred = r2 > 70 ? Math.max(0, last - 2) : r2 < 30 ? Math.min(9, last + 2) : Math.round((last + nums[3]) / 2);
  return algo("RSI", numberToColor(pred), numberToSize(pred), 0.69);
}

export function macd(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 6) return noData("MACD");
  const nums = h.map(r => r.number);
  const ema = (arr: number[]) => { const k = 2 / 4; let e = arr[0]; for (let i = 1; i < arr.length; i++) e = arr[i] * k + e * (1 - k); return e; };
  const line = ema(nums.slice(-3)) - ema(nums.slice(-6));
  const pred = Math.max(0, Math.min(9, Math.round(nums[nums.length - 1] + (line > 0 ? 1 : -1))));
  return algo("MACD", numberToColor(pred), numberToSize(pred), 0.67);
}

export function bollinger(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 5) return noData("Bollinger");
  const nums = h.slice(-5).map(r => r.number);
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const std = Math.sqrt(nums.map(n => (n - mean) ** 2).reduce((a, b) => a + b, 0) / nums.length);
  const last = nums[4];
  const pred = last >= mean + 2 * std ? Math.max(0, Math.round(mean))
    : last <= mean - 2 * std ? Math.min(9, Math.round(mean))
    : last > mean ? Math.round(last + 0.5) : Math.round(last - 0.5);
  return algo("Bollinger", numberToColor(Math.max(0, Math.min(9, pred))), numberToSize(Math.max(0, Math.min(9, pred))), 0.64);
}

export function stochastic(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 5) return noData("Stochastic");
  const nums = h.slice(-5).map(r => r.number);
  const hi = Math.max(...nums), lo = Math.min(...nums), last = nums[4];
  const k = hi !== lo ? ((last - lo) / (hi - lo)) * 100 : 50;
  const pred = k > 80 ? Math.max(0, last - 2) : k < 20 ? Math.min(9, last + 2) : Math.round((hi + lo) / 2);
  return algo("Stochastic", numberToColor(pred), numberToSize(pred), 0.62);
}

export function williamsR(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 5) return noData("WilliamsR");
  const nums = h.slice(-5).map(r => r.number);
  const hi = Math.max(...nums), lo = Math.min(...nums), last = nums[4];
  const wr = hi !== lo ? ((hi - last) / (hi - lo)) * -100 : -50;
  const pred = wr < -80 ? Math.min(9, last + 2) : wr > -20 ? Math.max(0, last - 2) : Math.round((hi + lo) / 2);
  return algo("WilliamsR", numberToColor(pred), numberToSize(pred), 0.60);
}

export function cci(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 5) return noData("CCI");
  const nums = h.slice(-5).map(r => r.number);
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const md = nums.map(n => Math.abs(n - mean)).reduce((a, b) => a + b, 0) / nums.length || 0.001;
  const c = (nums[4] - mean) / (0.015 * md);
  const pred = c > 100 ? Math.max(0, nums[4] - 2) : c < -100 ? Math.min(9, nums[4] + 2) : Math.round(mean);
  return algo("CCI", numberToColor(pred), numberToSize(pred), 0.61);
}

export function atr(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 5) return noData("ATR");
  const nums = h.slice(-5).map(r => r.number);
  const ranges = nums.slice(1).map((n, i) => Math.abs(n - nums[i]));
  const avg = ranges.reduce((a, b) => a + b, 0) / ranges.length;
  const last = nums[4];
  const pred = avg > 2 ? Math.max(0, Math.min(9, Math.round(last > 5 ? last - avg : last + avg))) : last;
  return algo("ATR", numberToColor(pred), numberToSize(pred), 0.58);
}

export function entropy(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 4) return noData("Entropy");
  const recent = h.slice(-8);
  const counts: Record<string, number> = { Red: 0, Green: 0, Violet: 0 };
  for (const r of recent) counts[r.color]++;
  const ent = -Object.values(counts).map(c => { const p = c / recent.length; return p > 0 ? p * Math.log2(p) : 0; }).reduce((a, b) => a + b, 0);
  const rarest = Object.keys(counts).reduce((a, b) => counts[a] < counts[b] ? a : b) as Color;
  return algo("Entropy", ent > 1.4 ? rarest : majority(recent.map(r => r.color)), majoritySize(recent.map(r => r.size)), Math.min(0.5 + ent * 0.1, 0.75));
}

export function volatility(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 5) return noData("Volatility");
  const nums = h.slice(-5).map(r => r.number);
  const range = Math.max(...nums) - Math.min(...nums);
  const pred = range > 5 ? Math.round(4.5) : nums[4];
  return algo("Volatility", numberToColor(pred), numberToSize(pred), 0.58 + (range > 5 ? 0.1 : 0));
}

export function runLength(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 3) return noData("RunLength");
  const last = h[h.length - 1];
  let run = 1;
  for (let i = h.length - 2; i >= 0; i--) { if (h[i].number === last.number) run++; else break; }
  if (run > 1) {
    const mean = h.map(r => r.number).reduce((a, b) => a + b, 0) / h.length;
    const pred = last.number > mean ? Math.max(0, last.number - run) : Math.min(9, last.number + run);
    return algo("RunLength", numberToColor(pred), numberToSize(pred), 0.65);
  }
  return algo("RunLength", last.color, last.size, 0.55);
}

export function correlation(h: PeriodResult[]): AlgorithmResult {
  if (h.length < 6) return noData("Correlation");
  const nums = h.map(r => r.number);
  const lag2 = nums.slice(0, -2), cur = nums.slice(2), n = lag2.length;
  const m1 = lag2.reduce((a, b) => a + b, 0) / n, m2 = cur.reduce((a, b) => a + b, 0) / n;
  let cov = 0, s1 = 0, s2 = 0;
  for (let i = 0; i < n; i++) { cov += (lag2[i] - m1) * (cur[i] - m2); s1 += (lag2[i] - m1) ** 2; s2 += (cur[i] - m2) ** 2; }
  const corr = s1 * s2 > 0 ? cov / Math.sqrt(s1 * s2) : 0;
  const pred = Math.max(0, Math.min(9, corr > 0.3 ? Math.round(nums[nums.length - 3]) : Math.round(9 - nums[nums.length - 1])));
  return algo("Correlation", numberToColor(pred), numberToSize(pred), 0.6 + Math.abs(corr) * 0.15);
}

export function runEnsemble(h: PeriodResult[], period: number): Prediction {
  const algos = [
    trendFlip(h), pattern3(h), bayesian(h), deltaShift(h), momentumHotCold(h),
    antiPattern(h), fibonacci(h), sinWave(h), streak(h), reversal(h),
    markov(h), regression(h), chiSquare(h), zScore(h), smaCross(h),
    emaFast(h), rsi(h), macd(h), bollinger(h), stochastic(h),
    williamsR(h), cci(h), atr(h), entropy(h), volatility(h), runLength(h), correlation(h),
  ];

  const colorVotes: Record<string, number> = { Red: 0, Green: 0, Violet: 0 };
  const sizeVotes: Record<string, number> = { Big: 0, Small: 0 };
  let totalWeight = 0;

  for (const a of algos) {
    if (a.color) colorVotes[a.color] += a.weight * a.confidence;
    if (a.size) sizeVotes[a.size] += a.weight * a.confidence;
    totalWeight += a.weight * a.confidence;
  }

  const finalColor = Object.keys(colorVotes).reduce((a, b) => colorVotes[a] > colorVotes[b] ? a : b) as Color;
  const finalSize = Object.keys(sizeVotes).reduce((a, b) => sizeVotes[a] > sizeVotes[b] ? a : b) as Size;
  const confidence = Math.min(0.97, Math.max(0.51, colorVotes[finalColor] / (totalWeight || 1)));

  return { color: finalColor, size: finalSize, confidence, algorithms: algos, period, timestamp: Date.now() };
}
