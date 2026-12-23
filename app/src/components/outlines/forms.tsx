// The parts a form's outline is made of: the frame of an organiser's page, and an empty field.
import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { screenGutter, space, typeScale } from '../../theme';
import { styles as parts } from '../organiser/parts';
import { Line, Outline, Page } from './parts';

/** What is under the bar of an organiser's page (OrganiserScreen). */
export function OrganiserFrame({
  name,
  bottom,
  children,
}: {
  name: string;
  bottom?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const pad = { paddingHorizontal: screenGutter(useWindowDimensions().width) };
  return (
    <Outline name={name} fill>
      <Page>
        <View style={[parts.body, pad]}>{children}</View>
      </Page>
      {bottom ? (
        <View style={[parts.bottom, pad, { paddingBottom: insets.bottom + space[4] }]}>
          {bottom}
        </View>
      ) : null}
    </Outline>
  );
}

/** A field that is filled in once its page loads: put it inside the real `Field`. */
export const InputPlace = ({
  lines = 1,
  width = '56%',
}: {
  lines?: number;
  width?: `${number}%`;
}) => (
  <View
    style={[
      parts.input,
      lines > 1 ? { minHeight: lines * typeScale.body.lineHeight + space[3] * 2 } : null,
    ]}
  >
    <Line width={width} on="inner" />
  </View>
);

/** The ring of a choice, before it is known which one is on. */
export const RadioPlace = () => <View style={parts.radio} />;
