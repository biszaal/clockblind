import * as Device from 'expo-device';
import { Redirect } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
} from 'react-native';

import { estimateOffset, sampleOffset, SYNC_SAMPLES, syncIsGood, type SyncSample } from '@/stage/clockSync';
import { decodeToHost, decodeToPlayer, encode } from '@/stage/protocol';
import { Button } from '@/ui/Button';
import { fonts } from '@/ui/fonts';
import { Screen } from '@/ui/Screen';
import { useTheme, type Palette } from '@/ui/theme';

import ClockblindLink, { HOST_PEER_ID } from '../../modules/clockblind-link';

// Dev-only check of the Stage link module: discovery, connect, ping and the
// clock base. Open with clockblind://stage-link-test in a development build.
export default function StageLinkTest() {
  if (!__DEV__) {
    return <Redirect href="/" />;
  }
  return <LinkTestScreen />;
}

const PING_TIMEOUT_MS = 1000;
const PING_GAP_MS = 30;
const CLOCK_SAMPLES = 50;
const MAX_LOG = 40;

const platformName = `${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${Platform.Version}`;

type Host = { hostId: string; name: string };
type ClockCheck = { mean: number; min: number; max: number };
type Styles = ReturnType<typeof makeStyles>;

function LinkTestScreen() {
  const theme = useTheme();
  const styles = makeStyles(theme);

  const [name, setName] = useState(Device.deviceName ?? 'Clockblind');
  const [hosting, setHosting] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [hosts, setHosts] = useState<Host[]>([]);
  const [peers, setPeers] = useState<string[]>([]);
  const [samples, setSamples] = useState<SyncSample[]>([]);
  const [pinging, setPinging] = useState(false);
  const [clockChecks, setClockChecks] = useState<ClockCheck[]>([]);
  const [touchDelay, setTouchDelay] = useState<number | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const pendingPongs = useRef(new Map<number, (sample: SyncSample) => void>());

  const addLog = (line: string) => setLog((previous) => [line, ...previous].slice(0, MAX_LOG));

  useEffect(() => {
    const subs = [
      ClockblindLink.addListener('hostFound', (e) => {
        setHosts((previous) => [...previous.filter((h) => h.hostId !== e.hostId), e]);
        addLog(`hostFound ${e.name}`);
      }),
      ClockblindLink.addListener('hostLost', (e) => {
        setHosts((previous) => previous.filter((h) => h.hostId !== e.hostId));
        addLog(`hostLost ${e.hostId}`);
      }),
      ClockblindLink.addListener('peerConnected', (e) => {
        setPeers((previous) => [...previous.filter((p) => p !== e.peerId), e.peerId]);
        addLog(`peerConnected ${e.peerId}`);
      }),
      ClockblindLink.addListener('peerDisconnected', (e) => {
        setPeers((previous) => previous.filter((p) => p !== e.peerId));
        addLog(`peerDisconnected ${e.peerId}`);
      }),
      ClockblindLink.addListener('message', ({ peerId, data, receivedAt }) => {
        if (peerId === HOST_PEER_ID) {
          const msg = decodeToPlayer(data);
          if (msg?.t === 'pong') {
            pendingPongs.current.get(msg.t0)?.({ t0: msg.t0, t1: msg.t1, t3: msg.t3, t2: receivedAt });
            return;
          }
        } else {
          // Acting as host: answer pings straight away, stamped on arrival.
          const msg = decodeToHost(data);
          if (msg?.t === 'ping') {
            ClockblindLink.send(peerId, encode({ t: 'pong', t0: msg.t0, t1: receivedAt, t3: ClockblindLink.now() }));
            return;
          }
        }
        addLog(`message ${peerId}: ${data}`);
      }),
    ];
    return () => {
      subs.forEach((sub) => sub.remove());
      void ClockblindLink.disconnect();
      void ClockblindLink.stopBrowsing();
      void ClockblindLink.stopHosting();
    };
  }, []);

  const run = (label: string, action: () => Promise<void>, after?: () => void) => {
    action()
      .then(() => {
        addLog(`${label} ok`);
        after?.();
      })
      .catch((error: unknown) => addLog(`${label} failed: ${error instanceof Error ? error.message : String(error)}`));
  };

  const toggleHosting = () => {
    if (hosting) {
      run('stopHosting', () => ClockblindLink.stopHosting(), () => setHosting(false));
    } else {
      run('startHosting', () => ClockblindLink.startHosting(name.trim() || 'Clockblind'), () => setHosting(true));
    }
  };

  const toggleBrowsing = () => {
    if (browsing) {
      run('stopBrowsing', () => ClockblindLink.stopBrowsing(), () => setBrowsing(false));
    } else {
      setHosts([]);
      run('startBrowsing', () => ClockblindLink.startBrowsing(), () => setBrowsing(true));
    }
  };

  const pingOnce = () =>
    new Promise<SyncSample | null>((resolve) => {
      const t0 = ClockblindLink.now();
      const timer = setTimeout(() => {
        pendingPongs.current.delete(t0);
        resolve(null);
      }, PING_TIMEOUT_MS);
      pendingPongs.current.set(t0, (sample) => {
        clearTimeout(timer);
        pendingPongs.current.delete(t0);
        resolve(sample);
      });
      ClockblindLink.send(HOST_PEER_ID, encode({ t: 'ping', t0 }));
    });

  const pingAll = async () => {
    setPinging(true);
    setSamples([]);
    const collected: SyncSample[] = [];
    let lost = 0;
    for (let i = 0; i < SYNC_SAMPLES; i++) {
      const sample = await pingOnce();
      if (sample) {
        collected.push(sample);
        setSamples([...collected]);
      } else {
        lost += 1;
      }
      await new Promise((resolve) => setTimeout(resolve, PING_GAP_MS));
    }
    if (lost > 0) {
      addLog(`ping: ${lost} of ${SYNC_SAMPLES} timed out`);
    }
    setPinging(false);
  };

  const clockCheck = () => {
    const diffs: number[] = [];
    for (let i = 0; i < CLOCK_SAMPLES; i++) {
      diffs.push(ClockblindLink.now() - performance.now());
    }
    const check = {
      mean: diffs.reduce((sum, d) => sum + d, 0) / diffs.length,
      min: Math.min(...diffs),
      max: Math.max(...diffs),
    };
    setClockChecks((previous) => [check, ...previous].slice(0, 10));
  };

  const onTouchPad = (event: GestureResponderEvent) => {
    // now() at handler entry minus the touch timestamp: the touch-to-JS delay,
    // only small and positive if the two clocks share a base.
    setTouchDelay(ClockblindLink.now() - event.nativeEvent.timestamp);
  };

  const estimate = estimateOffset(samples);
  const connectedToHost = peers.includes(HOST_PEER_ID);
  const checkMeans = clockChecks.map((c) => c.mean);
  const drift = clockChecks.length > 1 ? Math.max(...checkMeans) - Math.min(...checkMeans) : null;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          <Text style={styles.title}>Stage link test</Text>
          <Text style={styles.meta}>{platformName}</Text>
        </View>

        <Section styles={styles} title="Clock">
          <Button label="Clock check" onPress={clockCheck} variant="secondary" />
          {clockChecks.length > 0 ? (
            <>
              <Stat
                label="now() − performance.now()"
                styles={styles}
                value={`${clockChecks[0].mean.toFixed(3)} ms (${clockChecks[0].min.toFixed(3)} to ${clockChecks[0].max.toFixed(3)})`}
              />
              <Stat
                label={`Drift over ${clockChecks.length} checks`}
                styles={styles}
                value={drift === null ? 'press again later' : `${drift.toFixed(3)} ms`}
              />
            </>
          ) : null}
          <Pressable accessibilityRole="button" onPressIn={onTouchPad} style={styles.touchPad}>
            <Text style={styles.caption}>
              {touchDelay === null
                ? 'Tap here: now() at handler minus the touch timestamp'
                : `Touch to handler: ${touchDelay.toFixed(1)} ms`}
            </Text>
          </Pressable>
        </Section>

        <Section styles={styles} title="Host">
          <TextInput
            editable={!hosting}
            onChangeText={setName}
            placeholder="Display name"
            placeholderTextColor={theme.muted}
            style={styles.input}
            value={name}
          />
          <Button label={hosting ? 'Stop hosting' : 'Host'} onPress={toggleHosting} />
        </Section>

        <Section styles={styles} title="Join">
          <Button label={browsing ? 'Stop browsing' : 'Browse'} onPress={toggleBrowsing} variant="secondary" />
          {hosts.length === 0 ? <Text style={styles.caption}>{browsing ? 'Looking for hosts…' : 'No hosts.'}</Text> : null}
          {hosts.map((host) => (
            <Pressable
              accessibilityRole="button"
              key={host.hostId}
              onPress={() => run(`connect ${host.name}`, () => ClockblindLink.connect(host.hostId))}
              style={styles.row}>
              <Text style={styles.rowText}>{host.name}</Text>
              <Text style={styles.link}>Connect</Text>
            </Pressable>
          ))}
        </Section>

        <Section styles={styles} title="Peers">
          {peers.length === 0 ? <Text style={styles.caption}>None connected.</Text> : null}
          {peers.map((peerId) => (
            <View key={peerId} style={styles.row}>
              <Text style={styles.rowText}>{peerId}</Text>
            </View>
          ))}
          {connectedToHost ? (
            <View style={styles.buttonRow}>
              <View style={styles.flex}>
                <Button
                  disabled={pinging}
                  label={pinging ? 'Pinging…' : `Ping ×${SYNC_SAMPLES}`}
                  onPress={() => void pingAll()}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  label="Disconnect"
                  onPress={() => run('disconnect', () => ClockblindLink.disconnect())}
                  variant="secondary"
                />
              </View>
            </View>
          ) : null}
        </Section>

        {samples.length > 0 ? (
          <Section styles={styles} title="Sync">
            <Stat
              label="Offset (host − phone)"
              styles={styles}
              value={estimate ? `${estimate.offsetMs.toFixed(2)} ms` : 'need more samples'}
            />
            <Stat label="Best RTT" styles={styles} value={estimate ? `${estimate.bestRttMs.toFixed(2)} ms` : '–'} />
            <Stat label="Spread" styles={styles} value={estimate ? `${estimate.spreadMs.toFixed(2)} ms` : '–'} />
            <Stat
              label="syncIsGood"
              styles={styles}
              value={estimate ? String(syncIsGood(estimate)) : '–'}
            />
            <Text style={styles.mono}>
              {samples.map((s, i) => `#${i + 1} rtt ${sampleOffset(s).rttMs.toFixed(2)} ms`).join('\n')}
            </Text>
          </Section>
        ) : null}

        <Section styles={styles} title="Log">
          <Text style={styles.mono}>{log.join('\n') || '–'}</Text>
        </Section>
      </ScrollView>
    </Screen>
  );
}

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
    content: { paddingHorizontal: 20, paddingBottom: 24, gap: 20 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { fontFamily: fonts.semibold, fontSize: 20, letterSpacing: -0.6, color: theme.text },
    meta: { fontFamily: fonts.mono, fontSize: 12, color: theme.muted },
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
    touchPad: {
      minHeight: 64,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 12,
      backgroundColor: theme.surface,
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
    flex: { flex: 1 },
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
    mono: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: theme.text },
  });
