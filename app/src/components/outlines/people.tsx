import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { styles as answer } from '../../app/profile/page/answer';
import { styles as pick } from '../../app/profile/page/prompt';
import { PERSON_REPORT_REASONS } from '../../data';
import { colors, polaroid, screenGutter, space } from '../../theme';
import { MOVE_PHOTOS, PICTURE, styles as edit } from '../people/EditPageView';
import { styles as own } from '../people/OwnPageParts';
import { RowsCard, styles as parts } from '../people/parts';
import { styles as print, useBigPrint } from '../people/BigPrint';
import { PILES, styles as page, usePileRoom } from '../people/PersonPageView';
import { styles as report } from '../people/PersonReportView';
import { styles as grid } from '../people/PhotoGrid';
import { pileWidth } from '../people/PolaroidPile';
import { FilterChip, Heading, Text } from '../ui';
import { InputPlace, RadioPlace } from './forms';
import { IconPlace, Line, Outline } from './parts';

/** The big polaroid at the top, grey: as high as with a name on one line, or on two with large text. */
function BigPrintPlace({ stays }: { stays?: number }) {
  const { width, paper, tilt } = useBigPrint(null, false, stays);
  return (
    <View
      style={[
        print.print,
        {
          width,
          height: paper,
          backgroundColor: colors.surface,
          transform: [{ rotate: `${-tilt}deg` }],
        },
      ]}
    />
  );
}

/** A number and its word. */
const NumberPlace = () => (
  <View style={page.number}>
    <Line variant="pageNumber" width={96} />
  </View>
);

/** Coffee: two numbers beside a pile of photos, or over it with large text. */
function CoffeePlace() {
  const edge = screenGutter(useWindowDimensions().width);
  const { under, photo } = usePileRoom([]);
  const { height } = polaroid(photo);
  const pile = (
    <View style={{ width: pileWidth(photo), alignItems: 'center' }}>
      <View
        style={{
          width: photo,
          height,
          marginVertical: Math.round(photo * 0.137) / 2,
          backgroundColor: colors.surface,
          transform: [{ rotate: '-1.5deg' }],
        }}
      />
    </View>
  );
  const numbers = (
    <>
      <Heading level="section">Coffee</Heading>
      <NumberPlace />
      <NumberPlace />
    </>
  );
  return under ? (
    <View style={page.under}>
      {numbers}
      <View style={[page.middle, { marginHorizontal: -edge }]}>{pile}</View>
    </View>
  ) : (
    <View style={[page.beside, { marginRight: -edge }]}>
      <View style={page.numbers}>{numbers}</View>
      {pile}
    </View>
  );
}

/** A person's page (7.29): the polaroid, what they say first, and the first pile. */
export const PersonOutline = ({
  name = 'the page',
  stays,
  children,
}: {
  name?: string;
  /** As on the page: how high what stays at the bottom will be. */
  stays?: number;
  children?: ReactNode;
}) => (
  <Outline name={name} style={page.page}>
    <BigPrintPlace stays={stays} />
    <View style={page.first}>
      {children}
      <View style={page.prompt}>
        <Line variant="small" width={120} />
        <Line variant="pageAnswer" width="86%" />
      </View>
    </View>
    <View style={page.rule} />
    <CoffeePlace />
  </Outline>
);

/** Your own page: the same, with your friends first. */
export const YourPageOutline = () => (
  <PersonOutline name="your page">
    <View style={own.friends}>
      <View style={[own.face, { backgroundColor: colors.surface }]} />
      <View style={own.flex}>
        <Line width={64} />
      </View>
    </View>
  </PersonOutline>
);

/** A frame's place in a pile on Edit your page. */
const FRAME = { aspectRatio: 108 / 131, backgroundColor: colors.surface };

const Head = ({ title, count = true }: { title: string; count?: boolean }) => (
  <View style={edit.sectionHead}>
    <Heading level="section" style={edit.shrink}>
      {title}
    </Heading>
    {count ? <Line variant="label" width={36} /> : null}
  </View>
);

const Row = ({ divider = false }: { divider?: boolean }) => (
  <View style={[edit.row, divider ? edit.divider : null]}>
    <View style={edit.rowWords}>
      <View style={edit.flex}>
        <Line variant="label" width="58%" />
        <Line width="80%" />
      </View>
    </View>
    <IconPlace />
  </View>
);

/** Edit your page (7.23): the picture, two piles of three, your prompts, where you live. */
export const EditYourPageOutline = () => (
  <Outline name="your page" style={{ gap: space[6] }}>
    <View style={edit.section}>
      <Head title="Profile picture" count={false} />
      <View style={edit.picture}>
        <View style={edit.tilted}>
          <View
            style={{
              width: PICTURE,
              height: polaroid(PICTURE).height,
              backgroundColor: colors.surface,
            }}
          />
        </View>
        <View style={edit.flex}>
          <Line width="70%" />
          <Line variant="label" width="90%" />
          <View style={edit.change} />
        </View>
      </View>
    </View>
    <View style={edit.section}>
      <Head title="Photos" />
      <View style={grid.piles}>
        {PILES.map(({ key, name }) => (
          <View key={key} style={grid.pile}>
            <View style={grid.head}>
              <Text weight="semibold">{name}</Text>
              <Line variant="label" width={36} />
            </View>
            <View style={grid.row}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[parts.flex, FRAME]} />
              ))}
            </View>
          </View>
        ))}
      </View>
      <Text variant="label" color="textMuted">
        {MOVE_PHOTOS}
      </Text>
    </View>
    <View style={edit.section}>
      <Head title="Prompts" />
      <RowsCard>
        <Row />
        <Row divider />
        <Row divider />
      </RowsCard>
    </View>
    <View style={edit.section}>
      <Head title="Home area" count={false} />
      <RowsCard>
        <Row />
      </RowsCard>
    </View>
  </Outline>
);

/** Your answer to a prompt (11.6). */
export const AnswerOutline = () => (
  <Outline name="your answer">
    <View style={answer.field}>
      <View style={answer.label}>
        <View style={answer.flex}>
          <Line variant="small" width="74%" large={2} />
        </View>
        <Line variant="label" width={48} />
      </View>
      <InputPlace lines={3} width="66%" />
      <Text variant="label" color="textMuted">
        One line in your own words. No phone numbers or links.
      </Text>
    </View>
  </Outline>
);

/** The prompts to pick from (11.5). */
export const PromptsOutline = () => (
  <Outline name="the prompts">
    <RowsCard>
      {(['68%', '54%', '76%', '60%', '72%', '50%', '64%', '58%'] as const).map((width, i) => (
        <View key={width} style={[pick.row, i > 0 ? pick.divider : null]}>
          <View style={pick.flex}>
            <Line width={width} />
          </View>
          <IconPlace />
        </View>
      ))}
    </RowsCard>
  </Outline>
);

/** Report a person or a photo (11.8). */
export const ReportPersonOutline = () => (
  <Outline name="the report" style={{ gap: space[4] }}>
    <View style={report.head}>
      <Heading>What is wrong?</Heading>
      <Line variant="small" width="46%" />
    </View>
    <View>
      <Text variant="small" weight="semibold">
        What are you reporting
      </Text>
      <View style={report.chips}>
        <FilterChip label="This person" selected={false} />
        <FilterChip label="A photo" selected={false} />
      </View>
    </View>
    <RowsCard style={report.reasons}>
      {PERSON_REPORT_REASONS.map((reason, i) => (
        <View key={reason} style={[report.reason, i > 0 ? report.divider : null]}>
          <Text color="textMuted" style={report.flex}>
            {reason}
          </Text>
          <RadioPlace />
        </View>
      ))}
    </RowsCard>
  </Outline>
);
