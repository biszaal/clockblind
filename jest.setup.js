// In-memory AsyncStorage for unit tests (src/storage).
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Analytics tests assert on this constructor. The app stubs itself when no key is set.
jest.mock('posthog-react-native', () => ({
  PostHog: jest.fn().mockImplementation(() => ({
    capture: jest.fn(),
  })),
}));
