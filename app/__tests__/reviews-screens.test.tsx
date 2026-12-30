// The review screens (boards 8.10 to 8.13) on the seeded world: the main button follows who may
// review, overall stars are required to post, and Report sent offers to hide the writer once.
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ReportSentView } from '../src/components/cafe/ReportViews';
import { ReviewsView, writeButton } from '../src/components/cafe/ReviewsView';
import { WriteReviewView } from '../src/components/cafe/WriteReviewView';
import { cafePageOf } from '../src/data/sim/read';
import { cafeReviewsFrom, reviewDraftFrom } from '../src/data/sim/reviews';
import { boardView, BOARD_START } from '../testing/world';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const view = boardView();
const page = cafePageOf(view, 'grove-coffee')!;
const NO_VISIT = { kind: 'noVisit', needs: 'scan', lastVisitAt: null } as const;
const openOn = (visitedAt: string) =>
  ({ kind: 'open', visitedAt, checkedIn: false, terms: null }) as const;

describe('8.10 the main button', () => {
  test('follows who may review', () => {
    expect(writeButton(NO_VISIT, false, true)).toEqual({
      label: 'Get a punch here first',
      disabled: true,
    });
    // Without a punch card a check-in is enough.
    // Without a punch card nobody can review yet: a check-in there comes with piece 3a.
    expect(writeButton(NO_VISIT, false, false)).toBeNull();
    expect(writeButton({ kind: 'signedOut' }, false, false)).toBeNull();
    expect(writeButton({ kind: 'staff' }, false, true)?.disabled).toBe(true);
    expect(writeButton(openOn(''), false, true)?.label).toBe('Write a review');
    expect(writeButton(openOn(''), true, true)?.label).toBe('Edit your review');
    expect(writeButton({ kind: 'signedOut' }, false, true)?.signIn).toBe(true);
  });

  test('Ayesha, 52 days since Grove, sees it locked, and Report under others', async () => {
    const data = cafeReviewsFrom(page, view.world, 'ayesha', BOARD_START, 'recent');
    const onReport = jest.fn();
    await render(
      <ReviewsView
        data={data}
        sort="recent"
        onSort={() => {}}
        onBack={() => {}}
        onWrite={() => {}}
        onReport={onReport}
        onSignIn={() => {}}
      />,
    );
    expect(screen.getByText('Get a punch here first')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Report the review by Zainab Qureshi'));
    expect(onReport).toHaveBeenCalledWith('rv-grove-coffee-1');
  });
});

describe('a café without a punch card, where a check-in is enough', () => {
  const fernhouse = cafePageOf(view, 'fernhouse')!;

  test('says "Checked in" on each review, and has no button for what nobody can do yet', async () => {
    const data = cafeReviewsFrom(fernhouse, view.world, 'ayesha', BOARD_START, 'recent');
    await render(
      <ReviewsView
        data={data}
        sort="recent"
        onSort={() => {}}
        onBack={() => {}}
        onWrite={() => {}}
        onReport={() => {}}
        onSignIn={() => {}}
      />,
    );
    expect(screen.getByText('Only people who checked in here can review.')).toBeOnTheScreen();
    expect(screen.queryByTestId('reviews-write')).toBeNull();
    expect(screen.getAllByText(/^Checked in · \d{1,2} [A-Z][a-z]{2}$/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/verified visit|punch/i)).toBeNull();
  });

  test.each([
    [NO_VISIT, 'Reviews are not open here yet'],
    [openOn('2026-12-24T12:00:00Z'), 'Checked in on 24 Dec'],
  ])('writes for %j', async (access, text) => {
    const draft = reviewDraftFrom(fernhouse, view.world, 'ayesha', BOARD_START);
    await render(
      <WriteReviewView draft={{ ...draft, access }} onClose={() => {}} onPost={() => {}} />,
    );
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(screen.queryByText(/verified visit|punch/i)).toBeNull();
  });
});

describe('8.11 write a review', () => {
  test('posts only with overall stars', async () => {
    const draft = reviewDraftFrom(page, view.world, 'ayesha', BOARD_START);
    const onPost = jest.fn();
    await render(
      <WriteReviewView
        draft={{ ...draft, access: openOn(new Date().toISOString()) }}
        onClose={() => {}}
        onPost={onPost}
      />,
    );
    await fireEvent.press(screen.getByTestId('review-post'));
    expect(onPost).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Overall, 4 of 5'));
    expect(screen.getByText('4 of 5 · Very good')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('review-post'));
    expect(onPost).toHaveBeenCalledWith({ stars: 4, parts: {}, tags: [], text: '' });
  });

  test('asks before leaving with changes', async () => {
    const draft = reviewDraftFrom(page, view.world, 'ayesha', BOARD_START);
    const onClose = jest.fn();
    await render(
      <WriteReviewView
        draft={{ ...draft, access: openOn(new Date().toISOString()) }}
        onClose={onClose}
        onPost={() => {}}
      />,
    );
    await fireEvent.press(screen.getByLabelText('Overall, 2 of 5'));
    await fireEvent.press(screen.getByTestId('write-close'));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('Leave without posting?')).toBeOnTheScreen();
  });
});

describe('8.13 report sent', () => {
  test('offers to hide the writer until it is done', async () => {
    const onHide = jest.fn();
    const shown = await render(
      <ReportSentView author="Hira Javed" hidden={false} onBack={() => {}} onHide={onHide} />,
    );
    await fireEvent.press(screen.getByText('Hide everything from Hira Javed'));
    expect(onHide).toHaveBeenCalled();
    await shown.rerender(
      <ReportSentView author="Hira Javed" hidden onBack={() => {}} onHide={onHide} />,
    );
    expect(screen.queryByText('Hide everything from Hira Javed')).toBeNull();
  });
});
