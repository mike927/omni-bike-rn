import { View, type ViewProps } from 'react-native';

type IconProps = {
  name?: string;
  size?: number;
  color?: string;
  accessibilityLabel?: string;
  accessibilityRole?: ViewProps['accessibilityRole'];
  style?: ViewProps['style'];
  testID?: string;
};

function createIconMock() {
  return function IconMock(props: IconProps) {
    return (
      <View
        accessible
        accessibilityLabel={props.accessibilityLabel}
        accessibilityRole={props.accessibilityRole}
        style={props.style}
        testID={props.testID}
      />
    );
  };
}

export const FontAwesome5 = createIconMock();
export const Ionicons = createIconMock();
