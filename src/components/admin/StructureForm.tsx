import { LIMITS } from '../../engine/defaults.ts';
import { activePlayoffRounds, nextPowerOfTwo } from '../../engine/schedule.ts';
import { MATCH_FORMATS, type MatchFormat, type NotLastTiming, type PlayoffRound, type StructureSettings, type TournamentMode } from '../../engine/types.ts';
import { Field, SegmentedControl, Select, Toggle } from '../ui.tsx';
import { MODE_LABEL, NOT_LAST_LABEL, ROUND_LABEL } from './labels.ts';

const formatOptions = MATCH_FORMATS.map((f) => ({ value: f, label: f }));

export function RoundFormatPicker({
  structure,
  onGroupFormat,
  onRoundFormat,
}: {
  structure: StructureSettings;
  onGroupFormat: (f: MatchFormat) => void;
  onRoundFormat: (round: PlayoffRound, f: MatchFormat) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {structure.mode !== 'PLAYOFFS_ONLY' && (
        <Field label="Group stage format">
          {(id) => (
            <Select id={id} value={structure.groupFormat} onChange={(e) => onGroupFormat(e.target.value as MatchFormat)}>
              {formatOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          )}
        </Field>
      )}
      {activePlayoffRounds(structure).map((round) => (
        <Field key={round} label={ROUND_LABEL[round]}>
          {(id) => (
            <Select id={id} value={structure.playoff.formats[round]} onChange={(e) => onRoundFormat(round, e.target.value as MatchFormat)}>
              {formatOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          )}
        </Field>
      ))}
    </div>
  );
}

/** Team count, players, mode, groups, bracket and per-round formats. */
export function StructureForm({ value, onChange }: { value: StructureSettings; onChange: (next: StructureSettings) => void }) {
  const set = (patch: Partial<StructureSettings>) => onChange({ ...value, ...patch });
  const setPlayoff = (patch: Partial<StructureSettings['playoff']>) => set({ playoff: { ...value.playoff, ...patch } });
  const { bracketSize, thirdPlaceMatch, notLastMatch } = value.playoff;
  const byes = nextPowerOfTwo(bracketSize) - bracketSize;
  // Keeps showing a size that no longer fits after lowering the team count (the error below says so).
  const sizeOptions = Array.from({ length: Math.max(value.teamCount, bracketSize) - 1 }, (_, i) => i + 2);
  const teamOptions = Array.from({ length: LIMITS.teamCount.max - LIMITS.teamCount.min + 1 }, (_, i) => i + LIMITS.teamCount.min);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Teams">
          {(id) => (
            <Select id={id} value={value.teamCount} onChange={(e) => set({ teamCount: Number(e.target.value) })}>
              {teamOptions.map((n) => (
                <option key={n} value={n}>{n} teams</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Players per team">
          {() => (
            <SegmentedControl
              ariaLabel="Players per team"
              value={value.playersPerTeam}
              options={LIMITS.playersPerTeam.map((n) => ({ value: n, label: n === 1 ? 'Singles' : n === 2 ? 'Doubles' : 'Triples' }))}
              onChange={(n) => set({ playersPerTeam: n })}
            />
          )}
        </Field>
      </div>

      <Field label="Tournament structure">
        {() => (
          <SegmentedControl
            ariaLabel="Tournament structure"
            value={value.mode}
            options={(Object.keys(MODE_LABEL) as TournamentMode[]).map((m) => ({ value: m, label: MODE_LABEL[m] }))}
            onChange={(mode) => set({ mode })}
          />
        )}
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        {value.mode !== 'PLAYOFFS_ONLY' && (
          <Field label="Groups">
            {() => (
              <SegmentedControl
                ariaLabel="Number of groups"
                value={value.groupCount}
                options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))}
                onChange={(groupCount) => set({ groupCount })}
              />
            )}
          </Field>
        )}
        {value.mode === 'GROUPS_AND_PLAYOFFS' && (
          <Field
            label="Teams in the playoffs"
            hint={byes ? `The best ${byes} skip the first round, the other ${bracketSize - byes} play the qualification round.` : undefined}
          >
            {(id) => (
              <Select id={id} value={bracketSize} onChange={(e) => setPlayoff({ bracketSize: Number(e.target.value) })}>
                {sizeOptions.map((n) => (
                  <option key={n} value={n}>{n === value.teamCount ? `All ${n} teams` : `Top ${n}`}</option>
                ))}
              </Select>
            )}
          </Field>
        )}
      </div>

      {value.mode !== 'GROUPS_ONLY' && (
        <Toggle
          label="3rd Place Match"
          description="Semifinal losers play for bronze before the Grand Final."
          checked={thirdPlaceMatch}
          onChange={(on) => setPlayoff({ thirdPlaceMatch: on })}
        />
      )}

      {value.mode === 'GROUPS_AND_PLAYOFFS' && (
        <Toggle
          label="Who Is Not Last match"
          description="The two lowest teams after the groups play each other, so they get one more match."
          checked={!!notLastMatch}
          onChange={(on) => setPlayoff({ notLastMatch: on ? 'BEFORE_THIRD' : undefined })}
        />
      )}
      {value.mode === 'GROUPS_AND_PLAYOFFS' && notLastMatch && (
        <Field label="Who Is Not Last is played" hint="You can still move it later in the schedule.">
          {(id) => (
            <Select
              id={id}
              value={notLastMatch === 'BEFORE_THIRD' && !thirdPlaceMatch ? 'BEFORE_FINAL' : notLastMatch}
              onChange={(e) => setPlayoff({ notLastMatch: e.target.value as NotLastTiming })}
            >
              {(Object.keys(NOT_LAST_LABEL) as NotLastTiming[])
                .filter((t) => t !== 'BEFORE_THIRD' || thirdPlaceMatch)
                .map((t) => (
                  <option key={t} value={t}>{NOT_LAST_LABEL[t]}</option>
                ))}
            </Select>
          )}
        </Field>
      )}

      <RoundFormatPicker
        structure={value}
        onGroupFormat={(groupFormat) => set({ groupFormat })}
        onRoundFormat={(round, f) => setPlayoff({ formats: { ...value.playoff.formats, [round]: f } })}
      />
    </div>
  );
}
