import { render } from '@testing-library/react-native';
import { SectionLabel } from '../SectionLabel';

it('SectionLabel renders its title', async () => {
  const { getByText } = await render(<SectionLabel title="Integrations" />);
  expect(getByText('Integrations')).toBeTruthy();
});
