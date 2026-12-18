import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LEADERBOARD_STANDBY_MIN_VALIDITY_MS,
  useGameStore,
} from '../../store/gameStore';
import { useUserStore } from '../../store/userStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useVersusStore } from '../../store/versusStore';
import { usePartyStore } from '../../store/partyStore';
import { isDefaultSettings, type Operation } from '../../lib/mathEngine';
import { type FruitId } from '../../lib/versus';
import {
  Apple,
  Banana,
  Bean,
  Cherry,
  Citrus,
  DoorOpen,
  Grape,
  Play,
  Plus,
  RotateCcw,
  LogIn,
  LogOut,
  User as UserIcon,
  Trophy,
  Sliders,
  Beaker,
   Swords,
  Users,
  MessageSquare,
  X,
  type LucideIcon
} from 'lucide-react';
import MobileKeypad from './MobileKeypad';
import styles from './Game.module.css';
import PerformanceGraph from '../Charts/PerformanceGraph'; 
import AuthModal from '../Auth/AuthModal';
import SettingsModal from '../Settings/SettingsModal';
import FeedbackModal from '../Feedback/FeedbackModal';
import PartyRoom, { PartyRound } from '../Party/PartyRoom';
import { WeaknessAnalysis } from '../Analytics/WeaknessAnalysis';

type VersusView = 'closed' | 'menu' | 'createLobby' | 'join' | 'joinLobby' | 'party';
type FruitCodeOption = {
  id: FruitId;
  label: string;
  Icon: LucideIcon;
};

const FRUIT_CODE_OPTIONS: FruitCodeOption[] = [
  { id: 'banana', label: 'Banana', Icon: Banana },
  { id: 'apple', label: 'Apple', Icon: Apple },
  { id: 'grape', label: 'Grape', Icon: Grape },
  { id: 'orange', label: 'Orange', Icon: Citrus },
  { id: 'cherry', label: 'Cherry', Icon: Cherry },
  { id: 'melon', label: 'Melon', Icon: Bean }
];

export default function Game() {
  const { 
    status, 
    score, 
    timeLeft, 
    duration,
    gameHistory,
    currentQuestion, 
    startGame, 
    submitAnswer, 
    resetGame, 
    tick,
    skipQuestion,
    endGame,
    skipsCount,
    finishReason,
    targetCategory,
    incrementMistakes,
    mode,
    leaderboardRun,
    leaderboardVerification,
    leaderboardResult,
    startError,
    startUnrankedGame,
    verifyLeaderboardRun,
    standbyLeaderboardRun,
    warmLeaderboardRun,
    invalidateLeaderboardStandby,
  } = useGameStore();

  const { 
    highScore, 
    totalGames,
    updateHighScore, 
    incrementGamesTerm, 
    theme, 
    user, 
    signOut, 
    recordGame, 
  } = useUserStore();
  const { settings: currentSettings, updateSettings } = useSettingsStore();
  const {
    phase: versusPhase,
    connectionState: versusConnection,
    roomCode,
    opponentName,
    opponentConnected,
    opponentScore,
    countdown,
    disconnectRemaining,
    result: versusResult,
    resultReason: versusResultReason,
    rematchReady,
    opponentRematchReady,
    error: versusError,
    createRoom,
    joinRoom,
    publishScore,
    finishLocal,
    requestRematch,
    leaveRoom,
  } = useVersusStore();
  const navigate = useNavigate();

  const [input, setInput] = useState('');
  const [showAuth, setShowAuth] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [versusView, setVersusView] = useState<VersusView>('closed');
  const [joinCode, setJoinCode] = useState<FruitId[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const questionCanvasRef = useRef<HTMLCanvasElement>(null);

  const isVersusOpen = versusView !== 'closed';
  const rankedSettingsEligible = isDefaultSettings(currentSettings);
  const partyMatch = usePartyStore(state => state.match && (
    state.players.some(player => player.id === state.playerId)
    || state.match.players.some(player => player.id === state.playerId)
  ) ? state.match : null);

  useEffect(() => {
    if (versusView === 'party') return () => { void usePartyStore.getState().leaveRoom(); };
  }, [versusView]);

  useEffect(() => {
    if (!rankedSettingsEligible) {
      invalidateLeaderboardStandby();
      return;
    }

    void warmLeaderboardRun().catch(() => undefined);
    if (!standbyLeaderboardRun) return;

    const refreshIn = Date.parse(standbyLeaderboardRun.preparedExpiresAt)
      - Date.now()
      - LEADERBOARD_STANDBY_MIN_VALIDITY_MS;
    if (refreshIn <= 0) {
      void warmLeaderboardRun().catch(() => undefined);
      return;
    }
    const timeout = window.setTimeout(() => {
      void warmLeaderboardRun().catch(() => undefined);
    }, refreshIn);
    return () => window.clearTimeout(timeout);
  }, [
    rankedSettingsEligible,
    user?.id,
    standbyLeaderboardRun,
    warmLeaderboardRun,
    invalidateLeaderboardStandby,
  ]);

  const openVersusMenu = () => {
    setJoinCode([]);
    setVersusView('menu');
  };

  const playerDisplayName = user?.user_metadata?.username || 'Guest';

  const createVersusGame = async () => {
    setVersusView('createLobby');
    await createRoom(playerDisplayName);
  };

  const joinVersusGame = () => {
    setJoinCode([]);
    setVersusView('join');
  };

  const closeVersus = async () => {
    await leaveRoom();
    if (useGameStore.getState().mode === 'versus') resetGame();
    setJoinCode([]);
    setVersusView('closed');
  };

  const backToVersusMenu = async () => {
    await leaveRoom();
    resetGame();
    setJoinCode([]);
    setVersusView('menu');
  };

  const submitJoinCode = async () => {
    if (joinCode.length !== 3) return;
    const code = joinCode as [FruitId, FruitId, FruitId];
    const joined = await joinRoom(code, playerDisplayName);
    if (joined) setVersusView('joinLobby');
  };

  const lobbyCode = roomCode;



  // Update stats on finish
  useEffect(() => {
    if (status === 'finished' && mode === 'solo') {
      const isTimeUp = finishReason === 'time_up';
      
      // Only update official lifetime stats if the game was completed fully
      if (isTimeUp) {
        updateHighScore(score);
        incrementGamesTerm(score);
      }
      
      const totalQuestions = gameHistory.length;
      if (totalQuestions === 0) return; // Nothing to record

      const correctCount = gameHistory.filter(h => h.isCorrect).length;
      const totalMistakes = gameHistory.reduce((acc, h) => acc + (h.mistakes || 0), 0);
      const accuracy = Math.round((correctCount / (correctCount + totalMistakes)) * 100) || 0;
      const qpm = Math.round(correctCount / (duration / 60));

      if (user) {
        // ALWAYS record the session data if logged in, so Lab metrics reflect the work done
        recordGame(score, qpm, accuracy, gameHistory, targetCategory);

      }
    }
  }, [status, mode, score, updateHighScore, incrementGamesTerm, user, gameHistory, duration, recordGame, finishReason, targetCategory]);

  useEffect(() => {
    if (status === 'finished' && mode === 'solo' && leaderboardRun && finishReason === 'time_up') {
      void verifyLeaderboardRun();
    }
  }, [status, mode, leaderboardRun, finishReason, verifyLeaderboardRun]);

  useEffect(() => {
    if (status === 'playing' && mode === 'versus') {
      void publishScore(score);
    }
  }, [status, mode, score, publishScore]);

  useEffect(() => {
    if (status === 'finished' && mode === 'versus') {
      void finishLocal(score);
    }
  }, [status, mode, score, finishLocal]);

  // Timer effect
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (status === 'playing') {
      interval = setInterval(tick, 1000);
    }
    return () => clearInterval(interval);
  }, [status, tick]);

  // Focus input and clear state on game start
  useEffect(() => {
    if (status !== 'playing') return;
    const frame = window.requestAnimationFrame(() => {
      setInput('');
      if (inputRef.current) {
        inputRef.current.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [status]);

  useEffect(() => {
    const canvas = questionCanvasRef.current;
    if (!canvas || !currentQuestion || !leaderboardRun || status !== 'playing') return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(320, rect.width || 520);
      const height = Math.max(90, rect.height || 120);
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      const color = getComputedStyle(canvas).color || '#fff';
      context.fillStyle = color;
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      const canvasStyle = getComputedStyle(canvas);
      const fontSize = Number.parseFloat(canvasStyle.fontSize) || 80;
      context.font = `${canvasStyle.fontWeight} ${fontSize}px ${canvasStyle.fontFamily}`;
      const operator = currentQuestion.operation === '*' ? '×'
        : currentQuestion.operation === '/' ? '÷'
          : currentQuestion.operation;
      const parts = [String(currentQuestion.num1), operator, String(currentQuestion.num2)];
      const gap = theme === 'classic' ? 12 : 24;
      const partWidths = parts.map((part) => context.measureText(part).width);
      const totalWidth = partWidths.reduce((total, partWidth) => total + partWidth, gap * 2);
      let x = (width - totalWidth) / 2;
      parts.forEach((part, index) => {
        context.fillText(part, x, height / 2);
        x += partWidths[index] + gap;
      });
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [currentQuestion, leaderboardRun, status, theme]);

  // Handle Input Changes
  const applyAnswerInput = (val: string) => {
    // Allow only numbers
    if (!/^-?\d*$/.test(val)) return;
    
    setInput(val);
    
    // Auto-submit if correct (ZetaMac style)
    if (currentQuestion) {
      const numVal = parseInt(val, 10);
      if (!isNaN(numVal) && numVal === currentQuestion.answer) {
        submitAnswer(val);
        setInput('');
      }
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    applyAnswerInput(e.target.value);
  };

  const pressNumpadKey = (key: string) => {
    if (key === 'backspace') {
      if (input.length > 0) {
        incrementMistakes();
        setInput(current => current.slice(0, -1));
      }
      return;
    }

    if (key === '-') {
      applyAnswerInput(input.startsWith('-') ? input.slice(1) : `-${input}`);
      return;
    }

    applyAnswerInput(`${input}${key}`);
  };

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Global game shortcuts must never consume keystrokes while a modal or
      // other interactive control owns keyboard focus.
      const target = e.target as HTMLElement | null;
      const isInteractiveTarget = target !== inputRef.current
        && Boolean(target?.closest('input, textarea, select, button, [contenteditable="true"]'));
      if (showAuth || showSettings || showFeedback || isInteractiveTarget) return;

      // Allow Space to restart game ANYTIME
      if (e.code === 'Space') {
         if (isVersusOpen || mode === 'versus') return;
         // Prevent default scrolling
         e.preventDefault();

         setInput('');
         void startGame(120, currentSettings);
         return;
      }

      if (document.activeElement?.tagName === 'INPUT' && document.activeElement !== inputRef.current) {
         return;
      }
      
      if (e.key === 'Backspace' && status === 'playing') {
        // Check actual input value from ref to avoid stale closure issues
        if (inputRef.current && inputRef.current.value.length > 0) {
           incrementMistakes();
        }
      }

      if (e.key === 'Escape') {
         if (mode === 'versus') {
           void leaveRoom();
           resetGame();
           setVersusView('closed');
         } else if (e.shiftKey && status === 'playing') {
           endGame();
         } else {
           resetGame();
         }
      } else if (e.key === 'Enter') {
         if (status === 'playing') {
             skipQuestion();
             setInput('');
         }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [status, mode, startGame, resetGame, skipQuestion, endGame, currentSettings, showAuth, showSettings, showFeedback, isVersusOpen, incrementMistakes, leaveRoom]);

  if (status === 'finished') {
    if (mode === 'versus') {
      if (versusPhase === 'countdown' || versusPhase === 'error') {
        return (
          <div className={styles.container}>
            <div className={styles.summary}>
              <h1 className={styles.scoreLabel} role="status">
                {versusError ?? `Rematch starts in ${Math.max(1, countdown)}…`}
              </h1>
              <button className={styles.btnSecondary} onClick={() => void closeVersus()}>
                Back to Menu
              </button>
            </div>
          </div>
        );
      }
      const result = versusResult ?? (score === opponentScore ? 'tie' : score > opponentScore ? 'win' : 'loss');
      const resultTitle = result === 'win' ? 'Victory' : result === 'loss' ? 'Defeat' : 'Tie Game';
      const resultDetail = versusResultReason === 'forfeit'
        ? result === 'win' ? 'Your opponent did not reconnect in time.' : 'You did not reconnect in time.'
        : 'The shared two-minute timer has ended.';
      const canRematch = versusResultReason === 'score' && opponentConnected && versusConnection === 'connected';
      const rematchStatus = !opponentConnected && versusResultReason === 'score'
        ? 'Your opponent is disconnected.'
        : rematchReady ? 'Waiting for your opponent to play again…'
          : opponentRematchReady ? 'Your opponent wants to play again.' : null;

      return (
        <div className={styles.container}>
          <div className={styles.summary}>
            <div className={`${styles.versusResultBadge} ${styles[`versusResult${result}`]}`}>
              <Swords size={18} /> {resultTitle}
            </div>
            <h1 className={styles.scoreDisplay}>{score}</h1>
            <p className={styles.scoreLabel}>Your Score</p>

            <div className={styles.versusFinalScores}>
              <div className={styles.statBox}>
                <span className={styles.label}>You</span>
                <span className={styles.value}>{score}</span>
              </div>
              <div className={styles.statBox}>
                <span className={styles.label}>{opponentName}</span>
                <span className={styles.value}>{opponentScore}</span>
              </div>
            </div>
            <p className={styles.versusResultDetail}>{resultDetail}</p>
            {rematchStatus && <p className={styles.versusResultDetail} role="status">{rematchStatus}</p>}

            <div className={styles.actions}>
              <button className={styles.btnPrimary} disabled={!canRematch || rematchReady} onClick={requestRematch}>
                <RotateCcw size={20} /> Play Again
              </button>
              <button className={styles.btnSecondary} onClick={() => void closeVersus()}>
                Back to Menu
              </button>
            </div>
          </div>
        </div>
      );
    }

    // const totalQuestions = gameHistory.length; (unused now)
    const correctCount = gameHistory.filter(h => h.isCorrect).length;
    // Calculate accuracy based on mistakes: (Questions / (Questions + Mistakes)) * 100
    // Or (Keystrokes Correct / Total Keystrokes)?
    // User wants "backspaces" to lower accuracy.
    const totalMistakes = gameHistory.reduce((acc, h) => acc + (h.mistakes || 0), 0);
    const accuracy = correctCount > 0 
      ? Math.round((correctCount / (correctCount + totalMistakes)) * 100) 
      : 0;
    const qpm = Math.round(correctCount / (duration / 60));
    const isProtectedResult = Boolean(leaderboardRun);
    const verifiedScore = leaderboardResult?.score ?? score;
    const verifiedAccuracy = leaderboardResult?.accuracy ?? accuracy;
    const verifiedQpm = leaderboardResult?.qpm ?? qpm;

    return (
      <div className={styles.container}>
        <div className={styles.summary}>
          <div className={styles.gameOverBadge}>Run Complete</div>
          <h1 className={styles.scoreDisplay}>{verifiedScore}</h1>
          <p className={styles.scoreLabel}>Final Score</p>
          
          <div className={styles.finalStats}>
             <div className={styles.statBox}>
               <span className={styles.label}>Accuracy</span>
               <span className={styles.value}>{verifiedAccuracy}%</span>
             </div>
             <div className={styles.statBox}>
               <span className={styles.label}>Speed</span>
               <span className={styles.value}>{verifiedQpm} <span style={{fontSize: '1rem'}}>QPM</span></span>
             </div>
             <div className={styles.statBox}>
               <span className={styles.label}>Skips</span>
               <span className={styles.value}>{skipsCount}</span>
             </div>
          </div>

          {isProtectedResult && leaderboardVerification === 'submitting' && (
            <div className={styles.qualifyingBadge}>Verifying score...</div>
          )}
          {isProtectedResult && leaderboardVerification === 'error' && (
            <div className={styles.verificationError}>
              <p>{startError || 'This run could not be verified.'}</p>
              <button className={styles.btnSecondary} onClick={() => void verifyLeaderboardRun()}>Retry Verification</button>
            </div>
          )}
          {leaderboardResult?.eligible && verifiedScore > 0 && (
            <div className={styles.qualifyingBadge}>
              <Trophy size={16} /> {leaderboardResult.claimed
                ? 'Added to Global Leaderboard'
                : user ? 'Verified · leaderboard claim pending' : 'Verified · Sign in to claim'}
            </div>
          )}
          {leaderboardResult && !leaderboardResult.eligible && (
            <div className={styles.verificationError}>
              Verified, but not eligible{leaderboardResult.eligibilityReason === 'skipped_question' ? ': a question was skipped.' : '.'}
            </div>
          )}

          <PerformanceGraph history={gameHistory} />

          <div className={styles.actions}>
            <button className={styles.btnPrimary} onClick={() => void startGame(120, currentSettings)}>
              <RotateCcw size={20} /> Play Again
            </button>
            <button className={styles.btnSecondary} onClick={resetGame}>
               Back to Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'idle') {
    if (versusView === 'party' && partyMatch) {
      return <PartyRound key={partyMatch.id} match={partyMatch} onLeave={() => void usePartyStore.getState().leaveRoom()} />;
    }
    const partyOverlay = versusView === 'party' && (
      <div className={styles.versusOverlay} role="dialog" aria-modal="true" aria-labelledby="versus-title">
        <div className={`${styles.versusPanel} ${styles.partyPanel}`}>
          <button className={styles.versusClose} onClick={closeVersus} aria-label="Close Party Games">
            <X size={18} />
          </button>
          <PartyRoom name={playerDisplayName} fruits={FRUIT_CODE_OPTIONS} />
        </div>
      </div>
    );
    const isClassic = theme === 'classic';

    if (isClassic) {
      const handleClassicToggle = (op: Operation) => {
        const newOps = currentSettings.operations.includes(op)
          ? currentSettings.operations.filter(o => o !== op)
          : [...currentSettings.operations, op];
        if (newOps.length > 0) updateSettings({ operations: newOps });
      };

      const handleClassicRange = (opKey: keyof typeof currentSettings.ranges, field: 'min' | 'max', value: string) => {
        const num = parseInt(value, 10);
        if (isNaN(num)) return;
        updateSettings({
          ranges: {
            ...currentSettings.ranges,
            [opKey]: { ...currentSettings.ranges[opKey], [field]: num }
          }
        });
      };

      return (
        <div className={`${styles.container} ${styles.classicHome}`}>
           <header className={styles.topNav}>
              <div className={styles.navLeft}>
                <button className={styles.navLink} onClick={() => navigate('/leaderboard')}>Leaderboard</button>
                <button className={styles.navLink} onClick={() => navigate('/lab')}>Lab</button>
              </div>
              <div className={styles.navRight}>
                <button className={`${styles.navLink} ${styles.feedbackNavButton}`} onClick={() => setShowFeedback(true)}>Feedback</button>
                <button className={styles.navLink} onClick={() => setShowSettings(true)}>Options</button>
                {user ? (
                   <div className={styles.userMenu}>
                     <button className={styles.navLink} onClick={() => navigate('/profile')}>{user.user_metadata?.username || 'Profile'}</button>
                     <button className={styles.navLink} onClick={signOut}>Logout</button>
                   </div>
                ) : (
                   <button className={styles.navLink} onClick={() => setShowAuth(true)}>Login</button>
                )}
              </div>
           </header>

           <div className={styles.classicContainer}>
              <h1 className={styles.classicTitle}>Arithmetic Game</h1>
              <p className={styles.classicIntro}>
                The Arithmetic Game is a fast-paced speed drill where you are given two minutes to solve as many arithmetic problems as you can.
              </p>

              <div className={styles.classicSettings}>
                 <div className={styles.classicCheckGroup}>
                    <div className={styles.classicRow}>
                      <input 
                        type="checkbox" 
                        id="add" 
                        checked={currentSettings.operations.includes('+')} 
                        onChange={() => handleClassicToggle('+')} 
                      />
                      <label htmlFor="add">Addition</label>
                    </div>
                    <div className={styles.classicRangeRow}>
                       Range: ( <input type="number" value={currentSettings.ranges.add.min} onChange={e => handleClassicRange('add', 'min', e.target.value)} /> to <input type="number" value={currentSettings.ranges.add.max} onChange={e => handleClassicRange('add', 'max', e.target.value)} /> ) + ( <input type="number" value={currentSettings.ranges.add.min} readOnly /> to <input type="number" value={currentSettings.ranges.add.max} readOnly /> )
                    </div>
                 </div>

                 <div className={styles.classicCheckGroup}>
                    <div className={styles.classicRow}>
                      <input 
                        type="checkbox" 
                        id="sub" 
                        checked={currentSettings.operations.includes('-')} 
                        onChange={() => handleClassicToggle('-')} 
                      />
                      <label htmlFor="sub">Subtraction</label>
                    </div>
                    <div className={styles.classicHint}>Addition problems in reverse.</div>
                 </div>

                 <div className={styles.classicCheckGroup}>
                    <div className={styles.classicRow}>
                      <input 
                        type="checkbox" 
                        id="mult" 
                        checked={currentSettings.operations.includes('*')} 
                        onChange={() => handleClassicToggle('*')} 
                      />
                      <label htmlFor="mult">Multiplication</label>
                    </div>
                    <div className={styles.classicRangeRow}>
                       Range: ( <input type="number" value={currentSettings.ranges.mult.min} onChange={e => handleClassicRange('mult', 'min', e.target.value)} /> to <input type="number" value={currentSettings.ranges.mult.max} onChange={e => handleClassicRange('mult', 'max', e.target.value)} /> ) × ( <input type="number" value={currentSettings.ranges.mult.min} readOnly /> to <input type="number" value={currentSettings.ranges.mult.max} readOnly /> )
                    </div>
                 </div>

                 <div className={styles.classicCheckGroup}>
                    <div className={styles.classicRow}>
                      <input 
                        type="checkbox" 
                        id="div" 
                        checked={currentSettings.operations.includes('/')} 
                        onChange={() => handleClassicToggle('/')} 
                      />
                      <label htmlFor="div">Division</label>
                    </div>
                    <div className={styles.classicHint}>Multiplication problems in reverse.</div>
                 </div>

                 <div className={styles.classicDuration}>
                    Duration: 
                    <select value={currentSettings.duration} onChange={e => updateSettings({ duration: parseInt(e.target.value, 10) })}>
                       <option value={60}>60 seconds</option>
                       <option value={120}>120 seconds</option>
                       <option value={300}>300 seconds</option>
                    </select>
                 </div>

                 <div className={styles.classicStartWrapper}>
                    <button className={styles.classicStartBtn} onClick={() => void startGame(currentSettings.duration, currentSettings)}>Start</button>
                    <button className={styles.classicStartBtn} onClick={() => setVersusView('party')}>Party Games</button>
                 </div>
                 {startError && (
                   <div className={styles.rankedStartError}>
                     <p role="status">{startError}</p>
                     <div className={styles.actions}>
                       <button className={styles.btnPrimary} onClick={() => void startGame(currentSettings.duration, currentSettings)}>Retry Ranked</button>
                       <button className={styles.btnSecondary} onClick={() => startUnrankedGame(currentSettings.duration, currentSettings)}>Play Unranked</button>
                     </div>
                   </div>
                 )}
              </div>
           </div>

           {partyOverlay}
           {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
           {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
           {showFeedback && <FeedbackModal onClose={() => setShowFeedback(false)} />}
           <button
             className={styles.mobileFeedback}
             onClick={() => setShowFeedback(true)}
             aria-label="Send feedback"
           >
             <MessageSquare size={17} /> Feedback
           </button>
        </div>
      );
    }

    return (
      <div className={styles.container}>
         <header className={styles.topNav}>
            <div className={styles.navLeft}>
              <button className={styles.navLink} onClick={() => navigate('/leaderboard')}>
                <Trophy size={18} /> Leaderboard
              </button>
              <button className={styles.navLink} onClick={() => navigate('/lab')}>
                <Beaker size={18} /> Lab
              </button>
            </div>
            <div className={styles.navRight}>
              <button className={`${styles.navLink} ${styles.feedbackNavButton}`} onClick={() => setShowFeedback(true)}>
                <MessageSquare size={18} /> Feedback
              </button>
              <button className={styles.navLink} onClick={() => setShowSettings(true)}>
                <Sliders size={18} /> Options
              </button>
              {user ? (
                 <div className={styles.userMenu}>
                   <button className={styles.iconBtn} onClick={() => navigate('/profile')} title="View Profile">
                     <UserIcon size={18} />
                   </button>
                   <button className={styles.iconBtn} onClick={signOut} title="Sign Out">
                     <LogOut size={18} />
                   </button>
                 </div>
              ) : (
                 <button className={styles.navLink} onClick={() => setShowAuth(true)}>
                   <LogIn size={18} /> Login
                 </button>
              )}
            </div>
         </header>

         <div className={styles.hero}>
            <div className={styles.logo}>ζ</div>
            <h1 className={styles.title}>ZetaMonkey</h1>
            
            <div className={styles.statsRow}>
               <div className={styles.mainStat}>
                  <span className={styles.statLabel}>Personal Best</span>
                  <span className={styles.statNum}>{highScore}</span>
               </div>
               <div className={styles.mainStat}>
                  <span className={styles.statLabel}>Total Games</span>
                  <span className={styles.statNum}>{totalGames}</span>
               </div>
            </div>
            <WeaknessAnalysis />

            <div className={styles.homeActions}>
               <button className={styles.btnPrimary} onClick={() => void startGame(120, currentSettings)}>
                 <Play size={24} /> Press Space
               </button>
               <button className={styles.versusButton} onClick={openVersusMenu}>
                 <Swords size={18} /> Versus
               </button>
            </div>
            <button className={`${styles.versusButton} ${styles.partyEntry}`} onClick={() => setVersusView('party')}>
              <span className={styles.newRibbon} aria-hidden="true">NEW!</span>
              <Users size={18} /> Party Games
            </button>
            {startError && (
              <div className={styles.rankedStartError}>
                <p role="status">{startError}</p>
                <div className={styles.actions}>
                  <button className={styles.btnPrimary} onClick={() => void startGame(120, currentSettings)}>Retry Ranked</button>
                  <button className={styles.btnSecondary} onClick={() => startUnrankedGame(120, currentSettings)}>Play Unranked</button>
                </div>
              </div>
            )}
         </div>

         {partyOverlay}
         {isVersusOpen && versusView !== 'party' && (
           <div className={styles.versusOverlay} role="dialog" aria-modal="true" aria-labelledby="versus-title">
             <div className={styles.versusPanel}>
               <button className={styles.versusClose} onClick={closeVersus} title="Close Versus">
                 <X size={18} />
               </button>

               {versusView === 'menu' && (
                 <>
                   <div className={styles.versusHeader}>
                     <div className={styles.versusMark}><Swords size={24} /></div>
                     <h2 id="versus-title">Versus</h2>
                     <p>Play a friend through the same two-minute question set.</p>
                   </div>
                   <div className={styles.versusChoices}>
                     <button className={styles.versusChoice} onClick={() => void createVersusGame()}>
                       <Plus size={22} />
                       <span>Create Game</span>
                     </button>
                     <button className={styles.versusChoice} onClick={joinVersusGame}>
                       <DoorOpen size={22} />
                       <span>Join Game</span>
                     </button>
                   </div>
                 </>
               )}

               {(versusView === 'createLobby' || versusView === 'joinLobby') && (
                 <>
                   <div className={styles.versusHeader}>
                     <div className={styles.versusMark}><Swords size={24} /></div>
                     <h2 id="versus-title">Versus Lobby</h2>
                     <p>
                       {versusPhase === 'reserving' || versusPhase === 'joining'
                         ? 'Connecting to Supabase…'
                         : countdown > 0
                           ? `Match starts in ${countdown}…`
                           : versusView === 'createLobby'
                             ? 'Share this fruit code with your opponent.'
                             : 'Connected to this Versus room.'}
                     </p>
                   </div>
                   <div className={styles.fruitCode} aria-label="Game code">
                     {[0, 1, 2].map(index => {
                       const fruitId = lobbyCode?.[index];
                       const fruit = FRUIT_CODE_OPTIONS.find(option => option.id === fruitId);
                       const FruitIcon = fruit?.Icon;
                       return fruit && FruitIcon ? (
                         <div className={styles.fruitBox} key={`${fruit.id}-${index}`}>
                           <FruitIcon className={styles.fruitIcon} aria-hidden="true" />
                           <span>{fruit.label}</span>
                         </div>
                       ) : (
                         <div className={`${styles.fruitBox} ${styles.emptyFruitBox}`} key={index}>
                           <span className={styles.emptyFruit}>?</span>
                         </div>
                       );
                     })}
                   </div>
                   {versusError && <div className={styles.versusError} role="alert">{versusError}</div>}
                   <div className={styles.lobbyPlayers}>
                     <div className={styles.playerSlot}>
                       <span className={styles.playerDot} />
                       <span>You</span>
                     </div>
                     <div className={opponentConnected ? styles.playerSlot : styles.playerSlotMuted}>
                       <span className={styles.playerDot} />
                       <span>{opponentConnected ? opponentName : 'Waiting for opponent'}</span>
                     </div>
                   </div>
                   <div className={styles.lobbyStatus}>
                     <span className={versusConnection === 'connected' ? styles.statusOnline : styles.statusOffline} />
                     {versusConnection === 'connected' ? 'Realtime connected' : 'Connecting…'}
                   </div>
                   <button className={styles.btnSecondary} onClick={() => void backToVersusMenu()}>Back</button>
                 </>
               )}

               {versusView === 'join' && (
                 <>
                   <div className={styles.versusHeader}>
                     <div className={styles.versusMark}><DoorOpen size={24} /></div>
                     <h2 id="versus-title">Join Game</h2>
                     <p>Enter the three-fruit code from your opponent.</p>
                   </div>
                   <div className={styles.fruitCode} aria-label="Selected game code">
                     {[0, 1, 2].map(index => {
                       const fruit = FRUIT_CODE_OPTIONS.find(option => option.id === joinCode[index]);
                       const FruitIcon = fruit?.Icon;
                       return (
                         <div className={`${styles.fruitBox} ${!fruit ? styles.emptyFruitBox : ''}`} key={index}>
                           {fruit && FruitIcon ? (
                             <>
                               <FruitIcon className={styles.fruitIcon} aria-hidden="true" />
                               <span>{fruit.label}</span>
                             </>
                           ) : (
                             <span className={styles.emptyFruit}>?</span>
                           )}
                         </div>
                       );
                     })}
                   </div>
                   <div className={styles.fruitPicker}>
                     {FRUIT_CODE_OPTIONS.map(fruit => (
                       <button
                         className={styles.fruitPickButton}
                         key={fruit.id}
                         disabled={versusPhase === 'joining'}
                         onClick={() => setJoinCode(current => current.length < 3 ? [...current, fruit.id] : current)}
                       >
                         <fruit.Icon size={20} aria-hidden="true" />
                         {fruit.label}
                       </button>
                     ))}
                   </div>
                   {versusError && <div className={styles.versusError} role="alert">{versusError}</div>}
                   <div className={styles.joinActions}>
                     <button className={styles.btnSecondary} onClick={() => setJoinCode([])}>Clear</button>
                     <button
                       className={styles.btnPrimary}
                       disabled={joinCode.length < 3 || versusPhase === 'joining'}
                       onClick={() => void submitJoinCode()}
                     >
                       {versusPhase === 'joining' ? 'Joining…' : 'Join Lobby'}
                     </button>
                   </div>
                 </>
               )}
             </div>
           </div>
         )}

         {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
         {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
         {showFeedback && <FeedbackModal onClose={() => setShowFeedback(false)} />}
         <button
           className={styles.mobileFeedback}
           onClick={() => setShowFeedback(true)}
           aria-label="Send feedback"
         >
           <MessageSquare size={17} /> Feedback
         </button>
      </div>
    );
  }

  // Playing state
  const isClassic = theme === 'classic';

  return (
    <div className={`${styles.container} ${isClassic ? styles.classicMode : ''}`}>
        <div className={styles.header}>
           <div className={styles.gameStats}>
             <div className={styles.stat}>
               <span className={styles.label}>{isClassic ? 'Seconds left:' : 'Time'}</span>
               <span className={styles.value}>{timeLeft}{!isClassic && 's'}</span>
             </div>
             <div className={styles.stat}>
               <span className={styles.label}>{isClassic ? 'Score:' : 'Score'}</span>
               <span className={styles.value}>{score}</span>
             </div>
             {mode === 'versus' && (
               <div className={styles.stat}>
                 <span className={styles.label}>{opponentName}</span>
                 <span className={styles.value}>{opponentScore}</span>
                 <span className={opponentConnected ? styles.opponentOnline : styles.opponentOffline}>
                   {opponentConnected
                     ? 'Connected'
                     : disconnectRemaining !== null
                       ? `Reconnecting · ${disconnectRemaining}s`
                       : 'Disconnected'}
                 </span>
               </div>
             )}
           </div>
           {!isClassic && (
             <button
               className={styles.iconBtn}
               onClick={() => {
                 if (mode === 'versus') {
                   void leaveRoom();
                   resetGame();
                   setVersusView('closed');
                 } else {
                   endGame();
                 }
               }}
               title={mode === 'versus' ? 'Leave Match' : 'End Run Prematurely'}
               style={{ marginLeft: 'auto' }}
             >
               <RotateCcw size={20} />
             </button>
           )}
        </div>

       <div className={styles.questionStrip}>
         <div className={styles.questionContainer}>
            {currentQuestion && leaderboardRun && mode === 'solo' ? (
              <canvas
                ref={questionCanvasRef}
                className={styles.rankedQuestionCanvas}
                aria-hidden="true"
                onCopy={(event) => event.preventDefault()}
                onContextMenu={(event) => event.preventDefault()}
                onDragStart={(event) => event.preventDefault()}
              />
            ) : currentQuestion ? (
              <div className={styles.problem}>
                <span className={styles.num}>{currentQuestion.num1}</span>
                <span className={styles.op}>{currentQuestion.operation === '*' ? '×' : currentQuestion.operation === '/' ? '÷' : currentQuestion.operation}</span>
                <span className={styles.num}>{currentQuestion.num2}</span>
                {isClassic && <span className={styles.op}>=</span>}
              </div>
            ) : null}
            
            <input
              ref={inputRef}
              type="text"
              className={styles.input}
              value={input}
              onChange={handleChange}
              inputMode="none"
              aria-label="Answer"
              spellCheck={false}
              autoComplete="off"
              autoFocus
            />
         </div>
       </div>

       <MobileKeypad onKey={pressNumpadKey} onSkip={() => {
         skipQuestion();
         setInput('');
       }} />
       
       {!isClassic && (
         <div className={styles.footer}>
            <p>
              {mode === 'versus'
                ? <><b>Esc</b> leaves the match, <b>Enter</b> skips.</>
                : <>Press <b>Esc</b> to quit, <b>Space</b> to restart, <b>Enter</b> to skip.</>}
            </p>
         </div>
       )}
    </div>
  );
}
