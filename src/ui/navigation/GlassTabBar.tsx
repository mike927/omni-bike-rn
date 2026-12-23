import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { PlatformPressable, useLinkBuilder } from 'expo-router/react-navigation';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, I18nManager, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../components/Text';

import { GlassBackground } from '../components/GlassBackground';
import { noir, noirGlass, noirLayout } from '../theme';
import { getMainTabBarBottom, getMainTabBarHeight } from './tabBarLayout';

const BAR_PADDING = 4;
const SELECTION_DURATION = 310;

interface GlassTabBarProps extends BottomTabBarProps {
  readonly reduceMotion: boolean;
}

export function GlassTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
  reduceMotion,
}: Readonly<GlassTabBarProps>) {
  const { buildHref } = useLinkBuilder();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const position = useRef(new Animated.Value(state.index)).current;
  const itemWidth = Math.max(0, width - 2 * BAR_PADDING) / state.routes.length;
  const direction = I18nManager.isRTL ? -1 : 1;

  useEffect(() => {
    if (reduceMotion) {
      position.setValue(state.index);
      return;
    }

    const slide = Animated.timing(position, {
      toValue: state.index,
      duration: SELECTION_DURATION,
      easing: Easing.bezier(0.22, 0.8, 0.24, 1),
      useNativeDriver: Platform.OS !== 'web',
    });
    slide.start();
    return () => slide.stop();
  }, [position, reduceMotion, state.index]);

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.dock,
        {
          bottom: getMainTabBarBottom(insets.bottom),
          paddingHorizontal: Math.max(insets.left, insets.right) + 16,
        },
      ]}>
      <View
        role="tablist"
        accessibilityLabel="Main navigation"
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={[styles.bar, { minHeight: getMainTabBarHeight(fontScale) }]}>
        <GlassBackground />
        {itemWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.selection,
              {
                width: itemWidth,
                transform: [
                  {
                    translateX: Animated.multiply(position, direction * itemWidth),
                  },
                ],
              },
            ]}
          />
        )}
        {state.routes.map((route, index) => {
          const options = descriptors[route.key]?.options;
          if (!options) {
            return null;
          }
          const focused = state.index === index;
          const label = options.title ?? route.name;
          const color = focused ? noirGlass.selection.ink : noir.ink2;

          return (
            <PlatformPressable
              key={route.key}
              href={buildHref(route.name, route.params)}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              onPress={() => {
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              }}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              style={styles.tab}>
              {options.tabBarIcon?.({ color, focused, size: 20 })}
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label, { color }]}>
                {label}
              </Text>
            </PlatformPressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 1,
    alignItems: 'center',
  },
  bar: {
    width: '100%',
    maxWidth: 310,
    padding: BAR_PADDING,
    flexDirection: 'row',
  },
  tab: {
    flex: 1,
    minHeight: noirLayout.controlSize,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  label: { fontSize: 11, fontWeight: '700' },
  selection: {
    position: 'absolute',
    start: BAR_PADDING,
    top: BAR_PADDING,
    bottom: BAR_PADDING,
    borderRadius: noirLayout.pillRadius,
    backgroundColor: noirGlass.selection.fill,
    borderColor: noirGlass.selection.border,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
