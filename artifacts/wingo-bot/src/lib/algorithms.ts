
export type Color = "Red" | "Green" | "Violet";
export type Size = "Big" | "Small";

export interface PeriodResult {
  period: number;
  color: Color;
  size: Size;
  number: number;
}

export interface Prediction {
  color: Color;
  size: Size;
  confidence: number;
  algorithms: AlgorithmResult[];
  period: number;
  timestamp: number;
}

export interface AlgorithmResult {
  name: string;
  color: Color | null;
  size: Size | null;
  confidence: number;
  weight: number;
}

export function numberToColor(n: number): Color {
  if (n === 0 || n === 5) return "Violet";
  if ([1, 3, 7, 9].includes(n)) return "Red";
  return "Green";
}

export function numberToSize(n: number): Size {
  return n >= 5 ? "Big" : "Small";
}

const ALGO_WEIGHTS: Record<string, number> = {
  Trend_Flip: 1.4,
  Pattern_3: 1.3,
  Bayesian: 1.5,
  Delta_Shift: 1.2,
  MomentumHot_Cold: 1.3,
  Anti_Pattern: 1.1,
  Fibonacci: 1.0,
  Sin_Wave: 0.9,
  Streak: 1.2,
  Reversal: 1.1,
  Entropy: 0.8,
  Markov: 1.4,
  Regression: 1.1,
  Chi_Square: 1.0,
  ZScore: 1.1,
  Volatility: 0.9,
  RunLength: 1.0,
  Correlation: 1.1,
  SMA_Cross: 1.2,
  EMA_Fast: 1.3,
  RSI: 1.1,
  MACD: 1.2,
  Bollinger: 1.0,
  Stochastic: 1.0,
  WilliamsR: 0.9,
  CCI: 1.0,
  ATR: 0.9,
};

function majority(colors: Color[]): Color | null {
  const counts: Record<string, number> = { Red: 0, Green: 0, Violet: 0 };
  for (const c of colors) counts[c]++;
  const max = Math.max(...Object.values(counts));
  if (max === 0) return null;
  const winners = Object.keys(counts).filter((k) => counts[k] === max);
  if (winners.length === 1) return winners[0] as Color;
  return winners[Math.floor(Math.random() * winners.length)] as Color;
}

function majoritySize(sizes: Size[]): Size {
  const bigCount = sizes.filter((s) => s === "Big").length;
  return bigCount >= sizes.length / 2 ? "Big" : "Small";
}

export function trendFlip(history: PeriodResult[]): AlgorithmResult {
  const name = "Trend_Flip";
  if (history.length < 3)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const last3 = history.slice(-3);
  const allSame = last3.every((r) => r.color === last3[0].color);
  const color = allSame
    ? (last3[0].color === "Red" ? "Green" : "Red")
    : last3[last3.length - 1].color;

  const last3sizes = last3.map((r) => r.size);
  const allSameSize = last3sizes.every((s) => s === last3sizes[0]);
  const size = allSameSize
    ? (last3sizes[0] === "Big" ? "Small" : "Big")
    : last3sizes[last3sizes.length - 1];

  return {
    name,
    color,
    size,
    confidence: allSame ? 0.78 : 0.62,
    weight: ALGO_WEIGHTS[name],
  };
}

export function pattern3(history: PeriodResult[]): AlgorithmResult {
  const name = "Pattern_3";
  if (history.length < 6)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const last3 = history.slice(-3).map((r) => r.color).join(",");
  const prev3 = history.slice(-6, -3).map((r) => r.color).join(",");
  const color = last3 === prev3
    ? history[history.length - 1].color
    : (majority(history.slice(-3).map((r) => r.color)) ?? "Red");

  const lastSizes = history.slice(-3).map((r) => r.size);
  const size = majoritySize(lastSizes);

  return { name, color, size, confidence: 0.71, weight: ALGO_WEIGHTS[name] };
}

export function bayesian(history: PeriodResult[]): AlgorithmResult {
  const name = "Bayesian";
  if (history.length < 4)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const counts: Record<string, number> = { Red: 1, Green: 1, Violet: 1 };
  for (const r of history) counts[r.color]++;
  const total = history.length + 3;
  const probs: Record<string, number> = {};
  for (const k of Object.keys(counts)) probs[k] = counts[k] / total;

  const last2 = history.slice(-2).map((r) => r.color);
  if (last2[0] === last2[1]) {
    probs[last2[0]] *= 0.7;
  }

  const maxKey = Object.keys(probs).reduce((a, b) => probs[a] > probs[b] ? a : b);
  const color = maxKey as Color;

  const bigCount = history.filter((r) => r.size === "Big").length + 1;
  const size: Size = bigCount / (history.length + 2) > 0.5 ? "Big" : "Small";

  const conf = 0.6 + probs[maxKey] * 0.3;

  return { name, color, size, confidence: Math.min(conf, 0.92), weight: ALGO_WEIGHTS[name] };
}

export function deltaShift(history: PeriodResult[]): AlgorithmResult {
  const name = "Delta_Shift";
  if (history.length < 4)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.slice(-4).map((r) => r.number);
  const deltas = nums.slice(1).map((n, i) => n - nums[i]);
  const avgDelta = deltas.reduce((a, b) => a + b, 0) / deltas.length;
  const predicted = Math.max(0, Math.min(9, Math.round(nums[nums.length - 1] + avgDelta)));

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.66,
    weight: ALGO_WEIGHTS[name],
  };
}

export function momentumHotCold(history: PeriodResult[]): AlgorithmResult {
  const name = "MomentumHot_Cold";
  if (history.length < 5)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const recent = history.slice(-10);
  const counts: Record<string, number> = { Red: 0, Green: 0, Violet: 0 };
  for (const r of recent) counts[r.color]++;

  const hotColor = Object.keys(counts).reduce((a, b) => counts[a] > counts[b] ? a : b) as Color;
  const coldColor = Object.keys(counts).reduce((a, b) => counts[a] < counts[b] ? a : b) as Color;

  const last2 = history.slice(-2).map((r) => r.color);
  const isOnHotStreak = last2.every((c) => c === hotColor);
  const color = isOnHotStreak ? coldColor : hotColor;

  const bigCount = recent.filter((r) => r.size === "Big").length;
  const size: Size = bigCount >= 5 ? "Small" : "Big";

  return { name, color, size, confidence: 0.7, weight: ALGO_WEIGHTS[name] };
}

export function antiPattern(history: PeriodResult[]): AlgorithmResult {
  const name = "Anti_Pattern";
  if (history.length < 4)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const last = history[history.length - 1];
  const color: Color = last.color === "Red" ? "Green" : last.color === "Green" ? "Red" : "Violet";
  const size: Size = last.size === "Big" ? "Small" : "Big";

  return { name, color, size, confidence: 0.58, weight: ALGO_WEIGHTS[name] };
}

export function fibonacci(history: PeriodResult[]): AlgorithmResult {
  const name = "Fibonacci";
  const fibs = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
  const idx = (history.length % fibs.length);
  const fibVal = fibs[idx] % 10;

  return {
    name,
    color: numberToColor(fibVal),
    size: numberToSize(fibVal),
    confidence: 0.55,
    weight: ALGO_WEIGHTS[name],
  };
}

export function sinWave(history: PeriodResult[]): AlgorithmResult {
  const name = "Sin_Wave";
  const t = history.length;
  const val = Math.sin(t * 0.628) * 4.5 + 4.5;
  const predicted = Math.round(val) % 10;

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.53,
    weight: ALGO_WEIGHTS[name],
  };
}

export function streak(history: PeriodResult[]): AlgorithmResult {
  const name = "Streak";
  if (history.length < 2)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  let streakLen = 1;
  const last = history[history.length - 1];
  for (let i = history.length - 2; i >= 0; i--) {
    if (history[i].color === last.color) streakLen++;
    else break;
  }

  const color: Color = streakLen >= 3
    ? (last.color === "Red" ? "Green" : "Red")
    : last.color;

  const size: Size = streakLen >= 3 ? (last.size === "Big" ? "Small" : "Big") : last.size;

  return {
    name,
    color,
    size,
    confidence: 0.65 + Math.min(streakLen * 0.04, 0.2),
    weight: ALGO_WEIGHTS[name],
  };
}

export function reversal(history: PeriodResult[]): AlgorithmResult {
  const name = "Reversal";
  if (history.length < 5)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const last5 = history.slice(-5).map((r) => r.number);
  const avg = last5.reduce((a, b) => a + b, 0) / last5.length;
  const last = last5[last5.length - 1];

  const predicted = last > avg ? Math.max(0, Math.round(avg - 1)) : Math.min(9, Math.round(avg + 1));

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.62,
    weight: ALGO_WEIGHTS[name],
  };
}

export function entropyAlgo(history: PeriodResult[]): AlgorithmResult {
  const name = "Entropy";
  if (history.length < 4)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const recent = history.slice(-8);
  const counts: Record<string, number> = { Red: 0, Green: 0, Violet: 0 };
  for (const r of recent) counts[r.color]++;
  const entropy = -Object.values(counts).map((c) => {
    const p = c / recent.length;
    return p > 0 ? p * Math.log2(p) : 0;
  }).reduce((a, b) => a + b, 0);

  const rarest = Object.keys(counts).reduce((a, b) => counts[a] < counts[b] ? a : b) as Color;

  return {
    name,
    color: entropy > 1.4 ? rarest : (majority(recent.map((r) => r.color)) ?? "Red"),
    size: majoritySize(recent.map((r) => r.size)),
    confidence: 0.5 + entropy * 0.1,
    weight: ALGO_WEIGHTS[name],
  };
}

export function markov(history: PeriodResult[]): AlgorithmResult {
  const name = "Markov";
  if (history.length < 3)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const transitions: Record<string, Record<string, number>> = {
    Red: { Red: 0, Green: 0, Violet: 0 },
    Green: { Red: 0, Green: 0, Violet: 0 },
    Violet: { Red: 0, Green: 0, Violet: 0 },
  };

  for (let i = 0; i < history.length - 1; i++) {
    transitions[history[i].color][history[i + 1].color]++;
  }

  const current = history[history.length - 1].color;
  const next = Object.keys(transitions[current]).reduce((a, b) =>
    transitions[current][a] > transitions[current][b] ? a : b
  ) as Color;

  const sizeTransitions: Record<string, Record<string, number>> = {
    Big: { Big: 0, Small: 0 },
    Small: { Big: 0, Small: 0 },
  };
  for (let i = 0; i < history.length - 1; i++) {
    sizeTransitions[history[i].size][history[i + 1].size]++;
  }
  const currSize = history[history.length - 1].size;
  const nextSize = Object.keys(sizeTransitions[currSize]).reduce((a, b) =>
    sizeTransitions[currSize][a] > sizeTransitions[currSize][b] ? a : b
  ) as Size;

  return { name, color: next, size: nextSize, confidence: 0.73, weight: ALGO_WEIGHTS[name] };
}

export function regression(history: PeriodResult[]): AlgorithmResult {
  const name = "Regression";
  if (history.length < 5)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.slice(-5).map((r) => r.number);
  const n = nums.length;
  const xMean = (n - 1) / 2;
  const yMean = nums.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - xMean) * (nums[i] - yMean);
    den += (i - xMean) ** 2;
  }
  const slope = den !== 0 ? num / den : 0;
  const intercept = yMean - slope * xMean;
  const predicted = Math.round(Math.max(0, Math.min(9, intercept + slope * n)));

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.65,
    weight: ALGO_WEIGHTS[name],
  };
}

export function chiSquare(history: PeriodResult[]): AlgorithmResult {
  const name = "Chi_Square";
  if (history.length < 6)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const expected = history.length / 3;
  const observed: Record<string, number> = { Red: 0, Green: 0, Violet: 0 };
  for (const r of history) observed[r.color]++;

  const deviations: Record<string, number> = {};
  for (const k of Object.keys(observed)) {
    deviations[k] = Math.abs(observed[k] - expected);
  }
  const mostDue = Object.keys(deviations).reduce((a, b) => deviations[a] > deviations[b] ? a : b) as Color;

  const bigCount = history.filter((r) => r.size === "Big").length;
  const smallCount = history.length - bigCount;
  const size: Size = bigCount < smallCount ? "Big" : "Small";

  return { name, color: mostDue, size, confidence: 0.63, weight: ALGO_WEIGHTS[name] };
}

export function zScore(history: PeriodResult[]): AlgorithmResult {
  const name = "ZScore";
  if (history.length < 5)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.map((r) => r.number);
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const std = Math.sqrt(nums.map((n) => (n - mean) ** 2).reduce((a, b) => a + b, 0) / nums.length) || 1;
  const last = nums[nums.length - 1];
  const z = (last - mean) / std;

  let predicted: number;
  if (z > 1.5) predicted = Math.max(0, Math.round(last - 2));
  else if (z < -1.5) predicted = Math.min(9, Math.round(last + 2));
  else predicted = Math.round(mean);

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.67,
    weight: ALGO_WEIGHTS[name],
  };
}

export function volatility(history: PeriodResult[]): AlgorithmResult {
  const name = "Volatility";
  if (history.length < 5)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.slice(-5).map((r) => r.number);
  const range = Math.max(...nums) - Math.min(...nums);
  const last = nums[nums.length - 1];
  const predicted = range > 5 ? Math.round(4.5) : last;

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.58 + (range > 5 ? 0.1 : 0),
    weight: ALGO_WEIGHTS[name],
  };
}

export function runLength(history: PeriodResult[]): AlgorithmResult {
  const name = "RunLength";
  if (history.length < 3)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  let run = 1;
  const last = history[history.length - 1];
  for (let i = history.length - 2; i >= 0; i--) {
    if (history[i].number === last.number) run++;
    else break;
  }

  if (run > 1) {
    const nums = history.map((r) => r.number);
    const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
    const predicted = last.number > mean
      ? Math.max(0, last.number - run)
      : Math.min(9, last.number + run);
    return {
      name,
      color: numberToColor(predicted),
      size: numberToSize(predicted),
      confidence: 0.65,
      weight: ALGO_WEIGHTS[name],
    };
  }

  return {
    name,
    color: last.color,
    size: last.size,
    confidence: 0.55,
    weight: ALGO_WEIGHTS[name],
  };
}

export function correlation(history: PeriodResult[]): AlgorithmResult {
  const name = "Correlation";
  if (history.length < 6)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.map((r) => r.number);
  const lag2 = nums.slice(0, -2);
  const current = nums.slice(2);
  const n = lag2.length;
  const m1 = lag2.reduce((a, b) => a + b, 0) / n;
  const m2 = current.reduce((a, b) => a + b, 0) / n;
  let cov = 0, s1 = 0, s2 = 0;
  for (let i = 0; i < n; i++) {
    cov += (lag2[i] - m1) * (current[i] - m2);
    s1 += (lag2[i] - m1) ** 2;
    s2 += (current[i] - m2) ** 2;
  }
  const corr = (s1 * s2 > 0) ? cov / Math.sqrt(s1 * s2) : 0;
  const predicted = corr > 0.3
    ? Math.round(nums[nums.length - 3])
    : Math.round(9 - nums[nums.length - 1]);

  return {
    name,
    color: numberToColor(Math.max(0, Math.min(9, predicted))),
    size: numberToSize(Math.max(0, Math.min(9, predicted))),
    confidence: 0.6 + Math.abs(corr) * 0.15,
    weight: ALGO_WEIGHTS[name],
  };
}

export function smaCross(history: PeriodResult[]): AlgorithmResult {
  const name = "SMA_Cross";
  if (history.length < 6)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.map((r) => r.number);
  const sma3 = nums.slice(-3).reduce((a, b) => a + b, 0) / 3;
  const sma6 = nums.slice(-6).reduce((a, b) => a + b, 0) / 6;
  const predicted = sma3 > sma6
    ? Math.min(9, Math.round(sma3 + 1))
    : Math.max(0, Math.round(sma3 - 1));

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.66,
    weight: ALGO_WEIGHTS[name],
  };
}

export function emaFast(history: PeriodResult[]): AlgorithmResult {
  const name = "EMA_Fast";
  if (history.length < 4)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const k = 2 / (3 + 1);
  const nums = history.map((r) => r.number);
  let ema = nums[0];
  for (let i = 1; i < nums.length; i++) {
    ema = nums[i] * k + ema * (1 - k);
  }
  const predicted = Math.max(0, Math.min(9, Math.round(ema)));

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.68,
    weight: ALGO_WEIGHTS[name],
  };
}

export function rsi(history: PeriodResult[]): AlgorithmResult {
  const name = "RSI";
  if (history.length < 5)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.slice(-5).map((r) => r.number);
  const gains = nums.slice(1).map((n, i) => Math.max(0, n - nums[i]));
  const losses = nums.slice(1).map((n, i) => Math.max(0, nums[i] - n));
  const avgGain = gains.reduce((a, b) => a + b, 0) / gains.length || 0.001;
  const avgLoss = losses.reduce((a, b) => a + b, 0) / losses.length || 0.001;
  const rs = avgGain / avgLoss;
  const rsiVal = 100 - 100 / (1 + rs);

  let predicted: number;
  if (rsiVal > 70) predicted = Math.max(0, nums[nums.length - 1] - 2);
  else if (rsiVal < 30) predicted = Math.min(9, nums[nums.length - 1] + 2);
  else predicted = Math.round((nums[nums.length - 1] + nums[nums.length - 2]) / 2);

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.69,
    weight: ALGO_WEIGHTS[name],
  };
}

export function macd(history: PeriodResult[]): AlgorithmResult {
  const name = "MACD";
  if (history.length < 6)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.map((r) => r.number);
  const ema3 = (arr: number[]) => {
    const k = 2 / (3 + 1);
    let e = arr[0];
    for (let i = 1; i < arr.length; i++) e = arr[i] * k + e * (1 - k);
    return e;
  };
  const fast = ema3(nums.slice(-3));
  const slow = ema3(nums.slice(-6));
  const macdLine = fast - slow;
  const predicted = macdLine > 0
    ? Math.min(9, Math.round(nums[nums.length - 1] + 1))
    : Math.max(0, Math.round(nums[nums.length - 1] - 1));

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.67,
    weight: ALGO_WEIGHTS[name],
  };
}

export function bollinger(history: PeriodResult[]): AlgorithmResult {
  const name = "Bollinger";
  if (history.length < 5)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.slice(-5).map((r) => r.number);
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const std = Math.sqrt(nums.map((n) => (n - mean) ** 2).reduce((a, b) => a + b, 0) / nums.length);
  const upper = mean + 2 * std;
  const lower = mean - 2 * std;
  const last = nums[nums.length - 1];

  let predicted: number;
  if (last >= upper) predicted = Math.max(0, Math.round(mean));
  else if (last <= lower) predicted = Math.min(9, Math.round(mean));
  else predicted = last > mean ? Math.round(last + 0.5) : Math.round(last - 0.5);

  return {
    name,
    color: numberToColor(Math.max(0, Math.min(9, predicted))),
    size: numberToSize(Math.max(0, Math.min(9, predicted))),
    confidence: 0.64,
    weight: ALGO_WEIGHTS[name],
  };
}

export function stochastic(history: PeriodResult[]): AlgorithmResult {
  const name = "Stochastic";
  if (history.length < 5)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.slice(-5).map((r) => r.number);
  const high = Math.max(...nums);
  const low = Math.min(...nums);
  const k = high !== low ? ((nums[nums.length - 1] - low) / (high - low)) * 100 : 50;
  const predicted = k > 80
    ? Math.max(0, nums[nums.length - 1] - 2)
    : k < 20
    ? Math.min(9, nums[nums.length - 1] + 2)
    : Math.round((high + low) / 2);

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.62,
    weight: ALGO_WEIGHTS[name],
  };
}

export function williamsR(history: PeriodResult[]): AlgorithmResult {
  const name = "WilliamsR";
  if (history.length < 5)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.slice(-5).map((r) => r.number);
  const high = Math.max(...nums);
  const low = Math.min(...nums);
  const wr = high !== low ? ((high - nums[nums.length - 1]) / (high - low)) * -100 : -50;
  const predicted = wr < -80
    ? Math.min(9, nums[nums.length - 1] + 2)
    : wr > -20
    ? Math.max(0, nums[nums.length - 1] - 2)
    : Math.round((high + low) / 2);

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.6,
    weight: ALGO_WEIGHTS[name],
  };
}

export function cci(history: PeriodResult[]): AlgorithmResult {
  const name = "CCI";
  if (history.length < 5)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.slice(-5).map((r) => r.number);
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const meanDev = nums.map((n) => Math.abs(n - mean)).reduce((a, b) => a + b, 0) / nums.length || 0.001;
  const cciVal = (nums[nums.length - 1] - mean) / (0.015 * meanDev);
  const predicted = cciVal > 100
    ? Math.max(0, nums[nums.length - 1] - 2)
    : cciVal < -100
    ? Math.min(9, nums[nums.length - 1] + 2)
    : Math.round(mean);

  return {
    name,
    color: numberToColor(predicted),
    size: numberToSize(predicted),
    confidence: 0.61,
    weight: ALGO_WEIGHTS[name],
  };
}

export function atr(history: PeriodResult[]): AlgorithmResult {
  const name = "ATR";
  if (history.length < 5)
    return { name, color: null, size: null, confidence: 0.5, weight: ALGO_WEIGHTS[name] };

  const nums = history.slice(-5).map((r) => r.number);
  const ranges = nums.slice(1).map((n, i) => Math.abs(n - nums[i]));
  const avgRange = ranges.reduce((a, b) => a + b, 0) / ranges.length;
  const last = nums[nums.length - 1];
  const predicted = avgRange > 2
    ? Math.round(last > 5 ? last - avgRange : last + avgRange)
    : last;

  return {
    name,
    color: numberToColor(Math.max(0, Math.min(9, predicted))),
    size: numberToSize(Math.max(0, Math.min(9, predicted))),
    confidence: 0.58,
    weight: ALGO_WEIGHTS[name],
  };
}

export function runEnsemble(history: PeriodResult[], period: number): Prediction {
  const algos: AlgorithmResult[] = [
    trendFlip(history),
    pattern3(history),
    bayesian(history),
    deltaShift(history),
    momentumHotCold(history),
    antiPattern(history),
    fibonacci(history),
    sinWave(history),
    streak(history),
    reversal(history),
    entropyAlgo(history),
    markov(history),
    regression(history),
    chiSquare(history),
    zScore(history),
    volatility(history),
    runLength(history),
    correlation(history),
    smaCross(history),
    emaFast(history),
    rsi(history),
    macd(history),
    bollinger(history),
    stochastic(history),
    williamsR(history),
    cci(history),
    atr(history),
  ];

  const colorVotes: Record<string, number> = { Red: 0, Green: 0, Violet: 0 };
  const sizeVotes: Record<string, number> = { Big: 0, Small: 0 };
  let totalWeight = 0;

  for (const algo of algos) {
    if (algo.color) {
      colorVotes[algo.color] += algo.weight * algo.confidence;
    }
    if (algo.size) {
      sizeVotes[algo.size] += algo.weight * algo.confidence;
    }
    totalWeight += algo.weight * algo.confidence;
  }

  const finalColor = Object.keys(colorVotes).reduce((a, b) =>
    colorVotes[a] > colorVotes[b] ? a : b
  ) as Color;

  const finalSize = Object.keys(sizeVotes).reduce((a, b) =>
    sizeVotes[a] > sizeVotes[b] ? a : b
  ) as Size;

  const rawConf = colorVotes[finalColor] / (totalWeight || 1);
  const confidence = Math.min(0.97, Math.max(0.51, rawConf));

  return {
    color: finalColor,
    size: finalSize,
    confidence,
    algorithms: algos,
    period,
    timestamp: Date.now(),
  };
}
