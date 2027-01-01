import { useWindowDimensions, View } from 'react-native';

import { screenGutter } from '../../theme';
import {
  isLowTicket,
  ticketFrame as frame,
  ticketGround,
  ticketTitle,
  ticketWidth,
} from '../tickets/frame';
import { styles as ticket, TicketPage } from '../tickets/TicketView';
import { useLargeText } from '../ui/textScale';
import { Block, Line, Mark, Outline, Round } from './parts';

/** Your ticket (11.1): the mark, the event, the time over the bubble, and whose it is. */
export function TicketOutline({ onClose }: { onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const large = useLargeText();
  const low = isLowTicket(height);
  const gutter = screenGutter(width);
  const size = ticketWidth(width, gutter);
  const pad = { paddingHorizontal: gutter };
  const what = (
    <View style={[ticket.what, low ? ticket.whatLow : null, pad]}>
      <Line variant={ticketTitle(height, large)} width="78%" style={ticket.middle} />
      <Line width="62%" style={ticket.middle} />
    </View>
  );
  return (
    <TicketPage testID="ticket-loading" onClose={onClose} mark={<Mark size="list" />}>
      <View style={ticket.outline}>
        <Outline name="your ticket" fill style={ticket.outlined}>
          {large ? null : what}
          <View
            style={[
              ticket.timer,
              low ? ticket.closer : null,
              { width: size - 2 * frame.timerInset },
            ]}
          >
            <View style={ticket.timerRow}>
              <Line variant="small" width={84} />
              <Line variant="small" width={32} />
            </View>
            <View style={ticket.track} />
          </View>
          <View style={{ marginTop: (low ? ticket.closer : ticket.bubble).marginTop }}>
            <Block width={size} height={size} />
          </View>
          <View style={[ticket.street, { minHeight: ticketGround(height, large) }]} />
          {large ? what : null}
          <View style={[ticket.whose, large ? ticket.whoseLarge : null, pad]}>
            <View style={ticket.person}>
              <Round size={frame.face} />
              <View style={ticket.name}>
                <Line variant="code" width={132} />
                {large ? null : <Line width={152} />}
              </View>
            </View>
            {large ? <Line width="70%" /> : null}
          </View>
        </Outline>
      </View>
    </TicketPage>
  );
}
