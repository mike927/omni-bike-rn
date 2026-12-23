import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getMainTabBarBottom, getMainTabBarHeight } from '../navigation/tabBarLayout';

export function useMainTabBottomPadding(): number {
  const { bottom } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  return getMainTabBarHeight(fontScale) + getMainTabBarBottom(bottom) + 12;
}
