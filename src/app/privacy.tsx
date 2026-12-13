import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { useTheme, type Palette } from '@/ui/theme';
import { useType } from '@/ui/type';

/** In-app copy of the privacy note, used only if PRIVACY_POLICY_URL is empty. The public page is site/privacy/. */
export default function PrivacyScreen() {
  const theme = useTheme();
  const styles = makeStyles(theme, useType());

  return (
    <Screen>
      <ScreenHeader onBack={() => router.back()} title="Privacy" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.body}>
          Clockblind has no account and no ads. Nothing you do here is sold, and there is no online leaderboard.
        </Text>
        <Text style={styles.heading}>On this phone</Text>
        <Text style={styles.body}>
          Solo bests, the last 50 attempts, daily results, your streak and settings stay on this phone. Reset my stats
          deletes the scores. It leaves settings as they are.
        </Text>
        <Text style={styles.heading}>Party names</Text>
        <Text style={styles.body}>
          Names you type for a party stay in memory until you leave that party. They are not saved and they are not
          sent with analytics. They appear on a shared picture, or in the plain-text share, only if you choose to share.
        </Text>
        <Text style={styles.heading}>Analytics</Text>
        <Text style={styles.body}>
          A store build can send anonymous events to PostHog: that you opened the app, the mode and clock setting of a
          round, a coarse result band (not the exact time), a void reason, how many people were in a party, whether a
          daily counted, that you shared a result (a picture or plain text), and changes to haptics, high contrast or
          filming mode. Filming mode does not use the camera or the microphone. Session replay and automatic capture
          are off. If this build has no PostHog key, none of that is sent.
        </Text>
        <Text style={styles.heading}>The daily</Text>
        <Text style={styles.body}>
          The daily target comes from the UTC date on this phone. Changing the date changes the target. That is not
          checked online.
        </Text>
      </ScrollView>
    </Screen>
  );
}

const makeStyles = (theme: Palette, text: ReturnType<typeof useType>) =>
  StyleSheet.create({
    content: { paddingTop: 28, paddingBottom: 24, gap: 12 },
    heading: { ...text.heading, color: theme.text, marginTop: 12 },
    body: { ...text.body, color: theme.muted },
  });
