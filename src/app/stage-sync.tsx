import * as Device from 'expo-device';
import { Redirect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { SyncEstimate } from '@/stage/clockSync';
import { HostSession, type HostPlayer, type HostRound } from '@/stage/hostSession';
import { PlayerSession, type PlayerRound, type PlayerState } from '@/stage/playerSession';
import { SyncFlash } from '@/stage/SyncFlash';
import { linkTransport } from '@/stage/transport';
import { Button } from '@/ui/Button';
import { fonts } from '@/ui/fonts';
import { Screen } from '@/ui/Screen';
import { useTheme, type Palette } from '@/ui/theme';

import ClockblindLink from '../../modules/clockblind-link';

// Dev-only Stage sync check: the host fires a round and every device flashes
// white at Go. Film all screens together at 240 fps (see docs/timing.md).
// Open with clockblind://stage-sync in a development build.
export default function StageSync() {
  if (!__DEV__) {
    return <Redirect href="/" />;
  }
  return <SyncScreen />;
}

const TARGET_MS = 1000;
const MAX_FLASHES = 10;
const platformName = `${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${Platform.Version}`;

type Host = { hostId: string; name: string };
type Flash = { role: 'host' | 'phone'; roundId: number; lateMs: number };
type Styles = ReturnType<typeof makeStyles>;
type HostView = { players: HostPlayer[]; round: HostRound | null };
type PlayerView = {
  state: PlayerState;
  name: string;
  connected: boolean;
  round: PlayerRound | null;
  estimate: SyncEstimate | null;
  syncOk: boolean;
};

// The sessions mutate in place, so copy what the screen shows on every change
// (the React Compiler would otherwise memoise reads of the same object).
const hostView = (h: HostSession): HostView => ({ players: h.players(), round: h.round() });
const playerView = (p: PlayerSession): PlayerView => ({
  state: p.state,
  name: p.name,
  connected: p.connected,
  round: p.round,
  estimate: p.estimate,
  syncOk: p.syncOk,
});

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function SyncScreen() {
  const theme = useTheme();
  const styles = makeStyles(theme);

  const [name, setName] = useState(Device.deviceName ?? 'Player');
  const [host, setHost] = useState<HostSession | null>(null);
  const [player, setPlayer] = useState<PlayerSession | null>(null);
  const [hostState, setHostState] = useState<HostView | null>(null);
  const [playerState, setPlayerState] = useState<PlayerView | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const [hosts, setHosts] = useState<Host[]>([]);
  const [flashes, setFlashes] = useState<Flash[]>([]);
  const [error, setError] = useState<string | null>(null);
  const hostRef = useRef<HostSession | null>(null);
  const playerRef = useRef<PlayerSession | null>(null);

  useEffect(() => {
    const subs = [
      ClockblindLink.addListener('hostFound', (e) =>
        setHosts((previous) => [...previous.filter((h) => h.hostId !== e.hostId), e]),
      ),
      ClockblindLink.addListener('hostLost', (e) =>
        setHosts((previous) => previous.filter((h) => h.hostId !== e.hostId)),
      ),
    ];
    return () => {
      subs.forEach((sub) => sub.remove());
      hostRef.current?.end();
      playerRef.current?.leave();
      void ClockblindLink.disconnect();
      void ClockblindLink.stopBrowsing();
      void ClockblindLink.stopHosting();
    };
  }, []);

  useEffect(() => {
    if (!host) return;
    const off = host.subscribe(() => setHostState(hostView(host)));
    return () => {
      off();
    };
  }, [host]);
  useEffect(() => {
    if (!player) return;
    const off = player.subscribe(() => setPlayerState(playerView(player)));
    return () => {
      off();
    };
  }, [player]);

  const startHosting = () => {
    setError(null);
    const session = new HostSession(linkTransport(), globalThis, { minPlayers: 1 });
    hostRef.current = session;
    setHost(session);
    setHostState(hostView(session));
    ClockblindLink.startHosting(Device.deviceName ?? 'Clockblind').catch((e: unknown) => {
      if (hostRef.current !== session) return;
      setError(`Host failed: ${errorText(e)}`);
      stopHosting();
    });
  };

  const stopHosting = () => {
    hostRef.current?.end();
    hostRef.current = null;
    setHost(null);
    setHostState(null);
    void ClockblindLink.stopHosting();
  };

  const toggleBrowsing = () => {
    setError(null);
    if (browsing) {
      setBrowsing(false);
      void ClockblindLink.stopBrowsing();
      return;
    }
    setHosts([]);
    setBrowsing(true);
    ClockblindLink.startBrowsing().catch((e: unknown) => {
      setBrowsing(false);
      setError(`Browse failed: ${errorText(e)}`);
    });
  };

  const join = async (hostId: string) => {
    setError(null);
    playerRef.current?.leave();
    const session = new PlayerSession(linkTransport(), name.trim() || 'Player');
    playerRef.current = session;
    setPlayer(session);
    setPlayerState(playerView(session));
    try {
      await ClockblindLink.connect(hostId);
      session.join();
    } catch (e) {
      if (playerRef.current !== session) return;
      setError(`Connect failed: ${errorText(e)}`);
      leave();
    }
  };

  const leave = () => {
    playerRef.current?.leave();
    playerRef.current = null;
    setPlayer(null);
    setPlayerState(null);
    void ClockblindLink.disconnect();
  };

  const addFlash = useCallback(
    (flash: Flash) => setFlashes((previous) => [flash, ...previous].slice(0, MAX_FLASHES)),
    [],
  );
  const hostRound = hostState?.round ?? null;
  const playerRound = playerState?.round ?? null;
  const onHostFlash = useCallback(
    (lateMs: number) => addFlash({ role: 'host', roundId: hostRef.current?.round()?.roundId ?? 0, lateMs }),
    [addFlash],
  );
  const onPlayerFlash = useCallback(
    (lateMs: number) => {
      const session = playerRef.current;
      addFlash({ role: 'phone', roundId: session?.round?.roundId ?? 0, lateMs });
      // No time: the host closes the round at once and Fire is free again.
      session?.submit(null, null);
    },
    [addFlash],
  );

  const players = hostState?.players ?? [];
  const estimate = playerState?.estimate ?? null;

  return (
    <View style={styles.flex}>
      <Screen>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.headerRow}>
            <Text style={styles.title}>Stage sync check</Text>
            <Text style={styles.meta}>{platformName}</Text>
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Section styles={styles} title="Host">
            {host ? (
              <>
                {players.length === 0 ? <Text style={styles.caption}>No players yet.</Text> : null}
                {players.map((p) => (
                  <Stat
                    key={p.id}
                    label={p.name}
                    styles={styles}
                    value={`${p.connected ? p.status : 'away'} · sync ${p.syncOk ? 'ok' : 'weak'}`}
                  />
                ))}
                <Button
                  disabled={hostRound?.open ?? false}
                  label={hostRound?.open ? `Round ${hostRound.roundId} open…` : 'Fire'}
                  onPress={() => host.startRound(TARGET_MS, 'blind')}
                />
                <Text style={styles.caption}>
                  Fire needs every connected player synced ok. Go is 3 s after the press.
                </Text>
                <Button label="Stop hosting" onPress={stopHosting} variant="secondary" />
              </>
            ) : (
              <Button label="Host" onPress={startHosting} />
            )}
          </Section>

          <Section styles={styles} title="Join">
            {player && playerState ? (
              <>
                <Stat label="Name" styles={styles} value={playerState.name} />
                <Stat
                  label="State"
                  styles={styles}
                  value={`${playerState.state}${playerState.connected ? '' : ' (link down)'}`}
                />
                <Stat label="Offset (host − phone)" styles={styles} value={ms(estimate?.offsetMs, 3)} />
                <Stat label="Best RTT" styles={styles} value={ms(estimate?.bestRttMs, 2)} />
                <Stat label="Spread" styles={styles} value={ms(estimate?.spreadMs, 2)} />
                <Stat label="syncOk" styles={styles} value={String(playerState.syncOk)} />
                <View style={styles.buttonRow}>
                  <View style={styles.flex}>
                    <Button label="Re-sync" onPress={() => void player.sync()} variant="secondary" />
                  </View>
                  <View style={styles.flex}>
                    <Button label="Leave" onPress={leave} variant="secondary" />
                  </View>
                </View>
              </>
            ) : (
              <>
                <TextInput
                  onChangeText={setName}
                  placeholder="Your name"
                  placeholderTextColor={theme.muted}
                  style={styles.input}
                  value={name}
                />
                <Button label={browsing ? 'Stop looking' : 'Find hosts'} onPress={toggleBrowsing} variant="secondary" />
                {browsing && hosts.length === 0 ? <Text style={styles.caption}>Looking for hosts…</Text> : null}
                {hosts.map((h) => (
                  <Pressable
                    accessibilityRole="button"
                    key={h.hostId}
                    onPress={() => void join(h.hostId)}
                    style={styles.row}>
                    <Text style={styles.rowText}>{h.name}</Text>
                    <Text style={styles.link}>Join</Text>
                  </Pressable>
                ))}
              </>
            )}
          </Section>

          <Section styles={styles} title={`Last ${MAX_FLASHES} flashes (frame late by)`}>
            {flashes.length === 0 ? <Text style={styles.caption}>None yet.</Text> : null}
            {flashes.map((f, i) => (
              <Stat
                key={flashes.length - i}
                label={`Round ${f.roundId} · ${f.role}`}
                styles={styles}
                value={`+${f.lateMs.toFixed(1)} ms`}
              />
            ))}
          </Section>
        </ScrollView>
      </Screen>
      <SyncFlash goAt={hostRound?.goAtHostMs ?? null} onFlash={onHostFlash} />
      <SyncFlash goAt={playerRound?.goAtLocalMs ?? null} onFlash={onPlayerFlash} />
    </View>
  );
}

const ms = (value: number | undefined, digits: number) => (value === undefined ? '–' : `${value.toFixed(digits)} ms`);

function Section({ title, styles, children }: { title: string; styles: Styles; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.eyebrow}>{title}</Text>
      {children}
    </View>
  );
}

function Stat({ label, value, styles }: { label: string; value: string; styles: Styles }) {
  return (
    <View style={styles.statRow}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const makeStyles = (theme: Palette) =>
  StyleSheet.create({
    flex: { flex: 1 },
    content: { paddingHorizontal: 20, paddingBottom: 24, gap: 20 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { fontFamily: fonts.semibold, fontSize: 20, letterSpacing: -0.6, color: theme.text },
    meta: { fontFamily: fonts.mono, fontSize: 12, color: theme.muted },
    error: { fontFamily: fonts.regular, fontSize: 14, color: theme.text },
    section: { gap: 8 },
    eyebrow: {
      fontFamily: fonts.mono,
      fontSize: 12,
      letterSpacing: 1.4,
      textTransform: 'uppercase',
      color: theme.muted,
    },
    caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: theme.muted },
    input: {
      minHeight: 48,
      paddingHorizontal: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.lineStrong,
      fontFamily: fonts.regular,
      fontSize: 16,
      color: theme.text,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 44,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: theme.line,
    },
    rowText: { fontFamily: fonts.medium, fontSize: 15, color: theme.text },
    link: { fontFamily: fonts.medium, fontSize: 15, color: theme.accentText },
    buttonRow: { flexDirection: 'row', gap: 10 },
    statRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
    statLabel: { fontFamily: fonts.regular, fontSize: 14, color: theme.muted },
    statValue: {
      flexShrink: 1,
      textAlign: 'right',
      fontFamily: fonts.mono,
      fontSize: 14,
      fontVariant: ['tabular-nums'],
      color: theme.text,
    },
  });
