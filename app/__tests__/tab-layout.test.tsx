import { fireEvent, render, screen } from '@testing-library/react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { Tabs } from 'expo-router';
import type * as React from 'react';

import TabLayout from '../(tabs)/_layout';

const mockRoutes = [
  { key: 'home-key', name: 'index' },
  { key: 'history-key', name: 'history' },
  { key: 'settings-key', name: 'settings' },
];
const mockEmit = jest.fn().mockReturnValue({ defaultPrevented: false });
const mockNavigateToTab = jest.fn();

jest.mock('expo-router', () => ({
  Tabs: Object.assign(
    ({ tabBar, children }: React.ComponentProps<typeof Tabs>) => {
      const routeScreens = jest.requireActual<typeof React>('react').Children.toArray(children);
      const descriptors = Object.fromEntries(
        mockRoutes.map((route, index) => {
          const routeScreen = routeScreens[index] as React.ReactElement<{
            options: object;
          }>;
          return [route.key, { options: routeScreen.props.options }];
        }),
      ) as BottomTabBarProps['descriptors'];
      return tabBar?.({
        state: { index: 0, routes: mockRoutes },
        descriptors,
        emitter: { emit: mockEmit },
        navigateToTab: mockNavigateToTab,
        insets: { top: 0, bottom: 34, left: 0, right: 0 },
      });
    },
    { Screen: () => null },
  ),
}));

jest.mock('expo-router/react-navigation', () => ({
  PlatformPressable: jest.requireActual('react-native').Pressable,
  useLinkBuilder: () => ({ buildHref: (name: string) => '/' + name }),
}));

describe('TabLayout', () => {
  it('exposes all three destinations and honors a prevented tab press', async () => {
    await render(<TabLayout />);

    expect(screen.getByLabelText('Main navigation')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Home', selected: true })).toBeTruthy();

    await fireEvent.press(screen.getByRole('tab', { name: 'History' }));
    expect(mockEmit).toHaveBeenCalledWith({
      type: 'tabPress',
      target: 'history-key',
      canPreventDefault: true,
    });
    expect(mockNavigateToTab).toHaveBeenCalledWith('history-key');

    mockEmit.mockReturnValueOnce({ defaultPrevented: true });
    await fireEvent.press(screen.getByRole('tab', { name: 'Settings' }));
    expect(mockNavigateToTab).not.toHaveBeenCalledWith('settings-key');
  });
});
