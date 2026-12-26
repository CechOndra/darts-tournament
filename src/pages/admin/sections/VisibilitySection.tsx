import { useEffect, useState } from 'react';
import { CheckoutRouteSetting } from '../../../components/match/CheckoutRouteSetting.tsx';
import { Field, Notice, SegmentedControl, Toggle } from '../../../components/ui.tsx';
import { CHECKOUT_BASIS_LABEL, STATS_SCOPE_LABEL } from '../../../components/admin/labels.ts';
import { migrateState, type TournamentState } from '../../../engine/state.ts';
import { referencePlayers } from '../../../engine/stats.ts';
import { useControl } from '../../../hooks/ControlProvider.tsx';
import { useAsyncAction } from '../../../hooks/useTransport.ts';
import { describeControlError, type TournamentSummary } from '../../../services/control/index.ts';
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
        label="Stage: dartboard in the middle"
        description="Matches show a drawn board between the teams, with this visit's darts below it and the checkout lit up. Can be switched during a match."
        checked={v.stageBoard === true}
        onChange={(stageBoard) => set({ stageBoard })}
      />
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
      <CheckoutRouteSetting value={v.checkoutRoutes} onChange={(checkoutRoutes) => set({ checkoutRoutes })} />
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
        checked={v.showJoinQr === true}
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
      <Toggle
        label="Phones: team cards shown full size"
        description="Off: each team's Power Cards show as icon and name, tap a team to open the cards."
        checked={v.expandHands === true}
        onChange={(expandHands) => set({ expandHands })}
      />
      <Toggle
        label="Head to head"
        description="Two players on one radar chart, on guest phones. Phones show it and FUT cards only once every team has played (or past stats are picked below)."
        checked={v.showHeadToHead === true}
        onChange={(showHeadToHead) => set({ showHeadToHead })}
      />
      <Toggle
        label="Compare inside FUT cards"
        description='"Compare with" in an opened card, teammate by default. Independent of the Head to head section.'
        checked={v.showCardCompare !== false}
        onChange={(showCardCompare) => set({ showCardCompare })}
      />
      <div className="py-3">
        <Field label="Radar style" hint="Raw values: real numbers, each axis scaled lowest to best. Ratings: the classic 55-99.">
          {() => (
            <SegmentedControl
              ariaLabel="Radar style"
              value={v.radarStyle ?? 'RAW'}
              options={[{ value: 'RAW', label: 'Raw values' }, { value: 'RATINGS', label: 'Ratings' }]}
              onChange={(radarStyle) => set({ radarStyle })}
            />
          )}
        </Field>
      </div>
      <StatsReference state={state} onChange={(statsReference) => set({ statsReference })} />
      {!!v.statsReference?.ids.length && (
        <Toggle
          label="Past stats also count for FUT card ratings"
          description="Off: cards are ranked only within this tournament."
          checked={v.statsReferenceRatings === true}
          onChange={(statsReferenceRatings) => set({ statsReferenceRatings })}
        />
      )}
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

/** Past tournaments that give the radar scale (and optionally the ratings) a starting point. */
function StatsReference({ state, onChange }: { state: TournamentState; onChange: (r: VisibilitySettings['statsReference']) => void }) {
  const { api } = useControl();
  const [items, setItems] = useState<TournamentSummary[]>([]);
  const { busy, error, run } = useAsyncAction();
  useEffect(() => {
    void run(async () => setItems(await api.listTournaments()), describeControlError);
  }, [api, run]);
  const picked = state.settings.visibility.statsReference?.ids ?? [];
  const others = items.filter((t) => t.id !== state.meta?.id);

  // shortcut: the stats are a snapshot; re-tick after changing stats scope or card-affected throws.
  const toggle = (id: string, on: boolean) =>
    void run(async () => {
      const ids = on ? [...picked, id] : picked.filter((x) => x !== id);
      const states = await Promise.all(ids.map((x) => api.getTournamentState(x)));
      const past = states.filter(Boolean).map((s) => migrateState(s as TournamentState));
      onChange(ids.length ? { ids, players: referencePlayers(state, past) } : null);
    }, describeControlError);

  return (
    <details className="py-3">
      <summary className="cursor-pointer text-sm font-medium">Stats reference: {picked.length ? `${picked.length} past tournament(s)` : 'this tournament only'}</summary>
      <p className="mt-1 text-xs text-text-muted">Ticked tournaments set the starting lowest and best values of the radar chart.</p>
      {error && <Notice tone="danger">{error}</Notice>}
      {others.length === 0 && !busy && <p className="mt-2 text-xs text-text-muted">No other tournaments.</p>}
      {others.map((t) => (
        <label key={t.id} className="mt-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={picked.includes(t.id)} disabled={busy} onChange={(e) => toggle(t.id, e.target.checked)} />
          {t.name}
        </label>
      ))}
    </details>
  );
}
