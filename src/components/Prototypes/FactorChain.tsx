import { useState } from 'react';
import { computerFactorMove, factorLink, factorMarket } from '../../lib/prototypeExtraGames';
import { MatchResult, PrototypeScore } from './PrototypeControls';
import styles from './Prototypes.module.css';

const ROUNDS = 5;
type Winner = 'you' | 'bot' | null;

export default function FactorChain({ seed, onReplay }: { seed: number; onReplay: () => void }) {
  const [scores, setScores] = useState({ round: 1, you: 0, bot: 0 });
  if (scores.round > ROUNDS) return <MatchResult {...scores} onReplay={onReplay} />;
  return <FactorRound key={scores.round} seed={seed + scores.round * 991} {...scores}
    onNext={winner => setScores(current => ({
      round: current.round + 1, you: current.you + Number(winner === 'you'), bot: current.bot + Number(winner === 'bot'),
    }))} />;
}

function FactorRound({ seed, round, you, bot, onNext }: {
  seed: number; round: number; you: number; bot: number; onNext: (winner: Winner) => void;
}) {
  const [position, setPosition] = useState(() => {
    const { anchor, market } = factorMarket(seed);
    const opening = round % 2 === 0 ? computerFactorMove(anchor, market, seed + 46) : null;
    return {
      chain: opening === null ? [anchor] : [anchor, opening],
      market: opening === null ? market : market.filter(value => value !== opening),
      playedBy: opening === null ? 'Starting number' : 'Computer opened',
      winner: (opening !== null && !market.some(value => value !== opening && factorLink(opening, value)) ? 'bot' : null) as Winner,
    };
  });
  const current = position.chain.at(-1) ?? 1;
  const playable = position.market.filter(number => factorLink(current, number));

  const play = (number: number) => {
    if (position.winner || !playable.includes(number)) return;
    const market = position.market.filter(value => value !== number);
    const reply = computerFactorMove(number, market, seed + position.chain.length * 37);
    const remaining = market.filter(value => value !== reply);
    const winner = reply === null ? 'you' : remaining.some(value => factorLink(reply, value)) ? null : 'bot';
    setPosition({
      chain: reply === null ? [...position.chain, number] : [...position.chain, number, reply],
      market: remaining,
      playedBy: reply === null ? 'Your last move' : 'Computer played',
      winner,
    });
  };

  return (
    <>
      <PrototypeScore round={round} rounds={ROUNDS} you={you} bot={bot} />
      <div className={styles.phaseHeader}>
        <h3>{position.winner ? (position.winner === 'you' ? 'You trapped the computer' : 'The computer trapped you') : 'Extend the chain'}</h3>
        <span className={styles.muted}>{position.playedBy}: <b>{current}</b></span>
      </div>
      <div className={styles.rack} aria-label="Factor chain">
        {position.chain.map((number, index) => <span key={index} className={styles.tile} data-current={index === position.chain.length - 1}>{number}</span>)}
      </div>
      <div className={styles.market} aria-label="Available numbers">
        {position.market.map(number => (
          <button key={number} type="button" className={styles.tile} disabled={!!position.winner || !playable.includes(number)}
            onClick={() => play(number)}>{number}</button>
        ))}
      </div>
      {position.winner ? (
        <button type="button" className={styles.primary} onClick={() => onNext(position.winner)}>{round === ROUNDS ? 'See results' : 'Next chain'}</button>
      ) : <p className={styles.muted}>Pick a factor or multiple of {current}. A used tile is gone for this chain.</p>}
    </>
  );
}
