import { fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { DraftField } from '../DraftField';

describe('DraftField', () => {
  test('tells VoiceOver every time an entry is rejected', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const { getByLabelText } = await render(
      <DraftField
        label="Weight"
        value={75}
        invalidMessage="Enter a valid weight in kg."
        parse={() => null}
        onCommit={() => {}}
        inputProps={{ keyboardType: 'decimal-pad' }}
      />,
    );
    const input = getByLabelText('Weight');

    await fireEvent.changeText(input, 'abc');
    await fireEvent(input, 'blur');
    expect(announce).toHaveBeenLastCalledWith('Enter a valid weight in kg.');

    await fireEvent.changeText(input, 'def');
    await fireEvent(input, 'blur');
    expect(announce).toHaveBeenCalledTimes(2);
  });
});
