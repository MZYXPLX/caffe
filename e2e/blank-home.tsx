import { View } from 'react-native';

/** Trial only: nothing on Home that a finger could press by mistake. */
export default function Home() {
  return <View testID="blank-home" style={{ flex: 1, backgroundColor: '#090C10' }} />;
}
