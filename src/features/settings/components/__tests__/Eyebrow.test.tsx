import { render } from '@testing-library/react-native';
import { Eyebrow } from '../Eyebrow';

it('Eyebrow renders its child text', async () => {
  const { getByText } = await render(<Eyebrow>Linked Strava bike</Eyebrow>);
  expect(getByText('Linked Strava bike')).toBeTruthy();
});
