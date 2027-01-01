// A link to something this version of the app does not have, such as a kind of web link that came
// later: Explore, and no error page.
import { Redirect, type Href } from 'expo-router';

export default function NotFoundScreen() {
  return <Redirect href={'/explore' as Href} />;
}
