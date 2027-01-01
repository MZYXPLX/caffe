import { PixelRatio } from 'react-native';

export const TRIAL = Math.round((PixelRatio.getFontScale() - 1) * 1000);
