import { Platform } from 'react-native';
import { useAppPreferencesStore } from '../../../../store/appPreferencesStore';
import Storage from 'expo-sqlite/kv-store';
import { LanguageSelector } from '../LanguageSelector';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LocaleProvider } from '../LocaleProvider';
import { ActionButton } from '../../../../ui/components/ActionButton';

function Counter() {
  const { t } = useTranslation();
  const [count, setCount] = useState(1);
  return <ActionButton label={t('home.rides', { count })} onPress={() => setCount(count + 1)} />;
}

describe('LocaleProvider', () => {
  beforeEach(() => {
    useAppPreferencesStore.setState({ sessionLanguage: null });
  });
  test('opens and closes the language list when TalkBack sends its advertised actions', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await render(
        <LocaleProvider preferences={['pl']}>
          <LanguageSelector />
        </LocaleProvider>,
      );
      const trigger = screen.getByRole('button', { name: 'Język aplikacji' });
      expect(trigger.props.accessibilityActions).toEqual([{ name: 'expand' }]);
      await fireEvent(trigger, 'accessibilityAction', { nativeEvent: { actionName: 'expand' } });
      expect(screen.getByRole('radio', { name: 'Polish', checked: true })).toBeTruthy();
      expect(trigger.props.accessibilityActions).toEqual([{ name: 'collapse' }]);
      await fireEvent(trigger, 'accessibilityAction', { nativeEvent: { actionName: 'collapse' } });
      expect(screen.queryByRole('radio')).toBeNull();
    } finally {
      platform.restore();
    }
  });

  test('uses the system language when a saved language is no longer available', async () => {
    jest.mocked(Storage.getItemSync).mockReturnValueOnce('de');
    await render(
      <LocaleProvider preferences={['pl-PL']}>
        <Counter />
      </LocaleProvider>,
    );
    expect(screen.getByText('1 przejazd')).toBeTruthy();
  });

  test('keeps the language selected for this session when saving fails', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(Storage.setItemSync).mockImplementationOnce(() => {
      throw new Error('disk full');
    });
    try {
      const view = await render(
        <LocaleProvider preferences={['en']}>
          <LanguageSelector />
          <Counter />
        </LocaleProvider>,
      );
      await fireEvent.press(screen.getByText('1 ride'));
      await fireEvent.press(screen.getByRole('button', { name: 'App language' }));
      await fireEvent.press(screen.getByRole('radio', { name: 'Polish' }));
      expect(screen.getByText('2 przejazdy')).toBeTruthy();
      await view.unmount();
      await render(
        <LocaleProvider preferences={['en']}>
          <Counter />
        </LocaleProvider>,
      );
      expect(screen.getByText('1 przejazd')).toBeTruthy();
    } finally {
      error.mockRestore();
    }
  });

  test('updates text without losing screen state when the preferred language changes', async () => {
    const view = await render(
      <LocaleProvider preferences={['pl-PL']}>
        <Counter />
      </LocaleProvider>,
    );
    await fireEvent.press(screen.getByText('1 przejazd'));
    expect(screen.getByText('2 przejazdy')).toBeTruthy();
    await view.rerender(
      <LocaleProvider preferences={['en-US']}>
        <Counter />
      </LocaleProvider>,
    );
    expect(screen.getByText('2 rides')).toBeTruthy();
  });
});
