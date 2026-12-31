import { ChevronLeft } from 'lucide-react-native';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cafePage as size, punchCup, screenGutter, space } from '../../theme';
import { heroAt, styles as hero } from '../cafe/CafeHero';
import { PHOTO, styles as page } from '../cafe/CafePageView';
import { styles as sheet } from '../cafe/CafeSheet';
import { styles as parts, useNarrow } from '../cafe/parts';
import { styles as review } from '../cafe/ReviewBlock';
import { styles as reviews } from '../cafe/ReviewsView';
import { ROOMY_HEIGHT } from '../counter/PinnedActions';
import { FilterChip, Heading, Icon, Text, useLargeText } from '../ui';
import {
  Block,
  BuildingAt,
  ButtonPlace,
  ChipPlace,
  IconPlace,
  Line,
  Outline,
  Page,
  Round,
} from './parts';

const Detail = ({ width }: { width: `${number}%` }) => (
  <View style={parts.line}>
    <IconPlace size="detail" />
    <Line variant="small" width={width} style={parts.words} />
  </View>
);

/** The rating as one line, and on the page how many people came. With large text it takes two. */
const RatingPlace = ({ visits = false }: { visits?: boolean }) => {
  const large = useLargeText();
  return (
    <View style={visits ? parts.rating : parts.ratingNew}>
      {large ? (
        <View style={parts.ratingRow}>
          <Line variant="rating" width="100%" />
          <Line variant={visits ? 'small' : 'body'} width="60%" />
        </View>
      ) : (
        <View style={parts.ratingRow}>
          <IconPlace size="inline" />
          <Line width="66%" />
        </View>
      )}
      {visits ? <Line variant="small" width="48%" /> : null}
    </View>
  );
};

/** Six cups of a punch card. */
const CupsPlace = ({ tile }: { tile: number }) => (
  <View style={{ flexDirection: 'row', gap: tile >= 48 ? space[2] : punchCup.smallTileGap }}>
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <View key={i} style={{ flex: 1 }}>
        <Block width="100%" height={tile} />
      </View>
    ))}
  </View>
);

/**
 * The two buttons, side by side; one under the other with large text, where the sheet has one, and so has
 * the page on a short phone.
 */
const ButtonsPlace = ({ one = false }: { one?: boolean }) => {
  const large = useLargeText();
  const narrow = useNarrow();
  return (
    <View style={[parts.buttonRow, large ? parts.stacked : null]}>
      <View style={large ? null : [parts.half, narrow ? parts.wider : null]}>
        <ButtonPlace words={84} />
      </View>
      {one && large ? null : (
        <View style={large ? null : parts.half}>
          <ButtonPlace kind="secondary" words={98} />
        </View>
      )}
    </View>
  );
};

/** One review, as the café page and the list of them draw it. */
const Review = ({ bordered = false, action = false }: { bordered?: boolean; action?: boolean }) => (
  <View style={[review.box, bordered ? review.bordered : null]}>
    <View style={review.head}>
      <Round size={size.avatar} />
      <View style={review.who}>
        <Line variant="small" width="42%" />
        <Line variant="label" width="66%" />
      </View>
      <View style={review.stars}>
        <IconPlace size="small" />
        <Line variant="small" width={10} />
      </View>
    </View>
    <Line lines={3} large={5} />
    {action ? (
      <View style={review.action}>
        <IconPlace size="small" />
        <Line variant="small" width={42} />
      </View>
    ) : null}
  </View>
);

/** The full café page (8.6): the café on its street, then everything under it. */
/** The café's own words on its page: what it says of itself, where it is and when it is open. */
const CafeWords = () => (
  <>
    <Line lines={2} large={4} />
    <View style={page.lines}>
      <Detail width="76%" />
      <Detail width="52%" />
    </View>
    <ButtonPlace kind="secondary" size="compact" words={84} />
  </>
);

/** They are still on their way, on a page whose name the map had already (8.6). */
export const CafeWordsOutline = () => (
  <Outline name="the café" over style={page.about}>
    <CafeWords />
  </Outline>
);

export function CafePageOutline({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height: phone } = useWindowDimensions();
  const gutter = screenGutter(width);
  const pad = { paddingHorizontal: gutter };
  const { height, icon } = heroAt(width);
  return (
    <View testID="cafe-page" style={page.screen}>
      <Outline name="the café" fill>
        <Page style={page.content}>
          <View style={[hero.hero, { height }]}>
            <BuildingAt at={icon} />
          </View>
          <View style={[page.about, pad]}>
            <View style={page.nameRow}>
              <Line variant="cafeName" width={196} />
              <View style={parts.chip}>
                <ChipPlace />
              </View>
            </View>
            <RatingPlace visits />
            <CafeWords />
          </View>
          <View style={[page.photos, pad, { flexDirection: 'row' }]}>
            {[0, 1].map((i) => (
              <Block
                key={i}
                width={Math.min(PHOTO.width, width - gutter - space[10])}
                height={PHOTO.height}
              />
            ))}
          </View>
          <View style={pad}>
            <View style={parts.cardPage}>
              <View style={parts.cardRow}>
                <Line variant="section" width={98} />
                <Line variant="small" width={42} />
              </View>
              <CupsPlace tile={52} />
              <View style={parts.cardRow}>
                <Line width={168} />
                <Line variant="small" width={96} />
              </View>
            </View>
          </View>
        </Page>
        <View style={[page.foot, pad]}>
          <View style={page.action} />
          <ButtonsPlace one={phone < ROOMY_HEIGHT} />
        </View>
      </Outline>
      <View style={[page.top, { top: insets.top }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onBack}
          style={page.topButton}
        >
          <Icon icon={ChevronLeft} />
        </Pressable>
      </View>
    </View>
  );
}

const SORTS = ['Most recent', 'Highest', 'Lowest', 'With replies'];

/** Every review of a café (8.9): the score, the sorting, the reviews. Its bar is the screen's own. */
export function ReviewsOutline() {
  const { width } = useWindowDimensions();
  const pad = { paddingHorizontal: screenGutter(width) };
  return (
    <Outline name="the reviews" fill>
      {/* Its bar is over it, and not in it: the gap between the two comes first. */}
      <Page style={[reviews.content, { paddingTop: reviews.content.gap }]}>
        <View style={[reviews.head, pad]}>
          <Heading>Reviews</Heading>
          <Text variant="small" color="textMuted">
            Only people with a verified visit can review.
          </Text>
        </View>
        <View style={pad}>
          <View style={reviews.summary}>
            <View style={reviews.scoreRow}>
              <Line variant="headline" width={54} />
              <View style={{ flex: 1 }}>
                <Line width="74%" large={2} />
                <Line variant="small" lines={2} large={3} />
              </View>
            </View>
            <View style={reviews.bars}>
              {[0, 1, 2, 3, 4].map((i) => (
                <View key={i} style={reviews.barRow}>
                  <Line variant="label" width={8} style={reviews.barKey} />
                  <View style={reviews.bar} />
                  <Line variant="label" width={12} style={reviews.barCount} />
                </View>
              ))}
            </View>
          </View>
        </View>
        <View style={[reviews.sorts, pad, { flexDirection: 'row' }]}>
          {SORTS.map((label, i) => (
            <FilterChip key={label} label={label} selected={i === 0} />
          ))}
        </View>
        <View style={[reviews.list, pad]}>
          <Review bordered action />
          <Review bordered action />
        </View>
      </Page>
      <View style={[reviews.action, pad]}>
        <ButtonPlace words={124} />
      </View>
    </Outline>
  );
}

/** What the sheet shows: with large text the name, the rating, the card and one button (8.27). */
const SheetInside = () => {
  const large = useLargeText();
  return (
    <>
      {/* Grows and gives way as the scroll view here does. */}
      <View style={{ flexGrow: 1, flexShrink: 1, overflow: 'scroll' }}>
        <View style={sheet.details}>
          <View style={sheet.nameRow}>
            <Line variant="cafeName" width={large ? '100%' : 180} />
            {large ? null : (
              <View style={parts.chip}>
                <ChipPlace />
              </View>
            )}
          </View>
          <RatingPlace />
          {large ? null : <Detail width="56%" />}
          <View style={parts.cardSheet}>
            <CupsPlace tile={44} />
            <Line variant="small" width={large ? '70%' : 150} />
          </View>
        </View>
      </View>
      <ButtonsPlace one />
    </>
  );
};

/** The café sheet at its peek (8.1), for a map that opens with a café already chosen. */
export const CafeSheetOutline = ({ most }: { most: number }) => (
  <Outline name="the café" over style={[sheet.sheet, sheet.ground, { maxHeight: most }]}>
    <View style={sheet.handleArea}>
      <View style={sheet.handle} />
    </View>
    <SheetInside />
  </Outline>
);
