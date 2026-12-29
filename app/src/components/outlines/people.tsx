import { View } from 'react-native';

import { styles as own } from '../../app/profile/page';
import { styles as answer } from '../../app/profile/page/answer';
import { styles as pick } from '../../app/profile/page/prompt';
import { PERSON_REPORT_REASONS } from '../../data';
import { LEADERBOARD_SHOWN } from '../../lib/firstVersion';
import { PHOTO_SHAPE } from '../../lib/photoCrop';
import { space } from '../../theme';
import { styles as edit } from '../people/EditPageView';
import { RowsCard, styles as parts } from '../people/parts';
import { styles as page } from '../people/PersonPageView';
import { styles as report } from '../people/PersonReportView';
import { styles as grid } from '../people/PhotoGrid';
import { FilterChip, Heading, Text } from '../ui';
import { InputPlace, RadioPlace } from './forms';
import { IconPlace, Line, Mark, Outline } from './parts';

/** A person's page (11.1): the photo with the name over it, a prompt, communities, three facts. */
export const PersonOutline = ({ name = 'the page' }: { name?: string }) => (
  <Outline name={name} style={{ gap: space[4] }}>
    <View style={[page.main, page.noPhoto, { aspectRatio: PHOTO_SHAPE }]}>
      <View style={page.band}>
        <Line variant="cafeName" width="64%" on="inner" />
        <View style={page.area}>
          <IconPlace size="small" on="inner" />
          <Line variant="small" width={128} on="inner" />
        </View>
        {LEADERBOARD_SHOWN ? (
          <View style={page.chips}>
            {[52, 86].map((words) => (
              <View key={words} style={page.chip}>
                <Line variant="label" width={words} on="inner" />
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
    <View style={parts.prompt}>
      <Line variant="small" width="56%" />
      <Line variant="section" lines={2} large={3} />
    </View>
    <View style={page.section}>
      <Heading level="section">Communities</Heading>
      <View style={page.rows}>
        {[0, 1].map((i) => (
          <View key={i} style={[page.community, i > 0 ? page.divider : null]}>
            <Mark size="list" />
            <View style={page.flex}>
              <Line width="62%" />
              <Line variant="label" width="38%" />
            </View>
            <IconPlace />
          </View>
        ))}
      </View>
    </View>
    <View style={parts.rows}>
      {['On Commotion since', 'Café visits', 'Hangouts'].map((label, i) => (
        <View key={label} style={[parts.fact, i > 0 ? parts.divider : null]}>
          <Text variant="small" color="textMuted">
            {label}
          </Text>
          <Line width={i ? 24 : 72} />
        </View>
      ))}
    </View>
  </Outline>
);

/** Your own page: what everybody sees, under the line that says so. */
export const YourPageOutline = () => (
  <View style={own.page}>
    <Text variant="small" color="textMuted" style={own.line}>
      This is what people see. The shared line depends on who is looking.
    </Text>
    <PersonOutline name="your page" />
  </View>
);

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
      <View style={edit.rowMain}>
        <Line variant="label" width="58%" />
        <Line width="80%" />
      </View>
    </View>
    <IconPlace />
  </View>
);

/** Edit your page (11.4): six photos, your prompts, where you live. */
export const EditYourPageOutline = () => (
  <Outline name="your page" style={{ gap: space[6] }}>
    <View style={edit.section}>
      <Head title="Photos" />
      <View style={grid.grid}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={[grid.tile, grid.third, i < 3 ? grid.filled : grid.empty]} />
        ))}
      </View>
      <Text variant="label" color="textMuted">
        Hold a photo and drag it to change the order. The first is your main photo.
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
      <Head title="Home neighbourhood" count={false} />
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
