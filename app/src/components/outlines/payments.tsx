// The outlines of the screens of paid events: the person's payment, the price form and the organisers'
// list.
import { useWindowDimensions, View } from 'react-native';

import { screenGutter, space } from '../../theme';
import { styles as page } from '../communities/EventPageView';
import { styles as rows } from '../organiser/ApproveView';
import { Field, styles as parts } from '../organiser/parts';
import { styles } from '../payments/parts';
import { Heading, Text } from '../ui';
import { InputPlace, OrganiserFrame, RadioPlace } from './forms';
import { ButtonPlace, Line, Outline } from './parts';

/** Your payment: how the place stands, where to pay, and the screenshot. */
export function PayOutline() {
  const { width } = useWindowDimensions();
  return (
    <Outline name="your payment">
      <View style={[page.body, { paddingHorizontal: screenGutter(width), paddingTop: space[3] }]}>
        <View style={styles.head}>
          <Line variant="cafeName" width="64%" />
          <Line variant="small" width="52%" />
        </View>
        <View style={styles.card}>
          <Line width="48%" />
          <Line variant="small" width="92%" large={2} />
          <Line width="38%" />
          <Line variant="small" width="66%" />
        </View>
        <View style={styles.card}>
          <Heading level="section">Pay the organisers</Heading>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.detail, i > 0 ? styles.divider : null]}>
              <View style={styles.detailWords}>
                <Line variant="label" width="34%" />
                <Line width="56%" />
              </View>
            </View>
          ))}
        </View>
        <View style={styles.card}>
          <Heading level="section">Your screenshot</Heading>
          <Line variant="small" width="88%" large={2} />
          <ButtonPlace words={156} />
        </View>
      </View>
    </Outline>
  );
}

/** The price of an event: the fields it has. */
export const PriceOutline = () => (
  <OrganiserFrame name="the price">
    <View style={styles.head}>
      <Heading>Price</Heading>
      <Line variant="small" width="80%" large={2} />
    </View>
    <View style={parts.notice}>
      <Line variant="small" width="86%" on="inner" large={2} />
    </View>
    <Field label="Price for one place, in rupees">
      <InputPlace width="20%" />
    </Field>
    <View>
      <Text variant="small" weight="semibold">
        When somebody cancels
      </Text>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[parts.choice, i > 0 ? parts.divider : null]}>
          <View style={parts.flex}>
            <Line width="78%" />
          </View>
          <RadioPlace />
        </View>
      ))}
    </View>
    <Field label="Name on the account">
      <InputPlace />
    </Field>
    <ButtonPlace words={104} />
  </OrganiserFrame>
);

/** Payments at an event: what people pay, then a person each. */
export const PaymentsOutline = () => (
  <OrganiserFrame name="payments">
    <View style={styles.head}>
      <Heading>Payments</Heading>
      <Line variant="small" width="70%" />
    </View>
    <View style={styles.card}>
      <Line width="44%" />
      <Line variant="small" width="88%" large={2} />
      <Line variant="small" width="72%" />
    </View>
    <View style={rows.card}>
      <Line variant="section" width="42%" />
      {[0, 1].map((i) => (
        <View key={i} style={[rows.person, i > 0 ? rows.divider : null]}>
          <View style={styles.detail}>
            <View style={styles.thumb} />
            <View style={styles.detailWords}>
              <Line width="52%" />
              <Line variant="small" width="34%" />
              <Line variant="small" width="66%" />
            </View>
          </View>
        </View>
      ))}
    </View>
  </OrganiserFrame>
);
