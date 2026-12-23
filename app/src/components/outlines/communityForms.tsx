import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COMMUNITY_REPORT_REASONS, COMMUNITY_TAGS } from '../../data';
import { screenGutter, space } from '../../theme';
import { styles as request } from '../communities/CommunityRequestViews';
import { styles as settings } from '../communities/CommunitySettingsView';
import { styles as report } from '../communities/ReportCommunityView';
import { ABOUT_MAX, Choices } from '../communities/SubmitCommunityView';
import { Field } from '../organiser/parts';
import { Heading, Text } from '../ui';
import { useLargeText } from '../ui/textScale';
import { TogglePlace } from './account';
import { InputPlace, OrganiserFrame } from './forms';
import { ButtonPlace, IconPlace, Line, Mark, Outline, Page } from './parts';

const usePad = () => ({ paddingHorizontal: screenGutter(useWindowDimensions().width) });

/** Your settings in a community (12.12). The switches are named; what they are set to is not known. */
export function CommunitySettingsOutline({ whole, pushes }: { whole: boolean; pushes: boolean }) {
  const insets = useSafeAreaInsets();
  const pad = usePad();
  return (
    <Outline name="your settings" fill>
      <Page>
        <View style={[settings.body, pad]}>
          <View style={settings.head}>
            <Mark size="card" />
            <View style={settings.flex}>
              <Heading>Your settings</Heading>
              {whole ? <Line variant="small" width="62%" /> : null}
            </View>
          </View>
          {pushes ? (
            <View style={settings.group}>
              <Heading level="section">Alerts</Heading>
              <View style={settings.card}>
                <TogglePlace label="New events" help="When a café confirms one" divider />
                <TogglePlace label="Announcements" help="When an organiser posts" />
              </View>
            </View>
          ) : null}
          <View style={settings.group}>
            <Heading level="section">Your name</Heading>
            <View style={settings.card}>
              <TogglePlace label="Show my name" help="On the event page when you are going" />
            </View>
            <Line variant="small" lines={3} large={5} />
          </View>
        </View>
      </Page>
      <View style={[settings.action, pad, { paddingBottom: insets.bottom + space[4] }]}>
        <ButtonPlace kind="secondary" words={148} />
      </View>
    </Outline>
  );
}

const ASKED = ['Name', 'Kind', 'About', 'Link', 'People', 'Meets'];

/** The request you sent for a community (12.17), while the team looks at it. */
export function CommunityRequestOutline() {
  const insets = useSafeAreaInsets();
  const pad = usePad();
  const large = useLargeText();
  return (
    <Outline name="your request" fill>
      <Page>
        <View style={[request.body, pad]}>
          <View style={request.head}>
            <Heading>Your request</Heading>
            <Line variant="small" width={84} />
          </View>
          <View style={request.status}>
            <IconPlace on="inner" />
            <View style={request.flex}>
              <Line variant="small" width="54%" on="inner" />
              <Line variant="small" width="78%" large={2} on="inner" />
            </View>
          </View>
          <View style={[request.card, request.details]}>
            {ASKED.map((label, i) => (
              <View
                key={label}
                style={[
                  large ? request.detailStack : request.detail,
                  i > 0 ? request.divider : null,
                ]}
              >
                <Text variant="small" color="textMuted" style={large ? null : request.detailLabel}>
                  {label}
                </Text>
                <View style={large ? null : request.flex}>
                  <Line variant="small" lines={label === 'About' ? 2 : 1} width="86%" />
                </View>
              </View>
            ))}
          </View>
        </View>
      </Page>
      <View style={[request.foot, pad, { paddingBottom: insets.bottom + space[6] }]}>
        <Line variant="small" lines={2} large={3} />
        <ButtonPlace kind="secondary" size="compact" words={128} />
      </View>
    </Outline>
  );
}

/** Report a community or an event (12.15). */
export function ReportCommunityOutline() {
  const insets = useSafeAreaInsets();
  const pad = usePad();
  return (
    <Outline name="the report" fill>
      <Page>
        <View style={[report.body, pad]}>
          <View style={report.head}>
            <Mark size="list" />
            <View style={report.flex}>
              <Heading>What is wrong?</Heading>
              <Line variant="small" width="52%" />
            </View>
          </View>
          <View style={report.reasons}>
            {COMMUNITY_REPORT_REASONS.map((reason, i) => (
              <View
                key={reason}
                style={[
                  report.reason,
                  i < COMMUNITY_REPORT_REASONS.length - 1 ? report.divider : null,
                ]}
              >
                <Text color="textMuted" style={report.flex}>
                  {reason}
                </Text>
                <View style={report.radio} />
              </View>
            ))}
          </View>
        </View>
      </Page>
      <View style={[report.action, pad, { paddingBottom: insets.bottom + space[4] }]}>
        <ButtonPlace words={96} />
      </View>
    </Outline>
  );
}

/** Submit your community (12.16), while the draft kept on this phone is read. */
export const SubmitCommunityOutline = () => (
  <OrganiserFrame name="your community">
    <Text variant="small" color="textMuted">
      The Commotion team reads every request and answers within 7 days.
    </Text>
    <Field label="Community name" help="The name is fixed once it is approved.">
      <InputPlace />
    </Field>
    <Choices label="What kind" options={COMMUNITY_TAGS} value="" />
    <Field label="About" right={`0 of ${ABOUT_MAX}`}>
      <InputPlace lines={5} width="82%" />
    </Field>
    <Field label="Instagram or WhatsApp group link" help="So the team can see the group is real.">
      <InputPlace />
    </Field>
  </OrganiserFrame>
);
