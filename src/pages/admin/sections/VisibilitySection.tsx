import { Field, SegmentedControl, Toggle } from '../../../components/ui.tsx';
import { CHECKOUT_BASIS_LABEL, STATS_SCOPE_LABEL } from '../../../components/admin/labels.ts';
import type { TournamentState } from '../../../engine/state.ts';
import type { CheckoutPctBasis, StatsScope, VisibilitySettings } from '../../../engine/types.ts';
import { setAdminNicknames, useAdminNicknames } from '../../../hooks/PlayerNames.tsx';
import { useDispatch } from '../../../hooks/TransportProvider.tsx';

export function VisibilitySection({ state }: { state: TournamentState }) {
  const dispatch = useDispatch();
  const v = state.settings.visibility;
  const adminNicknames = useAdminNicknames();
  const set = (patch: Partial<VisibilitySettings>) => void dispatch({ type: 'UPDATE_VISIBILITY', patch }, { persist: 'immediate' });

  return (
    <div className="divide-y divide-border-subtle">
      <Toggle
        label="Stage: visit history"
        description="List every visit of the current leg under each team on the projector."
        checked={v.stageVisitHistory}
        onChange={(stageVisitHistory) => set({ stageVisitHistory })}
      />
      <Toggle
        label="Stage + tablet: visit total"
        description='Adds "= 60" after the dart slots: the sum of the darts thrown so far this visit.'
        checked={v.visitTotal === true}
        onChange={(visitTotal) => set({ visitTotal })}
      />
      <div className="space-y-2 py-3">
        <Toggle
          label="Standings: team checkout %"
          description="Adds a Chk% column to the group tables (stage, phones, admin)."
          checked={v.showCheckoutPct !== false}
          onChange={(showCheckoutPct) => set({ showCheckoutPct })}
        />
        {v.showCheckoutPct !== false && (
          <Field label="Checkout % is measured against" hint="Default: darts thrown while a double could finish the leg.">
            {() => (
              <SegmentedControl
                ariaLabel="Checkout percentage basis"
                value={v.checkoutPctBasis ?? 'DOUBLE_DARTS'}
                options={(Object.keys(CHECKOUT_BASIS_LABEL) as CheckoutPctBasis[]).map((b) => ({ value: b, label: CHECKOUT_BASIS_LABEL[b] }))}
                onChange={(checkoutPctBasis) => set({ checkoutPctBasis })}
              />
            )}
          </Field>
        )}
      </div>
      <Toggle
        label="Join QR code on the stage"
        description="Small QR in the corner between matches. Off: only the big QR you project yourself."
        checked={v.showJoinQr !== false}
        onChange={(showJoinQr) => set({ showJoinQr })}
      />
      <Toggle
        label="Crowd soundboard feature"
        description="Off: no Soundboard tab on guest phones and no crowd button on the tablet. To mute it for a moment use Live Switches instead."
        checked={v.soundboardFeature !== false}
        onChange={(soundboardFeature) => set({ soundboardFeature })}
      />
      <Toggle
        label="Breaks on guest phones"
        description="Show scheduled breaks between matches in the guest schedule."
        checked={v.showBreaksToGuests}
        onChange={(showBreaksToGuests) => set({ showBreaksToGuests })}
      />
      <Toggle label="Basic stats" description="3-dart average, high visit, checkouts on guest phones." checked={v.showBasicStats} onChange={(showBasicStats) => set({ showBasicStats })} />
      <Toggle label="Match ETAs" description="Estimated start times once Round 1 completes." checked={v.showMatchEtas} onChange={(showMatchEtas) => set({ showMatchEtas })} />
      <Toggle label="Awards preview" description="Keep OFF so winners stay secret until the ceremony." checked={v.showAwardsPreview} onChange={(showAwardsPreview) => set({ showAwardsPreview })} />
      <Toggle label="FUT player cards" description="Flip ON for the big reveal." checked={v.showPlayerFutCards} onChange={(showPlayerFutCards) => set({ showPlayerFutCards })} />
      <div className="space-y-2 py-3">
        <Field label="Names on FUT cards and awards" hint="Default for everyone: stage projector, admin and phones.">
          {() => (
            <SegmentedControl
              ariaLabel="Names on FUT cards"
              value={v.futNames ?? 'FULL'}
              options={[{ value: 'FULL', label: 'Full names' }, { value: 'NICKNAME', label: 'Nicknames' }]}
              onChange={(futNames) => set({ futNames })}
            />
          )}
        </Field>
        <Toggle
          label="Guests can switch names"
          description="Phones get a Full names / Nicknames switch on FUT cards and awards (also decides the name on a downloaded card). Off: everyone sees the default above."
          checked={v.futNamesGuestChoice === true}
          onChange={(futNamesGuestChoice) => set({ futNamesGuestChoice })}
        />
      </div>
      <div className="py-3">
        <Field label="Names on the stage" hint="Scoreboard, matchup, visit list and the score caller's voice.">
          {() => (
            <SegmentedControl
              ariaLabel="Names on the stage"
              value={v.stageNames ?? 'NICKNAME'}
              options={[{ value: 'NICKNAME', label: 'Nickname if set' }, { value: 'FULL', label: 'Full names' }]}
              onChange={(stageNames) => set({ stageNames })}
            />
          )}
        </Field>
      </div>
      <Toggle
        label="Admin (this device): nicknames next to names"
        description="Shows 'Anna Novak (Ace)' in admin lists. Only this phone / laptop, not saved in the tournament."
        checked={adminNicknames}
        onChange={setAdminNicknames}
      />
      <Toggle
        label="Ultimate Team"
        description="Reveal the team of the tournament on guest phones (best player per card stat)."
        checked={v.showUltimateTeam === true}
        onChange={(showUltimateTeam) => set({ showUltimateTeam })}
      />
      <Toggle
        label="Include card-affected throws"
        description="OFF: awards and FUT stats ignore visits changed by Power Cards."
        checked={v.includeCardAffectedThrows}
        onChange={(includeCardAffectedThrows) => set({ includeCardAffectedThrows })}
      />
      <div className="pt-3">
        <Field label="Stats scope">
          {() => (
            <SegmentedControl
              ariaLabel="Stats scope"
              value={v.statsScope}
              options={(Object.keys(STATS_SCOPE_LABEL) as StatsScope[]).map((s) => ({ value: s, label: STATS_SCOPE_LABEL[s] }))}
              onChange={(statsScope) => set({ statsScope })}
            />
          )}
        </Field>
      </div>
    </div>
  );
}
