// The review screens (boards 8.10 to 8.13) on the seeded world: the main button follows who may
// review, overall stars are required to post, and Report sent offers to hide the writer once.
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ReportSentView } from '../src/components/cafe/ReportViews';
import { ReviewsView } from '../src/components/cafe/ReviewsView';
import { WriteReviewView } from '../src/components/cafe/WriteReviewView';
import { cafePageOf } from '../src/data/sim/read';
import { cafeReviewsFrom, reviewDraftFrom } from '../src/data/sim/reviews';
import { lockedTitle, lockedWhy, reviewButton } from '../src/lib/mayReview';
import { boardView, BOARD_START } from '../testing/world';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const view = boardView();
const page = cafePageOf(view, 'grove-coffee')!;
const NO_VISIT = { kind: 'noVisit', needs: 'scan', lastVisitAt: null } as const;
const NO_CHECK_IN = { kind: 'noVisit', needs: 'checkIn', lastVisitAt: null } as const;
const openOn = (visitedAt: string) =>
  ({ kind: 'open', visitedAt, checkedIn: false, terms: null }) as const;

describe('8.10 the main button', () => {
  test('follows who may review', () => {
    expect(reviewButton(NO_VISIT, false)).toEqual({
      label: 'Get a punch here first',
      disabled: true,
    });
    expect(reviewButton({ kind: 'staff' }, false).disabled).toBe(true);
    expect(reviewButton(openOn(''), false).label).toBe('Write a review');
    expect(reviewButton(openOn(''), true).label).toBe('Edit your review');
    expect(reviewButton({ kind: 'signedOut' }, false).signIn).toBe(true);
  });

  test.each([
    ['scan', null, 'Get a punch here first', /^Only people with a verified visit/],
    [
      'scan',
      '2026-11-02T09:00:00Z',
      'Get a new punch here first',
      /^Your last visit was on 2 Nov\. /,
    ],
    ['checkIn', null, 'Check in here first', /^Only people who checked in at Grove/],
    [
      'checkIn',
      '2026-11-02T09:00:00Z',
      'Check in here again first',
      /^Your last check-in was on 2 Nov/,
    ],
    [null, null, 'You cannot review this café', /removed your review of Grove/],
  ] as const)('says what opens it: %s, last there %s', (needs, lastVisitAt, title, why) => {
    const access = { kind: 'noVisit', needs, lastVisitAt } as const;
    expect(lockedTitle(access)).toBe(title);
    expect(reviewButton(access, false)).toEqual({ label: title, disabled: true });
    expect(lockedWhy(access, 'Grove')).toMatch(why);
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
    // She has been there, only too long ago.
    expect(screen.getByText('Get a new punch here first')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Report the review by Zainab Qureshi'));
    expect(onReport).toHaveBeenCalledWith('rv-grove-coffee-1');
  });
});

describe('a café without a punch card, where a check-in is enough', () => {
  const fernhouse = cafePageOf(view, 'fernhouse')!;

  test('says "Checked in" on each review, and what opens writing one', async () => {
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
    expect(screen.getByRole('button', { name: 'Check in here first' })).toBeDisabled();
    expect(screen.getAllByText(/^Checked in · \d{1,2} [A-Z][a-z]{2}$/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/verified visit|punch/i)).toBeNull();
  });

  test.each([
    [NO_CHECK_IN, 'Check in here first'],
    [{ ...openOn('2026-12-24T12:00:00Z'), checkedIn: true }, 'Checked in on 24 Dec'],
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
