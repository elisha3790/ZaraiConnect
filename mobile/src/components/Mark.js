/* Brand geometry: a low sun over crop rows that converge on the horizon. Pure SVG shapes, no raster assets. */
import Svg, { Line, Path, Rect } from 'react-native-svg';
import { colors } from '../theme';

/** Full-bleed crop rows with a gold sun on the horizon. Stretches to fill its parent. */
export function FieldRows({ rowColor = colors.canalSoft, sunColor = colors.wheat, rowOpacity = 0.35, horizon = 0.42, align = 'xMidYMax', style }) {
  const H = 300;
  const hy = Math.round(H * horizon);
  const lines = [];
  for (let x = -700; x <= 1100; x += 90) lines.push(x);
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 400 ${H}`} preserveAspectRatio={`${align} slice`} style={style}>
      <Path d={`M146 ${hy} A54 54 0 0 1 254 ${hy} Z`} fill={sunColor} />
      <Line x1={-400} y1={hy} x2={800} y2={hy} stroke={rowColor} strokeOpacity={rowOpacity} strokeWidth={1.5} />
      {lines.map((x) => (
        <Line key={x} x1={x} y1={H + 4} x2={200} y2={hy} stroke={rowColor} strokeOpacity={rowOpacity} strokeWidth={1.6} />
      ))}
    </Svg>
  );
}

/** The app mark: rounded square, half sun, three converging rows. */
export function LogoMark({ size = 48, bg = colors.canal, sun = colors.wheat, line = colors.canalSoft }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityLabel="ZaraiConnect">
      <Rect width={48} height={48} rx={11} fill={bg} />
      <Path d="M14 27 A10 10 0 0 1 34 27 Z" fill={sun} />
      <Line x1={24} y1={27} x2={9} y2={45} stroke={line} strokeWidth={2.6} strokeLinecap="round" />
      <Line x1={24} y1={27} x2={24} y2={45} stroke={line} strokeWidth={2.6} strokeLinecap="round" />
      <Line x1={24} y1={27} x2={39} y2={45} stroke={line} strokeWidth={2.6} strokeLinecap="round" />
    </Svg>
  );
}
