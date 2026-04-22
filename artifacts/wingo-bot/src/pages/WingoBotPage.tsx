
import { useState, useEffect, useRef, useCallback } from "react";
import { runEnsemble, numberToColor, numberToSize } from "@/lib/algorithms";
import type { Color, Size, PeriodResult, Prediction } from "@/lib/algorithms";
import type { PredictionRecord } from "@/lib/storage";
import {
  loadHistory, saveHistory,
  loadPredictions, savePredictions,
  loadBetAmount, saveBetAmount,
  loadBalance, saveBalance,
  clearAll,
} from "@/lib/storage";
import { getCurrentPeriod, getSecondsUntilNext, getMillisUntilNext } from "@/lib/period";

const COLOR_BG: Record<Color, string> = {
  Red: "bg-red-500",
  Green: "bg-green-500",
  Violet: "bg-purple-500",
};

const COLOR_TEXT: Record<Color, string> = {
  Red: "text-red-400",
  Green: "text-green-400",
  Violet: "text-purple-400",
};

const COLOR_BORDER: Record<Color, string> = {
  Red: "border-red-500",
  Green: "border-green-500",
  Violet: "border-purple-500",
};

const COLOR_GLOW: Record<Color, string> = {
  Red: "shadow-red-500/40",
  Green: "shadow-green-500/40",
  Violet: "shadow-purple-500/40",
};

export default function WingoBotPage() {
  const [history, setHistory] = useState<PeriodResult[]>(() => loadHistory());
  const [predictions, setPredictions] = useState<PredictionRecord[]>(() => loadPredictions());
  const [currentPrediction, setCurrentPrediction] = useState<Prediction | null>(null);
  const [betAmount, setBetAmount] = useState<number>(() => loadBetAmount());
  const [balance, setBalance] = useState<number>(() => loadBalance());
  const [timeLeft, setTimeLeft] = useState<number>(getSecondsUntilNext());
  const [period, setPeriod] = useState<number>(getCurrentPeriod());
  const [manualNumber, setManualNumber] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"dashboard" | "history" | "algorithms">("dashboard");
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);
  const [lastPeriodForPrediction, setLastPeriodForPrediction] = useState<number>(0);

  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const predictedPeriodRef = useRef<number>(0);

  const requestWakeLock = useCallback(async () => {
    try {
      if ("wakeLock" in navigator) {
        wakeLockRef.current = await navigator.wakeLock.request("screen");
        setWakeLockActive(true);
        wakeLockRef.current.addEventListener("release", () => {
          setWakeLockActive(false);
        });
      }
    } catch {}
  }, []);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      await wakeLockRef.current.release();
      wakeLockRef.current = null;
      setWakeLockActive(false);
    }
  }, []);

  useEffect(() => {
    if (isRunning) {
      requestWakeLock();
    } else {
      releaseWakeLock();
    }
  }, [isRunning, requestWakeLock, releaseWakeLock]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && isRunning) {
        requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [isRunning, requestWakeLock]);

  const generatePrediction = useCallback((hist: PeriodResult[], per: number) => {
    if (!isRunning) return;
    const pred = runEnsemble(hist, per + 1);
    setCurrentPrediction(pred);

    const record: PredictionRecord = {
      prediction: pred,
      betAmount,
      profitLoss: 0,
      outcome: "pending",
    };
    const updated = [...predictions, record];
    setPredictions(updated);
    savePredictions(updated);
    predictedPeriodRef.current = pred.period;
  }, [isRunning, betAmount, predictions]);

  useEffect(() => {
    const update = () => {
      const newPeriod = getCurrentPeriod();
      const secs = getSecondsUntilNext();
      setTimeLeft(secs);
      setPeriod(newPeriod);

      if (newPeriod !== lastPeriodForPrediction && secs <= 28) {
        setLastPeriodForPrediction(newPeriod);
        setHistory((prev) => {
          generatePrediction(prev, newPeriod);
          return prev;
        });
      }
    };

    timerRef.current = setInterval(update, 500);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [lastPeriodForPrediction, generatePrediction]);

  useEffect(() => {
    if (history.length > 0 && currentPrediction === null) {
      generatePrediction(history, getCurrentPeriod());
    }
  }, []);

  const submitResult = useCallback((numStr: string) => {
    const num = parseInt(numStr);
    if (isNaN(num) || num < 0 || num > 9) return;

    const color = numberToColor(num);
    const size = numberToSize(num);
    const periodNum = getCurrentPeriod() - 1;

    const result: PeriodResult = { period: periodNum, color, size, number: num };
    const newHistory = [...history, result];
    setHistory(newHistory);
    saveHistory(newHistory);

    if (predictions.length > 0 && currentPrediction) {
      const lastPred = predictions[predictions.length - 1];
      if (lastPred.outcome === "pending" && lastPred.prediction.period === currentPrediction.period) {
        const colorWin = lastPred.prediction.color === color;
        const sizeWin = lastPred.prediction.size === size;
        const win = colorWin && sizeWin;

        let profitLoss: number;
        let newBalance: number;

        if (win) {
          profitLoss = lastPred.betAmount * 1.9;
          newBalance = balance + profitLoss;
        } else if (colorWin || sizeWin) {
          profitLoss = -lastPred.betAmount * 0.5;
          newBalance = balance + profitLoss;
        } else {
          profitLoss = -lastPred.betAmount;
          newBalance = balance + profitLoss;
        }

        const updatedRecord: PredictionRecord = {
          ...lastPred,
          actual: result,
          outcome: win ? "win" : "loss",
          profitLoss,
        };
        const updatedPreds = [...predictions.slice(0, -1), updatedRecord];
        setPredictions(updatedPreds);
        savePredictions(updatedPreds);

        const clampedBalance = Math.max(0, newBalance);
        setBalance(clampedBalance);
        saveBalance(clampedBalance);
      }
    }

    setManualNumber("");
    generatePrediction(newHistory, getCurrentPeriod());
  }, [history, predictions, currentPrediction, balance, generatePrediction]);

  const settled = predictions.filter((p) => p.outcome !== "pending");
  const wins = settled.filter((p) => p.outcome === "win").length;
  const winRate = settled.length > 0 ? (wins / settled.length) * 100 : 0;
  const totalProfit = settled.reduce((a, b) => a + b.profitLoss, 0);
  const initialBalance = loadBalance() + settled.reduce((a, b) => a - b.profitLoss, 0);

  const handleClear = () => {
    clearAll();
    setHistory([]);
    setPredictions([]);
    setCurrentPrediction(null);
    setBalance(1000);
    setManualNumber("");
  };

  const timerPercent = (timeLeft / 30) * 100;
  const isUrgent = timeLeft <= 5;

  return (
    <div className="min-h-screen bg-gray-950 text-white font-mono overflow-x-hidden">
      <div className="max-w-2xl mx-auto px-3 py-4">

        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl font-bold text-yellow-400 tracking-wider">
              WINGO BOT
            </h1>
            <p className="text-xs text-gray-500">27-Algorithm Ensemble Engine</p>
          </div>
          <div className="flex items-center gap-2">
            {wakeLockActive && (
              <span className="text-xs bg-green-900/50 border border-green-700 text-green-400 px-2 py-1 rounded-full">
                WAKE ON
              </span>
            )}
            <button
              onClick={() => setIsRunning((r) => !r)}
              className={`text-xs px-3 py-1.5 rounded-lg font-bold border transition-all ${
                isRunning
                  ? "bg-red-900/50 border-red-700 text-red-400 hover:bg-red-800/60"
                  : "bg-green-900/50 border-green-700 text-green-400 hover:bg-green-800/60"
              }`}
            >
              {isRunning ? "STOP" : "START"}
            </button>
          </div>
        </div>

        {/* Timer + Period */}
        <div className="bg-gray-900 border border-gray-700 rounded-2xl p-4 mb-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wider">Current Period</p>
              <p className="text-2xl font-bold text-white">{period.toLocaleString()}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500 uppercase tracking-wider">Next in</p>
              <p className={`text-4xl font-bold tabular-nums ${isUrgent ? "text-red-400 animate-pulse" : "text-yellow-400"}`}>
                {String(timeLeft).padStart(2, "0")}s
              </p>
            </div>
          </div>
          <div className="w-full bg-gray-800 rounded-full h-2.5 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${isUrgent ? "bg-red-500" : "bg-yellow-400"}`}
              style={{ width: `${timerPercent}%` }}
            />
          </div>
        </div>

        {/* Prediction Box */}
        {currentPrediction && (
          <div className={`bg-gray-900 border-2 ${COLOR_BORDER[currentPrediction.color]} rounded-2xl p-4 mb-4 shadow-lg ${COLOR_GLOW[currentPrediction.color]}`}>
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wider">Predicting Period</p>
                <p className="text-lg font-bold text-gray-300">{currentPrediction.period.toLocaleString()}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 mb-1">Confidence</p>
                <p className="text-2xl font-bold text-yellow-400">
                  {(currentPrediction.confidence * 100).toFixed(1)}%
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <div className={`flex-1 ${COLOR_BG[currentPrediction.color]} rounded-xl py-4 flex flex-col items-center`}>
                <p className="text-xs text-white/70 uppercase tracking-wider mb-1">Color</p>
                <p className="text-2xl font-black text-white">{currentPrediction.color}</p>
              </div>
              <div className="flex-1 bg-blue-600 rounded-xl py-4 flex flex-col items-center">
                <p className="text-xs text-white/70 uppercase tracking-wider mb-1">Size</p>
                <p className="text-2xl font-black text-white">{currentPrediction.size}</p>
              </div>
            </div>

            <div className="mt-3">
              <div className="w-full bg-gray-800 rounded-full h-1.5">
                <div
                  className={`h-full rounded-full ${COLOR_BG[currentPrediction.color]}`}
                  style={{ width: `${currentPrediction.confidence * 100}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex bg-gray-900 border border-gray-700 rounded-xl p-1 mb-4">
          {(["dashboard", "history", "algorithms"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
                activeTab === tab
                  ? "bg-yellow-400 text-gray-900"
                  : "text-gray-500 hover:text-gray-300"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Dashboard Tab */}
        {activeTab === "dashboard" && (
          <div className="space-y-4">
            {/* Stats Row */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-gray-900 border border-gray-700 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">Balance</p>
                <p className="text-xl font-bold text-green-400">₹{balance.toFixed(2)}</p>
              </div>
              <div className="bg-gray-900 border border-gray-700 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">Total Profit</p>
                <p className={`text-xl font-bold ${totalProfit >= 0 ? "text-green-400" : "text-red-400"}`}>
                  {totalProfit >= 0 ? "+" : ""}₹{totalProfit.toFixed(2)}
                </p>
              </div>
              <div className="bg-gray-900 border border-gray-700 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">Win Rate</p>
                <p className={`text-xl font-bold ${winRate >= 50 ? "text-green-400" : "text-red-400"}`}>
                  {winRate.toFixed(1)}%
                </p>
              </div>
              <div className="bg-gray-900 border border-gray-700 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">Predictions</p>
                <p className="text-xl font-bold text-yellow-400">
                  {wins}W / {settled.length - wins}L
                </p>
              </div>
            </div>

            {/* Bet Amount */}
            <div className="bg-gray-900 border border-gray-700 rounded-xl p-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-3">Bet Amount (₹)</p>
              <div className="flex gap-2 mb-3">
                {[10, 25, 50, 100, 200].map((amt) => (
                  <button
                    key={amt}
                    onClick={() => { setBetAmount(amt); saveBetAmount(amt); }}
                    className={`flex-1 py-2 text-xs font-bold rounded-lg border transition-all ${
                      betAmount === amt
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
                  value={betAmount}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (v > 0) { setBetAmount(v); saveBetAmount(v); }
                  }}
                  className="flex-1 bg-gray-800 border border-gray-600 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-yellow-500"
                />
              </div>
            </div>

            {/* Manual Result Entry */}
            <div className="bg-gray-900 border border-gray-700 rounded-xl p-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-3">Enter Result (0-9)</p>
              <div className="grid grid-cols-5 gap-2 mb-3">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
                  const col = numberToColor(n);
                  return (
                    <button
                      key={n}
                      onClick={() => submitResult(n.toString())}
                      className={`py-3 font-bold text-lg rounded-lg border-2 transition-all hover:scale-105 active:scale-95 ${COLOR_BG[col]} border-transparent text-white`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  max={9}
                  value={manualNumber}
                  onChange={(e) => setManualNumber(e.target.value)}
                  placeholder="Type number..."
                  className="flex-1 bg-gray-800 border border-gray-600 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-yellow-500"
                />
                <button
                  onClick={() => submitResult(manualNumber)}
                  className="px-4 py-2 bg-yellow-400 text-gray-900 font-bold rounded-lg text-sm hover:bg-yellow-300 transition-all"
                >
                  Submit
                </button>
              </div>
            </div>

            {/* Color Legend */}
            <div className="bg-gray-900 border border-gray-700 rounded-xl p-4">
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-3">Color Chart</p>
              <div className="flex gap-2">
                {[
                  { label: "0, 5 = Violet", color: "bg-purple-500" },
                  { label: "1,3,7,9 = Red", color: "bg-red-500" },
                  { label: "2,4,6,8 = Green", color: "bg-green-500" },
                ].map((item) => (
                  <div key={item.label} className="flex-1 flex items-center gap-2 bg-gray-800 rounded-lg p-2">
                    <div className={`w-3 h-3 rounded-full ${item.color} shrink-0`} />
                    <span className="text-xs text-gray-400">{item.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Termux Command Info */}
            <div className="bg-gray-900 border border-yellow-700/50 rounded-xl p-4">
              <p className="text-xs text-yellow-500 uppercase tracking-wider mb-2">Termux Wake Command (24/7)</p>
              <div className="bg-gray-800 rounded-lg p-3 font-mono text-xs text-green-400 space-y-1 overflow-x-auto">
                <p className="text-gray-500"># Keep Termux alive 24/7 (prevent sleep)</p>
                <p>termux-wake-lock</p>
                <p className="text-gray-500"># Open browser with bot running</p>
                <p>termux-open-url "https://your-bot-url.replit.app"</p>
                <p className="text-gray-500"># Keep session alive (run in background)</p>
                <p>while true; do sleep 25; echo "alive"; done &</p>
                <p className="text-gray-500"># Prevent Termux from being killed</p>
                <p>termux-notification --ongoing --title "Wingo Bot" --content "Running 24/7"</p>
              </div>
            </div>

            <button
              onClick={handleClear}
              className="w-full py-3 bg-gray-800 border border-red-900 text-red-400 text-xs font-bold rounded-xl hover:bg-red-900/30 transition-all"
            >
              RESET ALL DATA
            </button>
          </div>
        )}

        {/* History Tab */}
        {activeTab === "history" && (
          <div className="space-y-2">
            <p className="text-xs text-gray-500 mb-3">Last {Math.min(predictions.length, 50)} predictions</p>
            {predictions.slice(-50).reverse().map((rec, i) => {
              const pred = rec.prediction;
              const isWin = rec.outcome === "win";
              const isPending = rec.outcome === "pending";
              return (
                <div
                  key={i}
                  className={`bg-gray-900 border rounded-xl p-3 ${
                    isPending ? "border-yellow-700/50" :
                    isWin ? "border-green-700/50" : "border-red-700/50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        isPending ? "bg-yellow-900/50 text-yellow-400" :
                        isWin ? "bg-green-900/50 text-green-400" : "bg-red-900/50 text-red-400"
                      }`}>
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
                  <div className="flex gap-3 mt-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-gray-500">Pred:</span>
                      <span className={`text-xs font-bold ${COLOR_TEXT[pred.color]}`}>{pred.color}</span>
                      <span className="text-xs text-blue-400">{pred.size}</span>
                    </div>
                    {rec.actual && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-gray-500">Actual:</span>
                        <span className={`text-xs font-bold ${COLOR_TEXT[rec.actual.color]}`}>{rec.actual.color}</span>
                        <span className="text-xs text-blue-400">{rec.actual.size}</span>
                        <span className="text-xs text-gray-400">({rec.actual.number})</span>
                      </div>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="flex-1 bg-gray-800 rounded-full h-1">
                      <div
                        className={`h-full rounded-full ${COLOR_BG[pred.color]}`}
                        style={{ width: `${pred.confidence * 100}%` }}
                      />
                    </div>
                    <span className="text-xs text-gray-500">{(pred.confidence * 100).toFixed(0)}%</span>
                  </div>
                </div>
              );
            })}
            {predictions.length === 0 && (
              <div className="text-center py-12 text-gray-600">
                <p>No predictions yet</p>
                <p className="text-xs mt-1">Start the bot and enter results</p>
              </div>
            )}
          </div>
        )}

        {/* Algorithms Tab */}
        {activeTab === "algorithms" && (
          <div className="space-y-2">
            <div className="bg-gray-900 border border-yellow-700/50 rounded-xl p-3 mb-3">
              <p className="text-xs text-yellow-400 font-bold mb-1">━━━━━━━</p>
              <p className="text-xs text-yellow-400 font-bold">27-Algorithm Ensemble Engine</p>
              <p className="text-xs text-gray-500 mt-1">All algorithms vote with weighted confidence scores</p>
            </div>
            {currentPrediction?.algorithms.map((algo, i) => (
              <div key={i} className="bg-gray-900 border border-gray-700 rounded-xl p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-yellow-400">{algo.name}</span>
                  <span className="text-xs text-gray-500">W:{algo.weight.toFixed(1)}</span>
                </div>
                {algo.color ? (
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-bold ${COLOR_TEXT[algo.color]}`}>{algo.color}</span>
                    <span className="text-xs text-blue-400">{algo.size}</span>
                    <div className="flex-1 bg-gray-800 rounded-full h-1">
                      <div
                        className={`h-full rounded-full ${COLOR_BG[algo.color]}`}
                        style={{ width: `${algo.confidence * 100}%` }}
                      />
                    </div>
                    <span className="text-xs text-gray-500">{(algo.confidence * 100).toFixed(0)}%</span>
                  </div>
                ) : (
                  <p className="text-xs text-gray-600">Need more data...</p>
                )}
              </div>
            ))}
            {!currentPrediction && (
              <div className="text-center py-12 text-gray-600">
                <p>No prediction generated yet</p>
                <p className="text-xs mt-1">Bot needs to run first</p>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
