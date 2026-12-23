import { render } from '@testing-library/react-native';
import { Eyebrow } from '../Eyebrow';

describe('Eyebrow', () => {
  test('shows its text', async () => {
    const { getByText } = await render(<Eyebrow>Linked Strava bike</Eyebrow>);
    expect(getByText('Linked Strava bike')).toBeTruthy();
  });
});
