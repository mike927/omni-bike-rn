import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Text, TextInput } from '../Text';

describe('Text', () => {
  it("renders in the app's typeface, with the caller's style on top", async () => {
    const { getByText } = await render(<Text style={{ fontSize: 20, fontWeight: '800' }}>248</Text>);

    expect(StyleSheet.flatten(getByText('248').props.style)).toEqual({
      fontFamily: 'Manrope',
      fontSize: 20,
      fontWeight: '800',
    });
  });

  it('lets a caller override the family where a screen truly needs another', async () => {
    const { getByText } = await render(<Text style={{ fontFamily: 'Menlo' }}>code</Text>);

    expect(StyleSheet.flatten(getByText('code').props.style).fontFamily).toBe('Menlo');
  });
});

describe('TextInput', () => {
  it("types in the app's typeface", async () => {
    const { getByPlaceholderText } = await render(<TextInput placeholder="Weight" style={{ fontSize: 17 }} />);

    expect(StyleSheet.flatten(getByPlaceholderText('Weight').props.style)).toEqual({
      fontFamily: 'Manrope',
      fontSize: 17,
    });
  });
});
