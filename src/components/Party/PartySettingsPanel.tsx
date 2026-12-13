import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { areChosenTeamsBalanced, canStartParty, chosenTeam, claimBoardSize, MAX_CLAIM_BOARD_SIZE, type PartyTeam } from '../../lib/partyGame';
import { usePartyStore } from '../../store/partyStore';
import PartyDropdown from './PartyDropdown';
import styles from './PartyRoom.module.css';

const matchDurations = [30, 60, 90, 120];
const solveDurations = [15, 25, 45];
const ropeDistances = [5, 10, 15, 20];
const roundCounts = [3, 5, 8];

function NumberSetting({ label, value, options, suffix = '', editable, onChange }: {
  label: string;
  value: number;
  options: number[];
  suffix?: string;
  editable: boolean;
  onChange: (value: number) => void;
}) {
  return <PartyDropdown label={label} value={value} editable={editable} onChange={onChange}
    options={options.map(option => ({ value: option, label: `${option}${suffix}` }))} />;
}

export default function PartySettingsPanel({ isHost }: { isHost: boolean }) {
  const { mode, players, playerId, settings, setModeSettings } = usePartyStore();
  const { claim, tug, target } = settings;
  const [dragged, setDragged] = useState<string | null>(null);
  const [dropTeam, setDropTeam] = useState<PartyTeam | null>(null);
  const unbalanced = canStartParty(players.length) && !areChosenTeamsBalanced(players, tug);
  const minimumBoardSize = claimBoardSize(players.length);
  const selectedBoardSize = claim.boardSize == null || claim.boardSize === 'auto'
    ? 'auto' : claimBoardSize(players.length, claim.boardSize);
  const boardOptions = Array.from({ length: MAX_CLAIM_BOARD_SIZE - minimumBoardSize + 1 }, (_, index) => {
    const size = minimumBoardSize + index;
    return { value: size, label: `${size}×${size}` };
  });
  const movePlayer = (id: string, team: PartyTeam) => {
    if (isHost && players.some(player => player.id === id)) {
      setModeSettings('tug', { ...tug, chosenTeams: { ...tug.chosenTeams, [id]: team } });
    }
  };

  return (
    <fieldset className={styles.settings} disabled={!isHost}>
      <legend>Game settings</legend>
      {mode === 'claim' && (
        <>
          <NumberSetting label="Match time" value={claim.durationSeconds} options={matchDurations} suffix=" sec" editable={isHost}
            onChange={durationSeconds => setModeSettings('claim', { ...claim, durationSeconds })} />
          <PartyDropdown label="Board size" value={selectedBoardSize} editable={isHost}
            options={[{ value: 'auto', label: `Auto · ${minimumBoardSize}×${minimumBoardSize}` }, ...boardOptions]}
            onChange={boardSize => setModeSettings('claim', { ...claim, boardSize })} />
          <label className={styles.setting}>
            <span>Adjacent tile bonus</span>
            <input type="checkbox" checked={claim.adjacencyBonus}
              onChange={event => setModeSettings('claim', { ...claim, adjacencyBonus: event.target.checked })} />
          </label>
        </>
      )}
      {mode === 'tug' && (
        <>
          <NumberSetting label="Match time" value={tug.durationSeconds} options={matchDurations} suffix=" sec" editable={isHost}
            onChange={durationSeconds => setModeSettings('tug', { ...tug, durationSeconds })} />
          <NumberSetting label="Pulls to win" value={tug.pullsToWin} options={ropeDistances} editable={isHost}
            onChange={pullsToWin => setModeSettings('tug', { ...tug, pullsToWin })} />
          <PartyDropdown label="Difficulty" value={tug.difficulty ?? 'standard'} editable={isHost}
            options={[{ value: 'easy', label: 'Easy' }, { value: 'standard', label: 'Standard' }, { value: 'difficult', label: 'Difficult' }]}
            onChange={difficulty => setModeSettings('tug', { ...tug, difficulty })} />
          <label className={styles.setting}>
            <span>Streak boost</span>
            <input type="checkbox" checked={tug.streakBoost}
              onChange={event => setModeSettings('tug', { ...tug, streakBoost: event.target.checked })} />
          </label>
          <div className={styles.setting}>
            <span>Teams</span>
            <div className={styles.teamOptions} role="group" aria-label="Team selection">
              <button type="button" aria-pressed={tug.teamSelection === 'random'}
                onClick={() => setModeSettings('tug', { ...tug, teamSelection: 'random' })}>Random</button>
              <button type="button" aria-pressed={tug.teamSelection === 'chosen'}
                onClick={() => setModeSettings('tug', { ...tug, teamSelection: 'chosen' })}>Host picks</button>
            </div>
          </div>
          {tug.teamSelection === 'chosen' && (
            <>
              <div className={styles.teamBoard}>
                {([0, 1] as const).map(team => {
                  const members = players.filter((player, index) => chosenTeam(tug, player, index) === team);
                  const teamName = team === 0 ? 'Team A' : 'Team B';
                  const targetTeam = team === 0 ? 1 : 0;
                  return (
                    <section key={team} className={styles.teamColumn} aria-label={teamName} data-team={team}
                      data-drop-target={dropTeam === team}
                      onDragOver={event => {
                        if (!dragged || members.some(player => player.id === dragged)) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = 'move';
                        setDropTeam(team);
                      }}
                      onDragLeave={event => {
                        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTeam(null);
                      }}
                      onDrop={event => {
                        if (!dragged) return;
                        event.preventDefault();
                        movePlayer(dragged, team);
                        setDragged(null);
                        setDropTeam(null);
                      }}>
                      <strong>{teamName} <span>{members.length}</span></strong>
                      {members.map(player => {
                        const name = player.id === playerId ? 'You' : player.name;
                        return isHost ? (
                          <button type="button" key={player.id} className={styles.teamPlayer} draggable
                            aria-label={`Move ${name} to Team ${targetTeam === 0 ? 'A' : 'B'}`}
                            onClick={() => movePlayer(player.id, targetTeam)}
                            onDragStart={event => {
                              event.dataTransfer.setData('text/plain', name);
                              event.dataTransfer.effectAllowed = 'move';
                              setDragged(player.id);
                            }}
                            onDragEnd={() => { setDragged(null); setDropTeam(null); }}>
                            {name} {team === 0 ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
                          </button>
                        ) : <span key={player.id} className={styles.teamPlayer}>{name}</span>;
                      })}
                      {members.length === 0 && <span className={styles.settingHint}>No players</span>}
                    </section>
                  );
                })}
              </div>
              {unbalanced && <p className={styles.settingHint} role="status">Teams can differ by at most one player.</p>}
            </>
          )}
        </>
      )}
      {mode === 'target' && (
        <>
          <NumberSetting label="Time per puzzle" value={target.solveSeconds} options={solveDurations} suffix=" sec" editable={isHost}
            onChange={solveSeconds => setModeSettings('target', { ...target, solveSeconds })} />
          <NumberSetting label="Rounds" value={target.rounds} options={roundCounts} editable={isHost}
            onChange={rounds => setModeSettings('target', { ...target, rounds })} />
        </>
      )}
    </fieldset>
  );
}
