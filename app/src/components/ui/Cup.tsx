import Svg, { Path } from 'react-native-svg';

import { colors } from '../../theme';

// A 1.5 outline mug in the Lucide style, drawn on a 24 grid (canvas PunchCups, MiniPunchRow).
const COFFEE = 'M3.75 10.5h12.5v6.5a3.25 3.25 0 0 1-3.25 3.25H7A3.25 3.25 0 0 1 3.75 17Z';
const BODY = 'M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z';
const HANDLE = 'M17 8h1a4 4 0 1 1 0 8h-1';
const STEAM = ['M7 2v2.5', 'M11 2v2.5'];

export type CupProps = {
  size: number;
  /** The outline colour. */
  color: string;
  /** Still to come: there is coffee in it. A punched cup is empty. */
  full: boolean;
  /** Two short lines above the rim, at card size only. */
  steam?: boolean;
};

/** One coffee cup. Decorative: the words beside it say the count. */
export function Cup({ size, color, full, steam = false }: CupProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {full ? <Path d={COFFEE} fill={colors.coffee} stroke="none" testID="cup-coffee" /> : null}
      <Path d={BODY} />
      <Path d={HANDLE} />
      {steam ? STEAM.map((d) => <Path key={d} d={d} testID="cup-steam" />) : null}
    </Svg>
  );
}
