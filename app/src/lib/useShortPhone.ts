import { useWindowDimensions } from 'react-native';

/** Under this many px a phone is short, as one of 360 by 640 is: what stands still leaves little of a page. */
const ROOMY_HEIGHT = 700;

export const useShortPhone = (): boolean => useWindowDimensions().height < ROOMY_HEIGHT;
