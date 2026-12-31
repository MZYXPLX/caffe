// A sheet is a window of its own, and another page can open while a question is in it, for example
// from a notification. An iPhone then leaves the sheet over the new page. Android takes it away, but
// the page goes on thinking it is open, and on the way back the button that asks does nothing. So it
// shows only while its own page is in front: gone with the page, and there again with it.
import { useIsFocused } from 'expo-router';
import { NavigationContext } from 'expo-router/react-navigation';
import { useContext } from 'react';
import { Modal, type ModalProps } from 'react-native';

function WhileInFront({ visible = true, animationType, ...rest }: ModalProps) {
  const inFront = useIsFocused();
  return (
    <Modal
      {...rest}
      visible={visible && inFront}
      // At once: an iPhone holds the next page back while a window fades, and can lose it.
      animationType={inFront ? animationType : 'none'}
    />
  );
}

/** A Modal that belongs to the page it stands in. */
export function PageModal(props: ModalProps) {
  // Outside a page, for example over the whole app, there is nothing to be in front of.
  return useContext(NavigationContext) ? <WhileInFront {...props} /> : <Modal {...props} />;
}
