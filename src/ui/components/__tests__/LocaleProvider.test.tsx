import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LocaleProvider } from '../LocaleProvider';
import { ActionButton } from '../ActionButton';

function Counter() {
  const { t } = useTranslation();
  const [count, setCount] = useState(1);
  return <ActionButton label={t('home.rides', { count })} onPress={() => setCount(count + 1)} />;
}

describe('LocaleProvider', () => {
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
