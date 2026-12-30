/* global jest */
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
require('react-native-reanimated').setUpTests();

// Standalone screen tests render outside the app's LocaleProvider.
const { createTranslations } = require('./src/ui/localization');
require('react-i18next').setI18n(createTranslations('en'));

// Mock console.error to keep test output clean, unless we explicitly want to see it
const originalConsoleError = console.error;
console.error = (...args) => {
  const message = args[0];
  if (typeof message === 'string') {
    // Silence expected test errors
    const expectedErrors = [
      '[useDeviceConnection] Bike disconnect error:',
      '[ZiproRave] Failed to subscribe:',
      '[gearStorage] Failed to load saved gear:',
      '[TrainingSessionStore] Invalid transition',
      '[TrainingSessionStore] resume() is only valid from Paused',
      '[bleDeviceValidator] Bike validation error:',
      '[bleDeviceValidator] HR validation error:',
      '[useTrainingSessionPersistenceLifecycle] Failed to persist training session state:',
      '[stravaAuthService] Deauth request failed',
      '[StravaExportProvider] Failed to get access token:',
      '[StravaExportProvider] Upload request failed:',
      '[StravaExportProvider] Processing poll failed:',
    ];

    if (expectedErrors.some((err) => message.includes(err))) {
      return;
    }
  }

  originalConsoleError(...args);
};
