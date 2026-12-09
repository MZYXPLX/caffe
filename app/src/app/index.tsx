import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';

export default function HomeScreen() {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Caffe</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  title: {
    color: colors.text,
    fontSize: 34,
    lineHeight: 40,
  },
});
