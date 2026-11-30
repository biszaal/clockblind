import { View } from 'react-native';

type Props = { size: number; color: string; accent: string; ground: string };

/**
 * The Blindfold-dial mark (docs/brand/clockblind-icon.svg) drawn with Views,
 * so it renders crisply anywhere, including the share card, without an SVG library.
 * Geometry is in the same 100-unit space as the SVG master.
 */
export function Mark({ size, color, accent, ground }: Props) {
  const u = size / 100;
  const box = (left: number, top: number, width: number, height: number) => ({
    position: 'absolute' as const,
    left: left * u,
    top: top * u,
    width: width * u,
    height: height * u,
  });
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <View style={[box(43, 10, 14, 6), { borderRadius: 2 * u, backgroundColor: color }]} />
      <View style={[box(47.5, 15, 5, 10), { backgroundColor: color }]} />
      <View style={[box(19.5, 24.5, 61, 61), { borderRadius: 30.5 * u, borderWidth: 5 * u, borderColor: color }]} />
      <View style={[box(47.5, 32.5, 5, 27), { borderRadius: 2.5 * u, backgroundColor: color }]} />
      {/* The gap around the band, then the band itself, both rotated −8° about their centre (50, 59.5). */}
      <View style={[box(9, 50, 82, 19), { borderRadius: 4 * u, backgroundColor: ground, transform: [{ rotate: '-8deg' }] }]} />
      <View style={[box(12, 53, 76, 13), { borderRadius: 3 * u, backgroundColor: accent, transform: [{ rotate: '-8deg' }] }]} />
    </View>
  );
}
