import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { BottomTabNavigationOptions } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { Easing } from 'react-native';

import { GlassTabBar } from '../../src/ui/navigation/GlassTabBar';
import { useReduceMotion } from '../../src/ui/hooks/useReduceMotion';
import { noir, noirGlass } from '../../src/ui/theme';

const interpolateTabScene: NonNullable<BottomTabNavigationOptions['sceneStyleInterpolator']> = ({ current }) => {
  const inputRange = [-1, 0, 1];
  return {
    sceneStyle: {
      opacity: current.progress.interpolate({
        inputRange,
        outputRange: [0, 1, 0],
        extrapolate: 'clamp',
      }),
      transform: [
        {
          translateX: current.progress.interpolate({
            inputRange,
            outputRange: [-28, 0, 28],
            extrapolate: 'clamp',
          }),
        },
      ],
    },
  };
};

type TabIconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(active: TabIconName, inactive: TabIconName): NonNullable<BottomTabNavigationOptions['tabBarIcon']> {
  return function TabIcon({ focused, size }) {
    return (
      <Ionicons name={focused ? active : inactive} size={size} color={focused ? noirGlass.selection.ink : noir.ink2} />
    );
  };
}

export default function TabLayout() {
  const reduceMotion = useReduceMotion() ?? false;

  return (
    <Tabs
      tabBar={(props) => <GlassTabBar {...props} reduceMotion={reduceMotion} />}
      screenOptions={{
        headerShown: false,
        animation: reduceMotion ? 'none' : 'shift',
        sceneStyleInterpolator: interpolateTabScene,
        transitionSpec: {
          animation: 'timing',
          config: {
            duration: reduceMotion ? 0 : 250,
            easing: Easing.bezier(0.22, 0.8, 0.24, 1),
          },
        },
        sceneStyle: { backgroundColor: noir.bg },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: tabIcon('home', 'home-outline'),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
          tabBarIcon: tabIcon('time', 'time-outline'),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: tabIcon('settings', 'settings-outline'),
        }}
      />
    </Tabs>
  );
}
