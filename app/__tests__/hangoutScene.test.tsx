import { render, screen } from '@testing-library/react-native';

import { HangoutScene, sceneGround } from '../src/components/hangouts/now/HangoutScene';

const cafe = { id: 'c1', name: 'Fernhouse' };
const drawn = { includeHiddenElements: true } as const;

describe('the scene of a hangout', () => {
  it('has the café with the bubble of the person at its door', async () => {
    await render(<HangoutScene cafe={cafe} people={[{ name: null, look: 'here' }]} />);
    expect(screen.getByTestId('ground-light', drawn)).toBeTruthy();
    expect(screen.getByText('You', drawn)).toBeTruthy();
    // The words of the screen say it: nothing here is read out.
    expect(screen.queryByText('You')).toBeNull();
  });

  it('has somebody who asks, by their letter, beside the person', async () => {
    await render(
      <HangoutScene
        cafe={cafe}
        people={[
          { name: null, look: 'here' },
          { name: 'Hira', look: 'asking' },
        ]}
      />,
    );
    expect(screen.getByTestId('hangout-scene-here', drawn)).toBeTruthy();
    expect(screen.getByTestId('hangout-scene-asking', drawn)).toBeTruthy();
    expect(screen.getByText('H', drawn)).toBeTruthy();
  });

  it('has no café where the person may not know it', async () => {
    await render(<HangoutScene cafe={null} people={[{ name: 'Ayesha', look: 'here' }]} />);
    expect(screen.queryByTestId('ground-light', drawn)).toBeNull();
    expect(screen.getByText('A', drawn)).toBeTruthy();
  });

  it('stands lower on a wider screen', () => {
    expect(sceneGround(390)).toBe(372);
    expect(sceneGround(360)).toBe(343);
  });
});
