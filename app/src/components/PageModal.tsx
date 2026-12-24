// A sheet is a window of its own. Android takes it away with the page that opened it; an iPhone
// leaves it over whatever opens next, for example the page of a notification that is tapped while a
// question is open. So on an iPhone it shows only while its own page is the one in front.
import { useIsFocused } from 'expo-router';
import { NavigationContext } from 'expo-router/react-navigation';
import { useContext } from 'react';
import { Modal, Platform, type ModalProps } from 'react-native';

function WhileInFront({ visible = true, ...rest }: ModalProps) {
  const inFront = useIsFocused();
  return <Modal {...rest} visible={visible && inFront} />;
}

/** A Modal that belongs to the page it stands in. */
export function PageModal(props: ModalProps) {
  // Outside a page, for example over the whole app, there is nothing to be in front of.
  const page = useContext(NavigationContext);
  return Platform.OS === 'ios' && page ? <WhileInFront {...props} /> : <Modal {...props} />;
}
