import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Alert, BackHandler, ScrollView, StyleSheet, Text, View, type HostInstance } from 'react-native';

import { track } from '@/analytics';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  partyReducer,
  rankResults,
  startParty,
  type PartyEvent,
  type PartyState,
  type RankedResult,
} from '@/party';
import {
  formatHundredths,
  formatSignedMs,
  isValidTargetMs,
  parseVisibility,
  randomTargetMs,
  type Visibility,
} from '@/timing';
import { STORE_URL } from '@/config';
import { partyShareText } from '@/share/cardText';
import { OffscreenCard, PartyCard } from '@/share/ShareCard';
import { useShareCard } from '@/share/useShareCard';
import { BadLink } from '@/ui/BadLink';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { CloseIcon } from '@/ui/icons';
import { IconButton } from '@/ui/IconButton';
import { VISIBILITY_LABEL } from '@/ui/labels';
import { RoundStage } from '@/ui/RoundStage';
import { Screen } from '@/ui/Screen';
import { useTheme, type Palette } from '@/ui/theme';
import { useType } from '@/ui/type';

function parsePlayers(raw: string | undefined): string[] | null {
  try {
    const value: unknown = JSON.parse(raw ?? '');
    if (
      Array.isArray(value) &&
      value.length >= MIN_PLAYERS &&
      value.length <= MAX_PLAYERS &&
      value.every((name) => typeof name === 'string' && name.length > 0)
    ) {
      return value;
    }
  } catch {
    // fall through
  }
  return null;
}

export default function PartyPlayRoute() {
  const params = useLocalSearchParams<{ players?: string; targetMs?: string; visibility?: string }>();
  const players = parsePlayers(params.players);
  const targetMs = Number(params.targetMs);
  const visibility = parseVisibility(params.visibility);
  if (players === null || !isValidTargetMs(targetMs) || visibility === null) {
    return <BadLink />;
  }
  return <Party players={players} targetMs={targetMs} visibility={visibility} />;
}

function Party(setup: { players: string[]; targetMs: number; visibility: Visibility }) {
  const [state, setState] = useState<PartyState>(() => startParty(setup));
  const send = (event: PartyEvent) => setState((current) => partyReducer(current, event));

  const confirmQuit = () =>
    Alert.alert('End this party?', 'Nobody’s results will be shown.', [
      { text: 'Keep playing', style: 'cancel' },
      { text: 'End party', style: 'destructive', onPress: () => router.dismissTo('/') },
    ]);

  // Android back button: don't drop a party by accident. From the reveal it goes back to setup.
  const onBack = useEffectEvent(() => {
    if (state.phase === 'reveal') {
      return false;
    }
    confirmQuit();
    return true;
  });
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => onBack());
    return () => subscription.remove();
  }, []);

  const name = state.players[state.turn];
  const turnLabel = `Party · turn ${state.turn + 1} of ${state.players.length}`;

  switch (state.phase) {
    case 'pass':
      return (
        <PassScreen
          name={name}
          onQuit={confirmQuit}
          onReady={() => send({ type: 'ready' })}
          targetMs={state.targetMs}
          turnLabel={turnLabel}
          visibility={state.visibility}
        />
      );
    case 'play':
      return (
        <RoundStage
          hideResult
          key={state.turn}
          label={name}
          mode="party"
          onQuit={confirmQuit}
          onStopped={(elapsedMs) => send({ type: 'stopped', elapsedMs })}
          onVoided={() => send({ type: 'voided' })}
          targetMs={state.targetMs}
          visibility={state.visibility}
          voidNote="You get one retry. Tap START when ready."
        />
      );
    case 'locked': {
      const isLast = state.turn + 1 >= state.players.length;
      return (
        <LockedScreen
          name={name}
          nextName={isLast ? null : state.players[state.turn + 1]}
          noTime={state.results[state.turn] === null}
          onNext={() => {
            if (isLast) {
              track('party_finished', { player_count: state.players.length });
            }
            send({ type: 'next' });
          }}
          onQuit={confirmQuit}
          turnLabel={turnLabel}
        />
      );
    }
    case 'reveal':
      return (
        <RevealScreen
          onRematch={() => send({ type: 'rematch', targetMs: randomTargetMs(Math.random, state.targetMs) })}
          ranked={rankResults(state.players, state.results, state.targetMs)}
          targetMs={state.targetMs}
          visibility={state.visibility}
        />
      );
  }
}

function PartyHeader({ label, onQuit }: { label: string; onQuit: () => void }) {
  const theme = useTheme();
  const text = useType();
  return (
    <View style={shared.header}>
      <Text style={[text.eyebrow, { color: theme.muted }]}>{label}</Text>
      <IconButton accessibilityLabel="End party" onPress={onQuit}>
        <CloseIcon color={theme.text} />
      </IconButton>
    </View>
  );
}

type PassProps = {
  name: string;
  turnLabel: string;
  targetMs: number;
  visibility: Visibility;
  onReady: () => void;
  onQuit: () => void;
};

function PassScreen({ name, turnLabel, targetMs, visibility, onReady, onQuit }: PassProps) {
  const theme = useTheme();
  const styles = makeStyles(theme, useType());
  return (
    <Screen framed>
      <PartyHeader label={turnLabel} onQuit={onQuit} />
      <View style={styles.centre}>
        <Text style={styles.eyebrow}>Pass the phone to</Text>
        <Text adjustsFontSizeToFit numberOfLines={2} style={styles.bigName}>
          {name}
        </Text>
        <Text style={styles.body}>
          Target <Text style={styles.mono}>{formatHundredths(targetMs)}</Text> · {VISIBILITY_LABEL[visibility]}. Only{' '}
          {name} should look at the screen.
        </Text>
      </View>
      <Button label={`I’m ${name}, ready`} onPress={onReady} />
    </Screen>
  );
}

type LockedProps = {
  name: string;
  nextName: string | null;
  noTime: boolean;
  turnLabel: string;
  onNext: () => void;
  onQuit: () => void;
};

function LockedScreen({ name, nextName, noTime, turnLabel, onNext, onQuit }: LockedProps) {
  const theme = useTheme();
  const styles = makeStyles(theme, useType());
  return (
    <Screen framed>
      <PartyHeader label={turnLabel} onQuit={onQuit} />
      <View style={styles.centre}>
        <Text accessibilityRole="header" style={styles.bigName}>
          Locked in
        </Text>
        <Text style={styles.body}>
          {noTime
            ? `Two voids, so ${name} has no time this round.`
            : `${name}’s time is hidden until everyone has played.`}
        </Text>
      </View>
      <Button label={nextName === null ? 'See the results' : `Pass to ${nextName}`} onPress={onNext} />
    </Screen>
  );
}

type RevealProps = {
  ranked: RankedResult[];
  targetMs: number;
  visibility: Visibility;
  onRematch: () => void;
};

function RevealScreen({ ranked, targetMs, visibility, onRematch }: RevealProps) {
  const theme = useTheme();
  const styles = makeStyles(theme, useType({ filmingBoost: true }));
  const cardRef = useRef<HostInstance>(null);
  const card = useShareCard(cardRef, 'party');
  const [sharedAt] = useState(() => new Date());
  const message = partyShareText({
    ranked,
    targetMs,
    visibility,
    date: sharedAt,
    storeUrl: STORE_URL,
  });
  return (
    <Screen framed>
      <View style={shared.header}>
        <Text style={styles.eyebrow}>Party · target {formatHundredths(targetMs)}</Text>
        <Badge label={VISIBILITY_LABEL[visibility]} />
      </View>
      <Text accessibilityRole="header" style={styles.title}>
        Results
      </Text>
      <ScrollView style={styles.list}>
        {ranked.map((entry, index) => (
          <ResultRow entry={entry} key={`${entry.name}-${index}`} styles={styles} />
        ))}
      </ScrollView>
      <View style={styles.actions}>
        <Button label="Rematch, new target" onPress={onRematch} variant="accent" />
        <View style={styles.actionRow}>
          <View style={styles.actionCell}>
            <Button
              disabled={card.busy}
              label="Share result"
              onPress={() => void card.share('Share the party results', message)}
              variant="secondary"
            />
          </View>
          <View style={styles.actionCell}>
            <Button label="Change players" onPress={() => router.back()} variant="secondary" />
          </View>
        </View>
        <Button label="Home" onPress={() => router.dismissTo('/')} variant="quiet" />
      </View>

      <OffscreenCard ref={cardRef}>
        <PartyCard ranked={ranked} targetMs={targetMs} visibility={visibility} />
      </OffscreenCard>
    </Screen>
  );
}

function ResultRow({ entry, styles }: { entry: RankedResult; styles: ReturnType<typeof makeStyles> }) {
  const first = entry.place === 1;
  const time = entry.elapsedMs === null ? null : formatHundredths(entry.elapsedMs);
  const error = entry.errorMs === null ? null : `${formatSignedMs(entry.errorMs)} s`;
  const label =
    entry.place === null
      ? `${entry.name}, no time`
      : `Place ${entry.place}, ${entry.name}, ${time} seconds, ${error} off`;
  return (
    <View accessibilityLabel={label} accessible style={styles.row}>
      <View style={[styles.place, first ? styles.placeFirst : styles.placeOther]}>
        <Text style={[styles.placeText, first ? styles.placeTextFirst : null]}>{entry.place ?? '–'}</Text>
      </View>
      <Text numberOfLines={1} style={styles.rowName}>
        {entry.name}
      </Text>
      {time === null ? (
        <Text style={styles.noTime}>No time</Text>
      ) : (
        <View style={styles.rowRight}>
          <Text style={styles.rowTime}>{time}</Text>
          <Text style={styles.rowError}>{error}</Text>
        </View>
      )}
    </View>
  );
}

const shared = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
});

const makeStyles = (theme: Palette, text: ReturnType<typeof useType>) =>
  StyleSheet.create({
    centre: { flex: 1, justifyContent: 'center', gap: 14 },
    eyebrow: { ...text.eyebrow, color: theme.muted },
    bigName: {
      ...text.title,
      fontSize: Math.round(52 * ((text.title.fontSize ?? 28) / 28)),
      lineHeight: Math.round(56 * ((text.title.fontSize ?? 28) / 28)),
      letterSpacing: -1.5,
      color: theme.text,
    },
    body: { ...text.body, color: theme.muted, maxWidth: 420 },
    mono: { fontFamily: text.value.fontFamily, color: theme.text },
    title: {
      ...text.title,
      fontSize: Math.round(40 * ((text.title.fontSize ?? 28) / 28)),
      lineHeight: Math.round(44 * ((text.title.fontSize ?? 28) / 28)),
      color: theme.text,
      marginTop: 24,
    },
    list: { marginTop: 20, borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.line },
    row: {
      minHeight: 68,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: theme.line,
    },
    place: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
    placeFirst: { backgroundColor: theme.text },
    placeOther: { borderWidth: 1, borderColor: theme.lineStrong },
    placeText: { ...text.value, color: theme.text },
    placeTextFirst: { color: theme.ground },
    rowName: { ...text.heading, color: theme.text, flex: 1 },
    rowRight: { alignItems: 'flex-end', gap: 2 },
    rowTime: { ...text.value, fontSize: Math.round(20 * ((text.value.fontSize ?? 15) / 15)), color: theme.text },
    rowError: { ...text.value, color: theme.muted },
    noTime: { ...text.caption, color: theme.muted },
    actions: { paddingTop: 16, gap: 10 },
    actionRow: { flexDirection: 'row', gap: 12 },
    actionCell: { flex: 1 },
  });
