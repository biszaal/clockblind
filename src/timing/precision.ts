// Touch timestamps are fractional on iOS (seconds x 1000), so a true 10 s gap
// can subtract to 9999.999999999884. Every truncation nudges by far less than
// any real touch resolution first, so float noise never costs a ms or a hundredth.
export const FLOAT_NOISE_MS = 1e-6;
