import { StyleSheet, View } from 'react-native';

/** Small stroke icons drawn with Views, so no icon font or SVG library is needed. */

export function CloseIcon({ color, size = 18 }: { color: string; size?: number }) {
  const bar = { position: 'absolute' as const, width: size, height: 2, borderRadius: 1, backgroundColor: color };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[bar, { transform: [{ rotate: '45deg' }] }]} />
      <View style={[bar, { transform: [{ rotate: '-45deg' }] }]} />
    </View>
  );
}

export function ChevronIcon({ color, direction }: { color: string; direction: 'left' | 'right' }) {
  return (
    <View style={styles.chevronBox}>
      <View
        style={[
          styles.chevron,
          { borderColor: color, transform: [{ rotate: direction === 'right' ? '45deg' : '-135deg' }] },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  chevronBox: { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  chevron: { width: 9, height: 9, borderTopWidth: 2, borderRightWidth: 2 },
});
