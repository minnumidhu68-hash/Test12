
import { useState, useEffect, useRef, useCallback } from "react";
import { numberToColor, numberToSize } from "@/lib/algorithms";
import type { Color, Size } from "@/lib/algorithms";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const API = `${BASE}/api/wingo`;

const COLOR_BG: Record<Color, string> = {
  Red: "bg-red-500", Green: "bg-green-500", Violet: "bg-purple-500",
};
const COLOR_TEXT: Record<Color, string> = {
  Red: "text-red-400", Green: "text-green-400", Violet: "text-purple-400",
};
const COLOR_BORDER: Record<Color, string> = {
  Red: "border-red-500", Green: "border-green-500", Violet: "border-purple-500",
};
const COLOR_RING: Record<string, string> = {
  Red: "shadow-red-500/30", Green: "shadow-green-500/30", Violet: "shadow-purple-500/30",
};

interface PredRec {
  prediction: { color: Color; size: Size; confidence: number; period: number };
  actual?: { color: Color; size: Size; number: number; period: number };
  outcome?: "win" | "loss";
  betAmount: number;
  profitLoss: number;
}

interface BotState {
  isRunning: boolean;
  balance: number;
  betAmount: number;
  wins: number;
  losses: number;
  winRate: number;
  totalPL: number;
  currentPeriod: number;
  secondsLeft: number;
  subscribedChats: number;
  predictions: PredRec[];
  history: { number: number; color: Color; size: Size; period: number }[];
}

export default function WingoBotPage() {
  const [botState, setBotState] = useState<BotState | null>(null);
  const [betInput, setBetInput] = useState("10");
  const [manualNum, setManualNum] = useState("");
  const [tab, setTab] = useState<"dashboard" | "history" | "algorithms">("dashboard");
  const [submitting, setSubmitting] = useState(false);
  const [wakeLock, setWakeLock] = useState(false);
  const [lastPred, setLastPred] = useState<PredRec | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const fetchState = useCallback(async () => {
    try {
      const r = await fetch(`${API}/state`);
      if (!r.ok) return;
      const data: BotState = await r.json();
      setBotState(data);
      setBetInput(String(data.betAmount));
      const preds = data.predictions.filter(p => p.outcome);
      if (preds.length > 0) setLastPred(preds[preds.length - 1]);
    } catch {}
  }, []);

  useEffect(() => {
    fetchState();
    const iv = setInterval(fetchState, 1000);
    return () => clearInterval(iv);
  }, [fetchState]);

  // Wake lock
  const requestWakeLock = useCallback(async () => {
    try {
      if ("wakeLock" in navigator) {
        wakeLockRef.current = await (navigator as any).wakeLock.request("screen");
        setWakeLock(true);
        wakeLockRef.current!.addEventListener("release", () => setWakeLock(false));
      }
    } catch {}
  }, []);

  useEffect(() => {
    requestWakeLock();
    const onVisible = () => { if (document.visibilityState === "visible") requestWakeLock(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [requestWakeLock]);

  const submitResult = async (num: number) => {
    if (num < 0 || num > 9) return;
    setSubmitting(true);
    try {
      await fetch(`${API}/result`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ number: num }),
      });
      setManualNum("");
      await fetchState();
    } finally {
      setSubmitting(false);
    }
  };

  const setBet = async (amt: number) => {
    await fetch(`${API}/bet`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: amt }),
    });
    setBetInput(String(amt));
    fetchState();
  };

  const toggleBot = async () => {
    await fetch(`${API}/toggle`, { method: "POST" });
    fetchState();
  };

  const resetAll = async () => {
    if (!confirm("Reset all data?")) return;
    await fetch(`${API}/reset`, { method: "POST" });
    fetchState();
  };

  const s = botState;
  const timerPct = s ? (s.secondsLeft / 30) * 100 : 100;
  const isUrgent = s ? s.secondsLeft <= 5 : false;
  const pending = s?.predictions.findLast(p => !p.outcome);
  const currentColor = pending?.prediction.color;

  return (
    <div className="min-h-screen bg-gray-950 text-white font-mono overflow-x-hidden">
      <div className="max-w-2xl mx-auto px-3 py-4">

        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl font-bold text-yellow-400 tracking-widest">WINGO BOT</h1>
            <p className="text-xs text-gray-500">27-Algorithm Ensemble Engine</p>
          </div>
          <div className="flex items-center gap-2">
            {wakeLock && (
              <span className="text-xs bg-green-900/50 border border-green-700 text-green-400 px-2 py-1 rounded-full animate-pulse">
                WAKE ON
              </span>
            )}
            {s && (
              <span className={`text-xs px-2 py-1 rounded-full border ${s.subscribedChats > 0 ? "bg-blue-900/50 border-blue-700 text-blue-400" : "bg-gray-800 border-gray-700 text-gray-500"}`}>
                TG: {s.subscribedChats}
              </span>
            )}
            <button
              onClick={toggleBot}
              className={`text-xs px-3 py-1.5 rounded-lg font-bold border transition-all ${
                s?.isRunning
                  ? "bg-red-900/50 border-red-700 text-red-400 hover:bg-red-800/60"
                  : "bg-green-900/50 border-green-700 text-green-400 hover:bg-green-800/60"
              }`}
            >
              {s?.isRunning ? "STOP" : "START"}
            </button>
          </div>
        </div>

        {/* Timer + Period */}
        <div className="bg-gray-900 border border-gray-700 rounded-2xl p-4 mb-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wider">Current Period</p>
              <p className="text-2xl font-bold text-white">{s?.currentPeriod.toLocaleString() ?? "—"}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500 uppercase tracking-wider">Next in</p>
              <p className={`text-4xl font-bold tabular-nums ${isUrgent ? "text-red-400 animate-pulse" : "text-yellow-400"}`}>
                {s ? String(s.secondsLeft).padStart(2, "0") : "--"}s
              </p>
            </div>
          </div>
          <div className="w-full bg-gray-800 rounded-full h-2.5 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${isUrgent ? "bg-red-500" : "bg-yellow-400"}`}
              style={{ width: `${timerPct}%` }}
            />
          </div>
        </div>

        {/* Prediction */}
        {pending && (
          <div className={`bg-gray-900 border-2 ${COLOR_BORDER[pending.prediction.color]} rounded-2xl p-4 mb-4 shadow-lg ${COLOR_RING[pending.prediction.color]}`}>
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider">Predicting Period</p>
                <p className="text-lg font-bold text-gray-300">{pending.prediction.period.toLocaleString()}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 mb-1">Confidence</p>
                <p className="text-2xl font-bold text-yellow-400">
                  {(pending.prediction.confidence * 100).toFixed(1)}%
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <div className={`flex-1 ${COLOR_BG[pending.prediction.color]} rounded-xl py-4 flex flex-col items-center`}>
                <p className="text-xs text-white/70 uppercase tracking-wider mb-1">Color</p>
                <p className="text-2xl font-black text-white">{pending.prediction.color}</p>
              </div>
              <div className="flex-1 bg-blue-600 rounded-xl py-4 flex flex-col items-center">
                <p className="text-xs text-white/70 uppercase tracking-wider mb-1">Size</p>
                <p className="text-2xl font-black text-white">{pending.prediction.size}</p>
              </div>
            </div>
            <div className="mt-3 w-full bg-gray-800 rounded-full h-1.5">
              <div
                className={`h-full rounded-full ${COLOR_BG[pending.prediction.color]}`}
                style={{ width: `${pending.prediction.confidence * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Last result outcome */}
        {lastPred?.outcome && (
          <div className={`rounded-xl p-3 mb-4 border text-center ${lastPred.outcome === "win" ? "bg-green-900/30 border-green-700" : "bg-red-900/30 border-red-700"}`}>
            <span className={`text-sm font-bold ${lastPred.outcome === "win" ? "text-green-400" : "text-red-400"}`}>
              {lastPred.outcome === "win" ? "✅ WIN" : "❌ LOSS"}
              {" — "}
              {lastPred.profitLoss >= 0 ? "+" : ""}₹{lastPred.profitLoss.toFixed(2)}
            </span>
          </div>
        )}

        {/* Tabs */}
        <div className="flex bg-gray-900 border border-gray-700 rounded-xl p-1 mb-4">
          {(["dashboard", "history", "algorithms"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${tab === t ? "bg-yellow-400 text-gray-900" : "text-gray-500 hover:text-gray-300"}`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Dashboard */}
        {tab === "dashboard" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-gray-900 border border-gray-700 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">Balance</p>
                <p className="text-xl font-bold text-green-400">₹{s?.balance.toFixed(2) ?? "—"}</p>
              </div>
              <div className="bg-gray-900 border border-gray-700 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">Total P&L</p>
                <p className={`text-xl font-bold ${(s?.totalPL ?? 0) >= 0 ? "text-green-400" : "text-red-400"}`}>
                  {(s?.totalPL ?? 0) >= 0 ? "+" : ""}₹{(s?.totalPL ?? 0).toFixed(2)}
                </p>
              </div>
              <div className="bg-gray-900 border border-gray-700 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">Win Rate</p>
                <p className={`text-xl font-bold ${(s?.winRate ?? 0) >= 0.5 ? "text-green-400" : "text-red-400"}`}>
                  {((s?.winRate ?? 0) * 100).toFixed(1)}%
                </p>
              </div>
              <div className="bg-gray-900 border border-gray-700 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">W / L</p>
                <p className="text-xl font-bold text-yellow-400">{s?.wins ?? 0}W / {s?.losses ?? 0}L</p>
              </div>
            </div>

            {/* Bet */}
            <div className="bg-gray-900 border border-gray-700 rounded-xl p-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-3">Bet Amount (₹)</p>
              <div className="flex gap-2 mb-3 flex-wrap">
                {[10, 25, 50, 100, 200].map((amt) => (
                  <button
                    key={amt}
                    onClick={() => setBet(amt)}
                    className={`flex-1 min-w-[48px] py-2 text-xs font-bold rounded-lg border transition-all ${
                      Number(betInput) === amt
                        ? "bg-yellow-400 border-yellow-400 text-gray-900"
                        : "bg-gray-800 border-gray-600 text-gray-400 hover:border-yellow-600"
                    }`}
                  >
                    {amt}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={betInput}
                  onChange={e => setBetInput(e.target.value)}
                  onBlur={() => { const v = parseFloat(betInput); if (v > 0) setBet(v); }}
                  className="flex-1 bg-gray-800 border border-gray-600 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-yellow-500"
                />
              </div>
            </div>

            {/* Manual Result Entry */}
            <div className="bg-gray-900 border border-gray-700 rounded-xl p-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-3">Enter Result Number (0–9)</p>
              <div className="grid grid-cols-5 gap-2 mb-3">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
                  const col = numberToColor(n);
                  return (
                    <button
                      key={n}
                      disabled={submitting}
                      onClick={() => submitResult(n)}
                      className={`py-3 font-bold text-lg rounded-lg border-2 border-transparent transition-all hover:scale-105 active:scale-95 ${COLOR_BG[col]} text-white disabled:opacity-50`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0} max={9}
                  value={manualNum}
                  onChange={e => setManualNum(e.target.value)}
                  placeholder="Or type number..."
                  className="flex-1 bg-gray-800 border border-gray-600 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-yellow-500"
                />
                <button
                  disabled={submitting}
                  onClick={() => submitResult(parseInt(manualNum))}
                  className="px-4 py-2 bg-yellow-400 text-gray-900 font-bold rounded-lg text-sm hover:bg-yellow-300 transition-all disabled:opacity-50"
                >
                  Submit
                </button>
              </div>
              <p className="text-xs text-gray-600 mt-2">Result auto-syncs to Telegram bot</p>
            </div>

            {/* Color chart */}
            <div className="bg-gray-900 border border-gray-700 rounded-xl p-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-3">Color Reference</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "0, 5 → Violet", color: "bg-purple-500" },
                  { label: "1,3,7,9 → Red", color: "bg-red-500" },
                  { label: "2,4,6,8 → Green", color: "bg-green-500" },
                ].map(item => (
                  <div key={item.label} className="flex items-center gap-2 bg-gray-800 rounded-lg p-2">
                    <div className={`w-3 h-3 rounded-full ${item.color} shrink-0`} />
                    <span className="text-xs text-gray-400">{item.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Termux Commands */}
            <div className="bg-gray-900 border border-yellow-800/60 rounded-xl p-4">
              <p className="text-xs text-yellow-500 uppercase tracking-wider mb-3">Termux 24/7 Commands</p>
              <div className="bg-gray-950 rounded-lg p-3 text-xs space-y-2 overflow-x-auto">
                <div>
                  <p className="text-gray-500 mb-1"># Step 1: Install Termux-API</p>
                  <p className="text-green-400">pkg install termux-api</p>
                </div>
                <div>
                  <p className="text-gray-500 mb-1"># Step 2: Keep screen + session alive</p>
                  <p className="text-green-400">termux-wake-lock</p>
                </div>
                <div>
                  <p className="text-gray-500 mb-1"># Step 3: Show persistent notification</p>
                  <p className="text-green-400 break-all">termux-notification --ongoing --id 1 --title "Wingo Bot" --content "Running 24/7"</p>
                </div>
                <div>
                  <p className="text-gray-500 mb-1"># Step 4: Submit results to your bot via Telegram</p>
                  <p className="text-yellow-400"># Just message your bot: /result 5</p>
                </div>
                <div>
                  <p className="text-gray-500 mb-1"># Step 5: Keep Termux alive in background loop</p>
                  <p className="text-green-400">while true; do sleep 29; echo "tick $(date)"; done</p>
                </div>
              </div>
              <p className="text-xs text-gray-600 mt-2">To submit results automatically, use your Telegram bot commands.</p>
            </div>

            <div className="bg-gray-900 border border-blue-800/60 rounded-xl p-4">
              <p className="text-xs text-blue-400 uppercase tracking-wider mb-2">Telegram Bot Commands</p>
              <div className="text-xs space-y-1.5 text-gray-400">
                <p><span className="text-yellow-400">/start</span> — Subscribe to auto-predictions</p>
                <p><span className="text-yellow-400">/predict</span> — Get prediction now</p>
                <p><span className="text-yellow-400">/result 5</span> — Submit result (0-9)</p>
                <p><span className="text-yellow-400">/stats</span> — View stats & balance</p>
                <p><span className="text-yellow-400">/setbet 50</span> — Set bet amount</p>
                <p><span className="text-yellow-400">/stop</span> — Unsubscribe</p>
              </div>
            </div>

            <button
              onClick={resetAll}
              className="w-full py-3 bg-gray-800 border border-red-900 text-red-400 text-xs font-bold rounded-xl hover:bg-red-900/30 transition-all"
            >
              RESET ALL DATA
            </button>
          </div>
        )}

        {/* History Tab */}
        {tab === "history" && (
          <div className="space-y-2">
            <p className="text-xs text-gray-500 mb-3">Last {Math.min(s?.predictions.length ?? 0, 50)} predictions</p>
            {(s?.predictions ?? []).slice(-50).reverse().map((rec, i) => {
              const pred = rec.prediction;
              const isPending = !rec.outcome;
              const isWin = rec.outcome === "win";
              return (
                <div
                  key={i}
                  className={`bg-gray-900 border rounded-xl p-3 ${isPending ? "border-yellow-700/50" : isWin ? "border-green-700/50" : "border-red-700/50"}`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${isPending ? "bg-yellow-900/50 text-yellow-400" : isWin ? "bg-green-900/50 text-green-400" : "bg-red-900/50 text-red-400"}`}>
                        {isPending ? "PENDING" : isWin ? "WIN" : "LOSS"}
                      </span>
                      <span className="text-xs text-gray-500">Period {pred.period}</span>
                    </div>
                    {!isPending && (
                      <span className={`text-sm font-bold ${rec.profitLoss >= 0 ? "text-green-400" : "text-red-400"}`}>
                        {rec.profitLoss >= 0 ? "+" : ""}₹{rec.profitLoss.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-3 mt-2 text-xs">
                    <span className="text-gray-500">Pred:</span>
                    <span className={`font-bold ${COLOR_TEXT[pred.color]}`}>{pred.color}</span>
                    <span className="text-blue-400">{pred.size}</span>
                    {rec.actual && (
                      <>
                        <span className="text-gray-500">Actual:</span>
                        <span className={`font-bold ${COLOR_TEXT[rec.actual.color]}`}>{rec.actual.color}</span>
                        <span className="text-blue-400">{rec.actual.size}</span>
                        <span className="text-gray-400">({rec.actual.number})</span>
                      </>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="flex-1 bg-gray-800 rounded-full h-1">
                      <div className={`h-full rounded-full ${COLOR_BG[pred.color]}`} style={{ width: `${pred.confidence * 100}%` }} />
                    </div>
                    <span className="text-xs text-gray-500">{(pred.confidence * 100).toFixed(0)}%</span>
                  </div>
                </div>
              );
            })}
            {(!s?.predictions.length) && (
              <div className="text-center py-12 text-gray-600">
                <p>No predictions yet</p>
                <p className="text-xs mt-1">Message your Telegram bot /start to begin</p>
              </div>
            )}
          </div>
        )}

        {/* Algorithms Tab */}
        {tab === "algorithms" && (
          <div className="space-y-2">
            <div className="bg-gray-900 border border-yellow-700/50 rounded-xl p-3 mb-3">
              <p className="text-xs text-yellow-400 font-bold">━━━━━━━ 27-Algorithm Ensemble Engine</p>
              <p className="text-xs text-gray-500 mt-1">All algorithms vote with weighted confidence. Last prediction shown.</p>
            </div>
            {(s?.predictions.slice(-1)[0]?.prediction as any)?.algorithms ? (
              (s!.predictions.slice(-1)[0].prediction as any).algorithms.map((algo: any, i: number) => (
                <div key={i} className="bg-gray-900 border border-gray-700 rounded-xl p-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-yellow-400">{algo.name}</span>
                    <span className="text-xs text-gray-500">w:{algo.weight?.toFixed(1)}</span>
                  </div>
                  {algo.color ? (
                    <div className="flex items-center gap-3">
                      <span className={`text-xs font-bold ${COLOR_TEXT[algo.color as Color]}`}>{algo.color}</span>
                      <span className="text-xs text-blue-400">{algo.size}</span>
                      <div className="flex-1 bg-gray-800 rounded-full h-1">
                        <div className={`h-full rounded-full ${COLOR_BG[algo.color as Color]}`} style={{ width: `${algo.confidence * 100}%` }} />
                      </div>
                      <span className="text-xs text-gray-500">{(algo.confidence * 100).toFixed(0)}%</span>
                    </div>
                  ) : (
                    <p className="text-xs text-gray-600">Need more history...</p>
                  )}
                </div>
              ))
            ) : (
              <div className="text-center py-12 text-gray-600">
                <p>No prediction data yet</p>
                <p className="text-xs mt-1">Message /predict to your Telegram bot</p>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
