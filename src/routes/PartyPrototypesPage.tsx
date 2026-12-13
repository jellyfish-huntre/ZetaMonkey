import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Coins, Flag, Gauge, Grid3X3, Link2, Puzzle, Shuffle } from 'lucide-react';
import ClosestWins from '../components/Prototypes/ClosestWins';
import EquationCrossings from '../components/Prototypes/EquationCrossings';
import FactorChain from '../components/Prototypes/FactorChain';
import MissingPiece from '../components/Prototypes/MissingPiece';
import NumberGolf from '../components/Prototypes/NumberGolf';
import RiskIt from '../components/Prototypes/RiskIt';
import SetTheProblem from '../components/Prototypes/SetTheProblem';
import styles from '../components/Prototypes/Prototypes.module.css';

const games = [
  { name: 'Set the Problem', Icon: Shuffle, Game: SetTheProblem, rules: 'Trade problems with the computer. Score one point for solving and a bonus for solving first or stumping your opponent.' },
  { name: 'Equation Crossings', Icon: Grid3X3, Game: EquationCrossings, rules: 'Connect your equation to a number on the board. Score one point per tile plus one more for each number you reuse.' },
  { name: 'Missing Piece', Icon: Puzzle, Game: MissingPiece, rules: 'Take turns hiding a tile in a true equation. Score a point for finding the missing tile or stumping the computer.' },
  { name: 'Closest Wins', Icon: Gauge, Game: ClosestWins, rules: 'Estimate a large expression in seven seconds. The closest guess takes the round.' },
  { name: 'Factor Chain', Icon: Link2, Game: FactorChain, rules: 'Take turns playing a factor or multiple of the last tile. If your opponent has no move left, you win the chain.' },
  { name: 'Risk It', Icon: Coins, Game: RiskIt, rules: 'Start with eight chips. See the operation and difficulty, then bet on solving the hidden problem. The most chips wins.' },
  { name: 'Number Golf', Icon: Flag, Game: NumberGolf, rules: 'Use arithmetic clubs to reach the exact target. Play five holes against the computer. Fewest strokes wins.' },
];

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export default function PartyPrototypesPage() {
  const [active, setActive] = useState(0);
  const [seed, setSeed] = useState(randomSeed);
  const { Game, name, rules } = games[active];

  return (
    <main className={styles.page}>
      <header className={styles.pageHeader}>
        <Link className={styles.back} to="/lab"><ArrowLeft size={17} /> Monkey Lab</Link>
        <h1>Party Game Prototypes</h1>
      </header>

      <nav className={styles.gamePicker} aria-label="Choose a prototype">
        {games.map(({ name: title, Icon }, index) => (
          <button key={title} type="button" aria-pressed={active === index}
            onClick={() => { if (active !== index) { setActive(index); setSeed(randomSeed()); } }}>
            <Icon size={19} aria-hidden="true" /><span>{title}</span>
          </button>
        ))}
      </nav>

      <section className={styles.game} aria-label={name}>
        <div className={styles.gameHeader}>
          <div>
            <h2>{name}</h2>
            <p>{rules}</p>
          </div>
          <button className={styles.secondary} type="button" onClick={() => setSeed(randomSeed())}>Restart</button>
        </div>
        <Game key={`${active}-${seed}`} seed={seed} onReplay={() => setSeed(randomSeed())} />
      </section>
    </main>
  );
}
