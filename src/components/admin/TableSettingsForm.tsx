import { END_MATCH_LABELS, KEYPAD_LAYOUTS, SCORER_DUTY_RULES, type TableSettings } from '../../engine/types.ts';
import { Field, SegmentedControl, Select, Toggle } from '../ui.tsx';
import { BULL_OPTIONS, DUTY_RULE_LABEL, END_MATCH_LABEL, KEYPAD_LABEL } from './labels.ts';

/** Who keeps score + default tablet keypad. Used by the setup wizard and the Settings tab. */
export function TableSettingsForm({ value, onPatch }: { value: TableSettings; onPatch: (patch: Partial<TableSettings>) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Who keeps score" hint="The team on scorer duty is shown on the stage, the tablet and guest phones. A team never scores its own match.">
        {(id) => (
          <Select id={id} value={value.dutyRule} onChange={(e) => onPatch({ dutyRule: e.target.value as TableSettings['dutyRule'] })}>
            {SCORER_DUTY_RULES.map((r) => (
              <option key={r} value={r}>
                {DUTY_RULE_LABEL[r]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Default tablet keypad" hint="Each tablet can still pick its own layout under Keypad.">
        {(id) => (
          <Select id={id} value={value.defaultKeypad} onChange={(e) => onPatch({ defaultKeypad: e.target.value as TableSettings['defaultKeypad'] })}>
            {KEYPAD_LAYOUTS.map((l) => (
              <option key={l} value={l}>
                {KEYPAD_LABEL[l].name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Bull keys on the tablet" hint="Default text of the two bull keys. Each tablet can change it under Keypad.">
        {() => <SegmentedControl ariaLabel="Bull key text" value={value.defaultBullLabels ?? 'both'} options={BULL_OPTIONS} onChange={(defaultBullLabels) => onPatch({ defaultBullLabels })} />}
      </Field>
      <Field label="End of match button" hint="Text of the tablet button that closes a finished match.">
        {(id) => (
          <Select id={id} value={value.endMatchLabel ?? 'END_SCOREKEEPING_PASS'} onChange={(e) => onPatch({ endMatchLabel: e.target.value as TableSettings['endMatchLabel'] })}>
            {END_MATCH_LABELS.map((l) => (
              <option key={l} value={l}>
                {END_MATCH_LABEL[l]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Toggle
        label="Say why a team keeps score"
        description='Adds e.g. "(lost the last game)". Turn on if teams forget their duty.'
        checked={value.showDutyReason ?? false}
        onChange={(showDutyReason) => onPatch({ showDutyReason })}
      />
    </div>
  );
}
