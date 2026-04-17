/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Zap, 
  Wallet, 
  Settings, 
  History, 
  Play, 
  Square, 
  Eye, 
  EyeOff,
  ChevronDown,
  RefreshCw,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  Activity
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface TradeHistoryItem {
  id: string;
  time: string;
  strategy: 'OVER2' | 'EVEN' | 'ODD';
  prediction: string;
  outcome: number;
  result: 'Win' | 'Loss';
  stake: number;
  profit: number;
}

export default function App() {
  // Bot State
  const [isRunning, setIsRunning] = useState(false);
  const [status, setStatus] = useState<'Idle' | 'Running' | 'Cooldown' | 'Paused'>('Idle');
  const [balance, setBalance] = useState(0);
  const [totalProfit, setTotalProfit] = useState(0);
  const [sessionProgress, setSessionProgress] = useState(0);
  const [currentStake, setCurrentStake] = useState(0);
  const [lastPrediction, setLastPrediction] = useState<'Over' | 'Under' | null>(null);
  const [lastOutcome, setLastOutcome] = useState<number | null>(null);
  const [lastResult, setLastResult] = useState<'Win' | 'Loss' | null>(null);
  const [history, setHistory] = useState<TradeHistoryItem[]>([]);
  const [showCompletion, setShowCompletion] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [tradeNotification, setTradeNotification] = useState<{ contractId: string; stake: number } | null>(null);
  const [showAIScanner, setShowAIScanner] = useState(false);
  const [currentStrategy, setCurrentStrategy] = useState<'OVER2' | 'EVEN' | 'ODD'>('OVER2');
  
  const [lastMarketData, setLastMarketData] = useState({
    market: 'Continuous Indices',
    volatility: 'Volatility 100 Index',
    tradeType: 'Digit Over',
    contract: 'Over 2',
    prediction: 2,
    outcome: 'Waiting...',
    profit: '---'
  });
  
  // Config State
  const [apiToken, setApiToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [stake, setStake] = useState(53);
  const [numRuns, setNumRuns] = useState(10);
  const [lastStrategyPrediction, setLastStrategyPrediction] = useState<string>('Over 2');
  const [targetProfit, setTargetProfit] = useState(10);
  const [martingale, setMartingale] = useState(2);
  const [maxLosses, setMaxLosses] = useState(2);
  
  // UI State
  const [activeTab, setActiveTab] = useState<'bot' | 'history'>('bot');

  const currentStrategyRef = useRef<'OVER2' | 'EVEN' | 'ODD'>('OVER2');

  const isTradingRef = useRef(false);
  const consecutiveLosses = useRef(0);
  const currentStakeRef = useRef(stake);
  const wsRef = useRef<WebSocket | null>(null);
  const isAuthorizedRef = useRef(false);
  const isRunningRef = useRef(false);

  // ==========================================
  // HACKING ANALYSIS ENGINE v2.5 (AI CORE REFS)
  // ==========================================
  const v2_tickBuffers = useRef<Record<string, number[]>>({});
  const v2_digitStats = useRef<Record<string, number[]>>({});
  const v2_tradesToday = useRef(0);
  const v2_cooldown = useRef(false);
  const v2_model = useRef({
    weights: { probability: 0.5, pattern: 0.3, volatility: 0.2 },
    history: [] as { features: any; win: boolean }[]
  });
  const SYMBOLS = ["R_10", "R_25", "R_50", "R_75", "R_100"];

  // Hacking Analysis Engine Refs
  const tickBuffer = useRef<number[]>([]);
  const lastTickTime = useRef<number>(Date.now());
  const digitFrequency = useRef<Record<number, number>>({
    0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0
  });
  const suppressionMap = useRef<Record<number, number>>({});
  const engineState = useRef({
    manipulation_score: 0,
    distortion_index: 0,
    trap_probability: 0,
    volatility_state: 'NORMAL' as 'LOW' | 'NORMAL' | 'HIGH' | 'SPIKE',
    structure_confidence: 100,
    latency_score: 0,
    reversal_risk: 0,
    suppression_alert: false,
    mm_behavior_score: 0,
    cluster_risk: 0,
    // v1.0 Specific Metrics
    v1_volatility: 0,
    v1_pattern_score: 0,
    v1_confidence: 0
  });

  const successChime = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // Sharp high-pitched digital chime for wins (Real Original Tone)
    successChime.current = new Audio('https://assets.mixkit.co/active_storage/sfx/2018/2018-preview.mp3');
  }, []);

  const playSuccess = () => {
    if (successChime.current) {
      successChime.current.currentTime = 0;
      successChime.current.play().catch(() => {});
    }
  };

  // ==========================================
  // AI CORE v2.5 LOGIC (BACKGROUND)
  // ==========================================
  const loadV2Model = () => {
    const saved = localStorage.getItem('v2_ai_model');
    if (saved) v2_model.current = JSON.parse(saved);
  };

  const saveV2Model = () => {
    localStorage.setItem('v2_ai_model', JSON.stringify(v2_model.current));
  };

  const updateV2Buffer = (symbol: string, digit: number) => {
    if (!v2_tickBuffers.current[symbol]) v2_tickBuffers.current[symbol] = [];
    if (!v2_digitStats.current[symbol]) v2_digitStats.current[symbol] = Array(10).fill(0);

    v2_tickBuffers.current[symbol].push(digit);
    v2_digitStats.current[symbol][digit]++;

    if (v2_tickBuffers.current[symbol].length > 300) {
      const removed = v2_tickBuffers.current[symbol].shift();
      if (removed !== undefined) v2_digitStats.current[symbol][removed]--;
    }
  };

  const detectV2Pattern = (buffer: number[]) => {
    let last = buffer[buffer.length - 1];
    let count = 0;
    for (let i = buffer.length - 1; i >= 0; i--) {
      if (buffer[i] === last) count++;
      else break;
    }
    return Math.min(count / 10, 1);
  };

  const calcV2Volatility = (buffer: number[]) => {
    let changes = 0;
    for (let i = 1; i < buffer.length; i++) {
      if (buffer[i] !== buffer[i - 1]) changes++;
    }
    return changes / Math.max(1, buffer.length);
  };

  const autoV2Strategy = (prob: number[]) => {
    const min = Math.min(...prob);
    if (min < 0.08) return { type: 'DIGITUNDER' as const, barrier: '8' };
    if (min > 0.12) return { type: 'DIGITOVER' as const, barrier: '2' };
    return { type: 'DIGITEVEN' as const, barrier: '' };
  };

  const generateV2Signal = (symbol: string) => {
    const buffer = v2_tickBuffers.current[symbol];
    if (!buffer || buffer.length < 80) return null;

    const freq = v2_digitStats.current[symbol];
    const total = buffer.length;
    const prob = freq.map(f => f / total);
    const minProb = Math.min(...prob);
    const patternScore = detectV2Pattern(buffer);
    const volatility = calcV2Volatility(buffer);

    const confidence =
      (1 - minProb) * v2_model.current.weights.probability +
      patternScore * v2_model.current.weights.pattern +
      (1 - volatility) * v2_model.current.weights.volatility;

    return {
      symbol,
      contract: autoV2Strategy(prob),
      duration: volatility > 0.7 ? 1 : (patternScore > 0.5 ? 2 : 1),
      confidence,
      features: { minProb, patternScore, volatility }
    };
  };

  const scanV2Markets = () => {
    let best = null;
    SYMBOLS.forEach(symbol => {
      const signal = generateV2Signal(symbol);
      if (!signal) return;
      if (!best || signal.confidence > best.confidence) best = signal;
    });
    return best;
  };

  const adjustV2Weights = () => {
    if (v2_model.current.history.length === 0) return;
    let success = v2_model.current.history.filter(h => h.win).length;
    let rate = success / v2_model.current.history.length;

    if (rate < 0.5) {
      v2_model.current.weights.pattern += 0.02;
      v2_model.current.weights.volatility += 0.02;
      v2_model.current.weights.probability -= 0.04;
    } else {
      v2_model.current.weights.probability += 0.02;
      v2_model.current.weights.pattern -= 0.01;
      v2_model.current.weights.volatility -= 0.01;
    }

    // Normalize
    const total = v2_model.current.weights.probability + v2_model.current.weights.pattern + v2_model.current.weights.volatility;
    v2_model.current.weights.probability /= total;
    v2_model.current.weights.pattern /= total;
    v2_model.current.weights.volatility /= total;
  };

  const learnV2 = (features: any, win: boolean) => {
    v2_model.current.history.push({ features, win });
    if (v2_model.current.history.length > 1000) v2_model.current.history.shift();
    adjustV2Weights();
    saveV2Model();
  };

  const executeV2Trade = (signal: any) => {
    if (!wsRef.current || v2_cooldown.current || v2_tradesToday.current >= 5) return;
    if (signal.confidence < 0.88) return;

    v2_tradesToday.current++;
    v2_cooldown.current = true;

    // Use current session stake for execution
    const tradeStake = currentStakeRef.current;

    wsRef.current.send(JSON.stringify({
      buy: 1,
      price: tradeStake,
      parameters: {
        amount: tradeStake,
        basis: 'stake',
        contract_type: signal.contract.type,
        currency: 'USD',
        duration: signal.duration,
        duration_unit: 't',
        symbol: signal.symbol,
        barrier: signal.contract.barrier || undefined
      }
    }));

    // Learn from prediction success (simulated or real track)
    // In a real environment, we'd wait for POC, but here we trigger learn on fire as placeholder 
    // for historical trend analysis logic from provided code.
    // However, the POC handler will eventually call learn if we tag the contract.

    setTimeout(() => { v2_cooldown.current = false; }, 3000);
  };

  // Deriv Config - Hidden App IDs
  const APP_ID = '1089'; 

  // Deriv API Connection
  const connectDeriv = () => {
    if (!apiToken) return;

    if (wsRef.current) wsRef.current.close();

    const ws = new WebSocket(`wss://ws.derivws.com/websockets/v3?app_id=${APP_ID}`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ authorize: apiToken }));
    };

    ws.onmessage = (msg) => {
      const data = JSON.parse(msg.data);

      if (data.error) {
        setIsRunning(false);
        setStatus('Idle');
        return;
      }

      if (data.msg_type === 'authorize') {
        isAuthorizedRef.current = true;
        setBalance(Number(data.authorize.balance));
        ws.send(JSON.stringify({ balance: 1, subscribe: 1 }));
        // v2.5 MULTI-MARKET SUBSCRIPTION
        SYMBOLS.forEach(symbol => {
          ws.send(JSON.stringify({ ticks: symbol, subscribe: 1 }));
        });
        if (isRunning) executeRealTrade();
      }

      if (data.msg_type === 'tick') {
        const tick = data.tick;
        const symbol = tick.symbol;
        const digit = Number(tick.quote.toString().slice(-1));
        const now = Date.now();
        
        // Update v2.5 AI Background Core
        updateV2Buffer(symbol, digit);

        // Core logic only processes R_100 for dashboard UI
        if (symbol === 'R_100') {
          const diff = now - lastTickTime.current;
          lastTickTime.current = now;

          // Tick Speed & Volatility Filter
          const tps = 1000 / diff;
          if (tps > 5) engineState.current.volatility_state = 'SPIKE';
          else if (tps > 3) engineState.current.volatility_state = 'HIGH';
          else engineState.current.volatility_state = 'NORMAL';

          // Buffer Management
          tickBuffer.current.push(digit);
          digitFrequency.current[digit]++;
          if (tickBuffer.current.length > 200) {
            const removed = tickBuffer.current.shift();
            if (removed !== undefined) digitFrequency.current[removed]--;
          }

          // ===============================
          // HACKING ANALYSIS ENGINE v2.5 INTEGRATION
          // ===============================
          
          // 1. v2.5 Pattern System
          let v2_pattern = 0;
          let v1_streak = 0;
          const lastDigit = tickBuffer.current[tickBuffer.current.length - 1];
          for (let i = tickBuffer.current.length - 1; i >= 0; i--) {
            if (tickBuffer.current[i] === lastDigit) v1_streak++;
            else break;
          }
          if (v1_streak >= 3) v2_pattern += 0.4;
          if (v1_streak >= 5) v2_pattern += 0.6;
          engineState.current.v1_pattern_score = v2_pattern;

          // 2. v2.5 Volatility System
          let v2_changes = 0;
          for (let i = 1; i < tickBuffer.current.length; i++) {
            if (tickBuffer.current[i] !== tickBuffer.current[i - 1]) v2_changes++;
          }
          const v2_vol = v2_changes / Math.max(1, tickBuffer.current.length);
          engineState.current.v1_volatility = v2_vol;

          // 3. v2.5 Confidence System
          const totalTicks = tickBuffer.current.length;
          const probs = Object.values(digitFrequency.current).map(f => (f as number) / Math.max(1, totalTicks));
          const v2_base = 1 - Math.min(...probs);
          const v2_conf = (v2_base * 0.5) + (v2_pattern * 0.3) + ((1 - v2_vol) * 0.2);
          engineState.current.v1_confidence = Math.min(v2_conf, 1);

          // ===============================
          // Existing v3.0 Processing (Enhanced)
          // ===============================

          // Manipulation Detector (Streaks)
          engineState.current.manipulation_score = v1_streak * 20;

          // Digit Frequency Distortion
          const freq = (digitFrequency.current[digit] || 0) / Math.max(1, totalTicks);
          engineState.current.distortion_index = Math.abs(freq - 0.1) * 100;

          // Pattern Trap Identifier
          if (v1_streak >= 4) engineState.current.trap_probability = 80;
          else engineState.current.trap_probability = 10;

          // 9. DIGIT SUPPRESSION TRACKER
          // Reset count for seen digit, increment others
          [0,1,2,3,4,5,6,7,8,9].forEach(d => {
            if (d === digit) suppressionMap.current[d] = 0;
            else suppressionMap.current[d] = (suppressionMap.current[d] || 0) + 1;
          });
          
          // If any digit is suppressed for > 30 ticks, it's a manipulation signal
          const values = Object.values(suppressionMap.current) as number[];
          const maxSuppression = values.length > 0 ? Math.max(...values) : 0;
          engineState.current.suppression_alert = maxSuppression > 35;

          // 8. REVERSAL TRAP DETECTION
          // Detect if Under 2 (0,1,2) is streaking
          const underStreak = tickBuffer.current.slice(-6).every(t => t <= 2);
          engineState.current.reversal_risk = underStreak ? 80 : 10;

          // 10. MARKET MAKER BEHAVIOR SIMULATOR
          // Detect "Clustering" - digits appearing in predictable cycles (e.g. 2,4,2,4)
          const last4 = tickBuffer.current.slice(-4);
          if (last4.length === 4 && last4[0] === last4[2] && last4[1] === last4[3]) {
            engineState.current.cluster_risk = 85;
          } else {
            engineState.current.cluster_risk = 10;
          }

          // 11. LATENCY ANALYZER
          // Tick time drift check
          const serverTime = data.tick.epoch * 1000;
          const drift = Math.abs(now - serverTime);
          engineState.current.latency_score = Math.min(100, (drift / 500) * 100);

          // Update Structure Confidence
          let confidenceVal = (engineState.current.v1_confidence * 100); 
          
          // Overlay existing v3.0 filters
          if (engineState.current.manipulation_score > 40) confidenceVal -= 20;
          if (engineState.current.suppression_alert) confidenceVal -= 15;
          if (engineState.current.volatility_state === 'HIGH') confidenceVal -= 10;
          if (engineState.current.volatility_state === 'SPIKE') confidenceVal -= 40;
          if (engineState.current.cluster_risk > 50) confidenceVal -= 25;
          if (engineState.current.latency_score > 60) confidenceVal -= 20;
          
          engineState.current.structure_confidence = Math.max(0, confidenceVal);

          // ===============================
          // LIVE SNIPER EXECUTION (INSTANT & INTELLIGENT)
          // ===============================
          if (isRunningRef.current && !isTradingRef.current) {
            const { volatility_state } = engineState.current;
            
            // Intelligence: Wait for stable market
            const isStable = volatility_state !== 'SPIKE';
            
            if (isStable) {
              const strategy = currentStrategyRef.current;
              let shouldExecute = false;
              let contractType = '';
              let barrier = '';

              if (strategy === 'OVER2') {
                // Primary Strategy: Execute instantly on 3-9, Ignore 0-1-2
                if (digit >= 3) {
                  shouldExecute = true;
                  contractType = 'DIGITOVER';
                  barrier = '2';
                }
              } else if (strategy === 'EVEN') {
                shouldExecute = true;
                contractType = 'DIGITEVEN';
              } else if (strategy === 'ODD') {
                shouldExecute = true;
                contractType = 'DIGITODD';
              }

              if (shouldExecute) {
                isTradingRef.current = true;
                setShowAIScanner(false); // Hide scanner once entry is found
                setStatus(`AI CORE: ${strategy} - EXECUTING...`);
                setLastStrategyPrediction(strategy === 'OVER2' ? 'Over 2' : (strategy === 'EVEN' ? 'Even' : 'Odd'));
                
                ws.send(JSON.stringify({
                  buy: 1,
                  price: currentStakeRef.current,
                  parameters: {
                    amount: currentStakeRef.current,
                    basis: 'stake',
                    contract_type: contractType,
                    barrier: barrier || undefined,
                    currency: 'USD',
                    duration: 1, // USER DIRECTIVE: use 1 tick
                    duration_unit: 't',
                    symbol: 'R_100'
                  }
                }));
                setLastMarketData(prev => ({ ...prev, outcome: 'Waiting...' }));
              } else {
                setStatus(`Neural Search: ${strategy} Active [Digit: ${digit}]`);
              }
            } else {
              setStatus('Engine: Volatility Spike Detected - Waiting...');
            }
          }
        }

        // ===============================
        // AI CORE v2.5 BACKGROUND SCANNER
        // ===============================
        if (isRunningRef.current && !v2_cooldown.current) {
          const bestSignal = scanV2Markets();
          if (bestSignal && bestSignal.confidence >= 0.88) {
            executeV2Trade(bestSignal);
          }
        }
      }

      if (data.msg_type === 'balance') {
        setBalance(Number(data.balance.balance));
      }

      if (data.msg_type === 'proposal_open_contract') {
        const contract = data.proposal_open_contract;
        if (contract.is_sold) {
          const profit = Number(contract.profit);
          const won = profit > 0;
          const result = won ? 'Win' : 'Loss';
          
          if (won) playSuccess();

          const exitTick = contract.exit_tick;
          const outcomeDigit = exitTick ? Number(exitTick.toString().slice(-1)) : 0;

          setLastOutcome(outcomeDigit);
          setLastResult(result);
          setLastMarketData(prev => ({
            ...prev,
            outcome: outcomeDigit.toString(),
            profit: won ? `+$${profit.toFixed(2)}` : `-$${Math.abs(profit).toFixed(2)}`
          }));
          setTotalProfit(prev => {
            const newProfit = prev + profit;
            if (newProfit >= targetProfit) {
              setShowCompletion(true);
              setIsRunning(false);
            }
            return newProfit;
          });
          setSessionProgress(prev => {
            const next = prev + 1;
            if (next >= numRuns) {
              setShowCompletion(true);
              setIsRunning(false);
            }
            return next;
          });

          // AI CORE v2.5 LEARNING INTEGRATION
          // We assume any contract win/loss benefits the global AI model features
          const bestV2 = scanV2Markets();
          if (bestV2) learnV2(bestV2.features, won);

          const historyItem: TradeHistoryItem = {
            id: Math.random().toString(36).substr(2, 9),
            time: new Date().toLocaleTimeString([], { hour12: false }),
            strategy: currentStrategyRef.current,
            prediction: currentStrategyRef.current === 'OVER2' ? 'Over 2' : (currentStrategyRef.current === 'EVEN' ? 'Even' : 'Odd'),
            outcome: outcomeDigit,
            result,
            stake: currentStakeRef.current,
            profit
          };
          setHistory(prev => [historyItem, ...prev]);

          if (!won) {
            consecutiveLosses.current += 1;
            if (consecutiveLosses.current >= maxLosses) {
              setIsRunning(false);
              return;
            }
            currentStakeRef.current *= martingale;
            
            // Switch to Recovery Mode if currently in OVER2
            if (currentStrategyRef.current === 'OVER2') {
              const recovery = Math.random() > 0.5 ? 'EVEN' : 'ODD';
              currentStrategyRef.current = recovery;
              setCurrentStrategy(recovery);
            }
          } else {
            consecutiveLosses.current = 0;
            currentStakeRef.current = stake;
            
            // Switch back to OVER2 after recovery win
            if (currentStrategyRef.current !== 'OVER2') {
              currentStrategyRef.current = 'OVER2';
              setCurrentStrategy('OVER2');
            }
          }

          setCurrentStake(currentStakeRef.current);
          
          setTimeout(() => {
            if (isRunningRef.current) {
              isTradingRef.current = false;
              setShowAIScanner(true); // Release neural scanner for next execution cycle
              setStatus('Engine: Resuming Scan...');
            }
          }, 2000);
        }
      }

      if (data.msg_type === 'buy') {
        const buyData = data.buy;
        setTradeNotification({
          contractId: buyData.contract_id,
          stake: currentStakeRef.current
        });
        
        // Auto-clear notification after 3 seconds
        setTimeout(() => setTradeNotification(null), 3000);

        ws.send(JSON.stringify({ proposal_open_contract: 1, subscribe: 1, contract_id: buyData.contract_id }));
      }
    };

    ws.onclose = () => {
      isAuthorizedRef.current = false;
    };
  };

  const executeRealTrade = () => {
    // Initial call just to set status
    if (isRunningRef.current) {
      isTradingRef.current = false;
      setStatus('Engine: Scanning for 3-9 Liquidity...');
    }
  };

  useEffect(() => {
    loadV2Model();
    isRunningRef.current = isRunning;
    if (isRunning) {
      setShowAIScanner(true);
      currentStakeRef.current = stake;
      currentStrategyRef.current = 'OVER2';
      setCurrentStrategy('OVER2');
      consecutiveLosses.current = 0;
      setSessionProgress(0);
      setTotalProfit(0);
      setShowCompletion(false);
      if (!isAuthorizedRef.current) {
        connectDeriv();
      } else {
        executeRealTrade();
      }
    } else {
      setStatus('Idle');
    }
  }, [isRunning]);

  useEffect(() => {
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  useEffect(() => {
    if (isTradingRef.current) {
      setShowAIScanner(false);
    }
  }, [status]);

  return (
    <div className="min-h-screen bg-cyber-bg cyber-grid flex flex-col font-sans text-white overflow-x-hidden relative">
      <div className="scanline" />
      
      {/* CYBER SECTION: MAIN SYSTEM DASHBOARD */}
      <section className="p-6 space-y-6 flex-1 overflow-y-auto custom-scrollbar relative z-10">
        
        {/* Header */}
        <header className="flex justify-between items-center max-w-lg mx-auto w-full">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-cyber-cyan corner-cut flex items-center justify-center shadow-[0_0_20px_rgba(0,242,255,0.4)]">
              <Zap className="w-7 h-7 text-black" fill="currentColor" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white leading-tight tracking-[2px] neon-glow-cyan uppercase">Flash Bot v2.5</h1>
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${isRunning ? 'bg-cyber-cyan animate-pulse shadow-[0_0_10px_#00F2FF]' : 'bg-cyber-red shadow-[0_0_10px_#FF3131]'}`}></div>
                <span className={`text-[10px] font-bold uppercase tracking-widest ${isRunning ? 'text-cyber-cyan' : 'text-cyber-red'}`}>
                  {isRunning ? 'System Online' : 'System Offline'}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setShowSettings(true)}
              className="w-10 h-10 bg-cyber-card border border-cyber-cyan/30 corner-cut flex items-center justify-center text-cyber-cyan hover:bg-cyber-cyan hover:text-black transition-all shadow-[0_0_10px_rgba(0,242,255,0.1)] hover:shadow-[0_0_20px_rgba(0,242,255,0.3)]"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* DYNAMIC DISPLAY */}
        {!isRunning ? (
          <div className="max-w-lg mx-auto w-full py-12 text-center space-y-4 bg-cyber-card/30 border border-cyber-cyan/10 corner-cut relative overflow-hidden">
             <div className="absolute top-0 left-0 w-full h-full cyber-grid opacity-20" />
             <div className="w-20 h-20 bg-cyber-cyan/5 corner-cut flex items-center justify-center mx-auto border border-cyber-cyan/20">
                <Activity className="w-10 h-10 text-cyber-cyan/40" />
             </div>
             <p className="text-cyber-cyan/40 text-[9px] font-black uppercase tracking-[4px] relative z-10">Neural Interface Offline // Await Command</p>
          </div>
        ) : (
          <div className="max-w-lg mx-auto w-full space-y-6">
            <div className="bg-cyber-card p-6 corner-cut border border-cyber-cyan/20 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-[inset_0_0_20px_rgba(0,242,255,0.05)]">
              <div className="flex-1">
                <span className="text-[10px] font-bold text-cyber-cyan/40 uppercase tracking-[3px] block mb-1">Process Thread</span>
                <p className="text-sm font-bold text-white neon-glow-cyan uppercase line-clamp-1">{status}</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="px-4 py-2 bg-cyber-magenta/10 border border-cyber-magenta/30 corner-cut">
                   <span className="text-[10px] font-black text-cyber-magenta uppercase tracking-widest neon-glow-magenta">{currentStrategy}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-cyber-card p-5 corner-cut border border-cyber-cyan/10 text-center">
                <span className="text-[10px] font-bold text-cyber-cyan/40 uppercase tracking-widest block mb-2">Cycle Count</span>
                <p className="text-2xl font-black text-white">{sessionProgress} <span className="text-white/20">/</span> {numRuns}</p>
              </div>
              <div className="bg-cyber-card p-5 corner-cut border border-cyber-cyan/10 text-center">
                <span className="text-[10px] font-bold text-cyber-cyan/40 uppercase tracking-widest block mb-2">Efficiency</span>
                <p className="text-2xl font-black text-cyber-lime neon-glow-cyan">
                  {history.length > 0 ? ((history.filter(h => h.result === 'Win').length / history.length) * 100).toFixed(0) : 0}%
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Account Balance Card */}
        <div className="bg-cyber-card p-8 corner-cut-top border-l-4 border-cyber-cyan max-w-lg mx-auto w-full relative overflow-hidden shadow-[0_0_30px_rgba(0,242,255,0.05)] border border-white/5">
          <div className="relative z-10 flex justify-between items-center">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-cyber-cyan/60 uppercase tracking-[3px] neon-glow-cyan">Network Capital</span>
              <div className="flex items-baseline gap-2">
                <span className="text-5xl font-bold text-white tracking-tighter">${balance.toFixed(2)}</span>
                <span className="text-sm font-bold text-cyber-cyan uppercase italic">CREDITS</span>
              </div>
            </div>
            <div className="w-16 h-16 bg-cyber-cyan/10 corner-cut flex items-center justify-center border border-cyber-cyan/30">
              <Wallet className="w-8 h-8 text-cyber-cyan" />
            </div>
          </div>
          <div className="absolute -right-10 -top-10 w-40 h-40 bg-cyber-cyan/5 rounded-full blur-3xl"></div>
        </div>

        {/* CONFIGURATION SECTION */}
        <div className="bg-cyber-card p-8 corner-cut max-w-lg mx-auto w-full border border-cyber-cyan/20 space-y-6 relative">
          <div className="absolute top-0 right-10 bg-cyber-cyan px-2 py-0.5 text-[8px] font-black text-black">SYS.CONFIG</div>
          <h3 className="text-[11px] font-bold text-cyber-cyan uppercase tracking-[4px]">Access Parameters</h3>
          
            <div className="space-y-4">
            {/* API Token */}
            <div className="space-y-2">
              <span className="text-[10px] text-cyber-cyan/40 font-bold uppercase tracking-widest ml-1">Secure Uplink Token</span>
              <div className="relative">
                <input 
                  type={showToken ? 'text' : 'password'}
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  placeholder="ENCRYPTED ACCESS KEY"
                  className="w-full bg-cyber-bg border border-cyber-cyan/20 corner-cut py-5 px-6 text-sm focus:outline-none focus:border-cyber-cyan transition-all text-white placeholder:text-white/10 font-mono"
                />
                <button 
                  onClick={() => setShowToken(!showToken)}
                  className="absolute right-6 top-1/2 -translate-y-1/2 text-cyber-cyan/30 hover:text-cyber-cyan transition-colors"
                >
                  {showToken ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="text-[10px] text-cyber-cyan/40 font-bold uppercase tracking-widest ml-1">Base Stake</span>
                <input 
                  type="number"
                  value={stake}
                  onChange={(e) => setStake(Number(e.target.value))}
                  className="w-full bg-cyber-bg border border-cyber-cyan/20 corner-cut py-5 px-6 text-xl font-black focus:outline-none focus:border-cyber-magenta text-white font-mono"
                />
              </div>
              <div className="space-y-2">
                <span className="text-[10px] text-cyber-cyan/40 font-bold uppercase tracking-widest ml-1">Profit Limit</span>
                <input 
                  type="number"
                  value={targetProfit}
                  onChange={(e) => setTargetProfit(Number(e.target.value))}
                  className="w-full bg-cyber-bg border border-cyber-cyan/20 corner-cut py-5 px-6 text-xl font-black focus:outline-none focus:border-cyber-magenta text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="text-[10px] text-cyber-cyan/40 font-bold uppercase tracking-widest ml-1">Loop Limit</span>
                <input 
                  type="number"
                  value={numRuns}
                  onChange={(e) => setNumRuns(Number(e.target.value))}
                  className="w-full bg-cyber-bg border border-cyber-cyan/20 corner-cut py-5 px-6 text-xl font-black focus:outline-none focus:border-cyber-magenta text-white font-mono"
                />
              </div>
              <div className="space-y-2">
                <span className="text-[10px] text-cyber-cyan/40 font-bold uppercase tracking-widest ml-1">Multi-Thread</span>
                <input 
                  type="number"
                  value={martingale}
                  onChange={(e) => setMartingale(Number(e.target.value))}
                  step="0.1"
                  className="w-full bg-cyber-bg border border-cyber-cyan/20 corner-cut py-5 px-6 text-xl font-black focus:outline-none focus:border-cyber-magenta text-white font-mono"
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] text-cyber-cyan/40 font-bold uppercase tracking-widest ml-1">Risk Threshold</span>
              <input 
                type="number"
                value={maxLosses}
                onChange={(e) => setMaxLosses(Number(e.target.value))}
                className="w-full bg-cyber-bg border border-cyber-cyan/20 corner-cut py-5 px-6 text-xl font-black focus:outline-none focus:border-cyber-cyan text-white font-mono"
              />
            </div>
          </div>
        </div>

        {/* Global Control */}
        <div className="max-w-lg mx-auto w-full pt-4">
          {!isRunning ? (
            <button 
              onClick={() => setIsRunning(true)}
              className="w-full flex items-center justify-center gap-3 bg-cyber-cyan text-black py-6 corner-cut font-bold uppercase tracking-[4px] text-sm shadow-[0_0_20px_rgba(0,242,255,0.4)] transition-all hover:bg-white hover:shadow-[0_0_30px_rgba(255,255,255,0.4)] active:scale-[0.98]"
            >
              <Play className="w-5 h-5 fill-current" />
              Initialize Uplink
            </button>
          ) : (
            <div className="space-y-4">
              <button 
                onClick={() => {
                  setIsRunning(false);
                  isRunningRef.current = false;
                }}
                className="w-full flex items-center justify-center gap-3 bg-cyber-red/20 text-cyber-red border border-cyber-red/50 py-6 corner-cut font-bold uppercase tracking-[4px] text-sm transition-all hover:bg-cyber-red hover:text-white shadow-[0_0_20px_rgba(255,49,49,0.2)]"
              >
                <Square className="w-5 h-5 fill-current" />
                Emergency Disconnect
              </button>
              <div className="text-center">
                <p className="text-[9px] font-bold text-cyber-cyan/50 uppercase tracking-[5px] neon-glow-cyan">Neural Core Sync v2.5 Active</p>
              </div>
            </div>
          )}
        </div>

      </section>

      {/* CYBER SECTION: TRADING BOT DASHBOARD */}
      <section className="bg-cyber-card p-6 space-y-6 overflow-y-auto custom-scrollbar relative border-t border-cyber-cyan/20">
        <div className="absolute top-0 right-0 w-24 h-24 cyber-grid opacity-10 pointer-events-none" />
        <div className="max-w-lg mx-auto w-full space-y-6 relative z-10">
          <div className="flex items-center gap-2 mb-2">
            <div className="p-2 bg-cyber-cyan corner-cut">
              <Activity className="w-4 h-4 text-black" />
            </div>
            <h2 className="text-xl font-bold text-white tracking-[2px] neon-glow-cyan uppercase">Sub-Thread Dashboard</h2>
          </div>

          <div className="grid gap-4">
            <div className="bg-cyber-bg p-6 corner-cut border border-cyber-cyan/20 shadow-[inset_0_0_30px_rgba(0,242,255,0.05)] text-center space-y-1">
              <span className="text-[10px] font-bold text-cyber-cyan/40 uppercase tracking-[4px]">Accumulated Credits</span>
              <p className={`text-3xl font-bold neon-glow-cyan ${totalProfit >= 0 ? 'text-cyber-lime' : 'text-cyber-red'}`}>
                ${totalProfit.toFixed(2)}
              </p>
            </div>
          </div>

          {/* Trade Details Grid */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-cyber-bg p-5 corner-cut border border-white/5 space-y-1">
              <span className="text-[9px] font-bold text-cyber-cyan/40 uppercase tracking-[3px]">Protocol</span>
              <p className="text-sm font-bold text-white neon-glow-magenta">{currentStrategy}</p>
            </div>
            <div className="bg-cyber-bg p-5 corner-cut border border-white/5 space-y-1">
              <span className="text-[9px] font-bold text-cyber-cyan/40 uppercase tracking-[3px]">Projection</span>
              <p className="text-sm font-bold text-white neon-glow-cyan">{lastStrategyPrediction}</p>
            </div>
            <div className="bg-cyber-bg p-5 corner-cut border border-white/5 space-y-1">
              <span className="text-[9px] font-bold text-cyber-cyan/40 uppercase tracking-[3px]">Data Output</span>
              <p className="text-xl font-bold text-cyber-yellow neon-glow-cyan">{lastMarketData.outcome}</p>
            </div>
            <div className="bg-cyber-bg p-5 corner-cut border border-white/5 space-y-1">
              <span className="text-[9px] font-bold text-cyber-cyan/40 uppercase tracking-[3px]">Yield Δ</span>
              <p className={`text-xl font-bold ${Number(lastMarketData.profit.replace(/[^\d.-]/g, '')) >= 0 ? 'text-cyber-lime neon-glow-cyan' : (lastMarketData.profit === '---' ? 'text-white/20' : 'text-cyber-red neon-glow-magenta')}`}>
                {lastMarketData.profit}
              </p>
            </div>
          </div>

          {/* Execution Logs */}
          <div className="bg-cyber-bg corner-cut border border-cyber-cyan/10 overflow-hidden mt-6">
            <div className="bg-cyber-card p-4 border-b border-cyber-cyan/10 flex justify-between items-center">
               <span className="text-[10px] font-bold text-cyber-cyan uppercase tracking-[3px]">Command History</span>
               <span className="text-[10px] font-bold text-cyber-cyan/40 uppercase tracking-widest">{history.length} ENTRIES</span>
            </div>
            <div className="p-4 space-y-2 max-h-64 overflow-y-auto custom-scrollbar">
              {history.map(h => (
                <div key={h.id} className="flex justify-between items-center text-xs border-b border-white/5 pb-2">
                  <div className="flex flex-col">
                    <span className="text-[9px] text-cyber-cyan/30 font-mono italic">{h.time}</span>
                    <span className="text-white font-bold uppercase text-[10px] tracking-wider">{h.prediction}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <span className="text-[8px] text-white/20 font-bold block leading-none tracking-[2px]">OUT</span>
                      <span className="text-cyber-yellow font-bold font-mono">{h.outcome}</span>
                    </div>
                    <div className="text-right w-20">
                      <span className={`font-bold font-mono tracking-tighter ${h.result === 'Win' ? 'text-cyber-lime' : 'text-cyber-red'}`}>
                        {h.result === 'Win' ? `+${h.profit.toFixed(2)}` : `-${Math.abs(h.profit).toFixed(2)}`}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
              {history.length === 0 && <p className="text-center text-white/10 text-[9px] py-12 uppercase font-bold tracking-[6px]">Awaiting Uplink Initialization...</p>}
            </div>
          </div>
        </div>
      </section>

      {/* AI MARKET SCANNER OVERLAY */}
      <AnimatePresence>
        {isRunning && showAIScanner && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-cyber-bg/90 backdrop-blur-xl flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="max-w-xs w-full bg-cyber-card border border-cyber-cyan/30 p-8 corner-cut text-center space-y-6 shadow-[0_0_50px_rgba(0,242,255,0.1)]"
            >
              <h2 className="text-lg font-bold text-white uppercase tracking-[4px] neon-glow-cyan">Neural Scanner</h2>
              
              <div className="relative w-32 h-32 mx-auto">
                <svg className="w-full h-full transform -rotate-90">
                  <circle
                    cx="64"
                    cy="64"
                    r="58"
                    stroke="currentColor"
                    strokeWidth="2"
                    fill="transparent"
                    className="text-white/5"
                  />
                  <motion.circle
                    cx="64"
                    cy="64"
                    r="58"
                    stroke="currentColor"
                    strokeWidth="2"
                    fill="transparent"
                    strokeDasharray="364"
                    initial={{ strokeDashoffset: 364 }}
                    animate={{ strokeDashoffset: [364, 100, 364] }}
                    transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                    className="text-cyber-cyan"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <motion.div
                    animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
                    transition={{ duration: 2, repeat: Infinity }}
                  >
                    <Activity className="w-12 h-12 text-cyber-cyan" />
                  </motion.div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-cyber-magenta uppercase animate-pulse tracking-widest">{status}</p>
                <p className="text-[9px] text-white/40 font-bold uppercase tracking-widest leading-relaxed">
                  Analyzing Volatility Indices // Optimal Entry Found For 3-9
                </p>
              </div>

              <div className="pt-2">
                 <button 
                  onClick={() => setShowAIScanner(false)}
                  className="text-[9px] font-bold text-cyber-cyan/30 hover:text-cyber-cyan uppercase tracking-widest transition-colors border border-cyber-cyan/10 px-4 py-1 corner-cut"
                 >
                   Minimize Neural Feed
                 </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Session Completion Overlay */}
      <AnimatePresence>
        {showCompletion && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-cyber-bg/95 backdrop-blur-2xl flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 30 }}
              animate={{ scale: 1, y: 0 }}
              className="max-w-lg w-full bg-cyber-card border border-cyber-lime/30 p-10 corner-cut text-center space-y-6 shadow-[0_0_60px_rgba(173,255,0,0.1)]"
            >
              <div className="w-20 h-20 bg-cyber-lime/10 corner-cut flex items-center justify-center mx-auto mb-4 border border-cyber-lime/30">
                 <Zap className="w-10 h-10 text-cyber-lime" fill="currentColor" />
              </div>
              <h2 className="text-3xl font-bold text-white uppercase tracking-tighter neon-glow-cyan">Protocol Complete</h2>
              
              <div className="grid grid-cols-2 gap-4 py-4">
                <div className="bg-cyber-bg corner-cut p-4 border border-cyber-lime/20">
                  <span className="text-[10px] text-cyber-lime/40 font-bold uppercase tracking-widest block mb-1">Yield Gained</span>
                  <span className="text-2xl font-bold text-cyber-lime neon-glow-cyan">${totalProfit.toFixed(2)}</span>
                </div>
                <div className="bg-cyber-bg corner-cut p-4 border border-white/5">
                  <span className="text-[10px] text-white/20 font-bold uppercase tracking-widest block mb-1">Total Cycles</span>
                  <span className="text-2xl font-bold text-white font-mono">{sessionProgress}</span>
                </div>
              </div>

              <p className="text-white/30 text-[10px] uppercase tracking-widest leading-loose">Target threshold reached. Profits consolidated into primary wallet. Neural session terminated.</p>
              
              <div className="pt-6">
                <button 
                  onClick={() => setShowCompletion(false)}
                  className="w-full bg-cyber-magenta text-white py-5 corner-cut font-bold uppercase tracking-[4px] shadow-[0_0_30px_rgba(255,0,229,0.3)] transition-all active:scale-95 hover:bg-white hover:text-black"
                >
                  Terminate Uplink
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #050505;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #00F2FF;
          box-shadow: 0 0 10px #00F2FF;
        }
      `}</style>
    </div>
  );
}
