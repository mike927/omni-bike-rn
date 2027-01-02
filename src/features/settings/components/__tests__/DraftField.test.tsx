import { fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { DraftField } from '../DraftField';

describe('DraftField', () => {
  test('tells VoiceOver every time an entry is rejected', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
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
    expect(announce).toHaveBeenLastCalledWith('Enter a valid weight in kg.', { queue: true });

    await fireEvent.changeText(input, 'def');
    await fireEvent(input, 'blur');
    expect(announce).toHaveBeenCalledTimes(2);
  });

  test('accepts a saved value the rider did not change, even one the field would refuse now', async () => {
    const { getByLabelText, queryByText } = await render(
      <DraftField
        label="Height"
        value={1.8}
        invalidMessage="Enter a height from 50 to 260 cm."
        parse={() => null}
        onCommit={() => {}}
        inputProps={{ keyboardType: 'decimal-pad' }}
      />,
    );

    await fireEvent(getByLabelText('Height'), 'blur');

    expect(queryByText('Enter a height from 50 to 260 cm.')).toBeNull();
  });

  test('drops the error when the rider leaves an empty field again', async () => {
    const { getByLabelText, queryByText } = await render(
      <DraftField
        label="Weight"
        value={null}
        invalidMessage="Enter a valid weight in kg."
        parse={() => null}
        onCommit={() => {}}
        inputProps={{ keyboardType: 'decimal-pad' }}
      />,
    );
    const input = getByLabelText('Weight');
    await fireEvent.changeText(input, 'abc');
    await fireEvent(input, 'blur');
    expect(queryByText('Enter a valid weight in kg.')).toBeVisible();

    await fireEvent(input, 'blur');

    expect(queryByText('Enter a valid weight in kg.')).toBeNull();
  });
});
