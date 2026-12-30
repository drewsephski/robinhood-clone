import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

const marks = {
  NVDA: (
    <Path
      fill="#76b900"
      fillRule="evenodd"
      d="M12 4h18v23H12v-4C6 22 2 17 0 14c2-3 7-6 12-6zm0 5v2c-4 0-6 2-8 4 2 3 5 5 8 6v-2c-2-1-4-2-5-4 1-1 3-2 5-2v-2c4 0 7 2 9 4l-3 3c-2-3-3-4-6-4v5c4 2 7 0 11-4-3-4-7-6-11-6zm0 12v2c6 1 12-2 15-5l-3-2c-4 4-8 6-12 5Z"
    />
  ),
  TSLA: (
    <Path
      fill="#e51c28"
      d="M1 5Q16-1 31 5l-1 2Q16 2 2 7zm2 3c3-1 7-2 11-2l2 3 2-3c4 0 8 1 11 2l-4 5c0-2-2-3-6-3l-3 20-3-20c-4 0-6 1-6 3z"
    />
  ),
  AAPL: (
    <Path d="M17 8c-1-4 3-7 6-7 0 4-3 7-6 7Zm10 3c-5 3-4 10 1 12-5 11-7 5-12 5-4 0-6 5-11-4C0 14 6 6 13 9c5 2 8-4 14 2Z" />
  ),
  MSFT: (
    <>
      {['#f25022', '#7fba00', '#00a4ef', '#ffb900'].map((fill, i) => (
        <Rect
          key={fill}
          x={3 + 14 * (i % 2)}
          y={3 + 14 * Math.floor(i / 2)}
          width={12.6}
          height={12.6}
          fill={fill}
        />
      ))}
    </>
  ),
  AMZN: (
    <>
      <Path
        fillRule="evenodd"
        d="M8 8C8 0 24-1 24 8v8l2 3-4 3-3-3C14 25 6 22 7 16c0-5 5-7 12-7V8c0-4-6-3-6 1zm11 4c-9 0-7 9-2 6 2-1 2-4 2-6Z"
      />
      <Path fill="#f90" d="M1 23c9 5 18 6 27 2-7 8-22 6-27-2Zm23 1q8-4 7 0l-3 5 1-5Z" />
    </>
  ),
};
export function CompanyMark({ ticker }: { ticker: string }) {
  if (!Object.hasOwn(marks, ticker)) return null;
  return (
    <Svg width={26} height={26} viewBox="0 0 32 32">
      {marks[ticker as keyof typeof marks]}
    </Svg>
  );
}

// Small editorial illustrations, bundled locally with the simulated stories.

const ink = '#10251f';
const covers = {
  NVDA: (
    <>
      <Rect width={96} height={80} fill="#a0f5b7" />
      <G
        stroke={ink}
        strokeWidth={1.1}
        strokeLinejoin="round"
        transform="matrix(1 .48 -1 .48 48 40)"
      >
        {[-16, -8, 0, 8, 16].map((n) => (
          <Path key={n} d={`M${n} -66v132M-66 ${n}h132`} />
        ))}
        <Rect x={-24} y={-20} width={48} height={48} fill={ink} />
        <Rect x={-27} y={-27} width={48} height={48} fill="#00ca45" />
        <Rect x={-20} y={-20} width={34} height={34} fill="#cdff00" />
        <Path d="M-14 -10h21m-21 5h14" strokeWidth={2} />
      </G>
    </>
  ),
  BTC: (
    <>
      <Rect width={96} height={80} fill="#ffde92" />
      <G transform="rotate(15 48 40)" stroke={ink} strokeWidth={1.15}>
        <Circle cx={51} cy={44} r={29} fill="#fa8f00" />
        <Circle cx={47} cy={39} r={29} fill="#ffbf00" />
        <Circle cx={47} cy={39} r={24} fill="#ffe961" />
        <Path
          d="M44 22v33m6-33v33M36 27h13q14 0 3 11 13 10-3 12H36m5-23v23m0-12h11"
          strokeWidth={3.8}
          fill="none"
        />
      </G>
    </>
  ),
  TSLA: (
    <>
      <Rect width={96} height={80} fill="#ffb6a3" />
      <Path
        d="M-3 74Q16 26 32 56T97 9M-3 56Q21 19 41 48T97 0"
        stroke="#fd694c"
        fill="none"
        strokeWidth={5}
      />
      <Path d="M49 8h23L53 34h17L33 74l6-26H24Z" fill={ink} />
      <Path d="M45 6h23L49 32h17L29 72l6-26H20Z" fill="#fffece" stroke={ink} strokeWidth={1.3} />
    </>
  ),
  MSFT: (
    <>
      <Rect width={96} height={80} fill="#aacfff" />
      {[12, 6, 0].map((y) => (
        <Path
          key={y}
          transform={`translate(0 ${y})`}
          d="M28 53a13 13 0 1 1 0-26 20 20 0 0 1 39 4 11 11 0 1 1 1 22Z"
          fill={y === 12 ? '#233769' : y === 6 ? '#7289fa' : '#f4f9ff'}
          stroke={ink}
          strokeWidth={1.25}
        />
      ))}
    </>
  ),
  VOO: (
    <>
      <Rect width={96} height={80} fill="#deff87" />
      {[46, 32, 38, 15].map((y, i) => (
        <G key={i} transform={`translate(${11 + i * 19} ${y})`} stroke={ink}>
          <Rect width={14} height={70} fill="#00cd5b" />
          <Path d="M0 0l4-4h14l-4 4Z" fill="#fff" />
          <Path d="M14 0l4-4v70l-4 4Z" fill={ink} />
        </G>
      ))}
    </>
  ),
  AMZN: (
    <>
      <Rect width={96} height={80} fill="#dfd4ff" />
      <G stroke={ink} strokeWidth={1.3}>
        <Path d="M17 25 48 10l31 15v31L48 71 17 56Z" fill="#ffcd8f" />
        <Path d="M48 40 79 25v31L48 71Z" fill="#ffa344" />
        <Path d="M17 25 48 40M29 19l31 15v12l8-4V30L37 15Z" fill="#ffffdd" />
      </G>
    </>
  ),
};
export function StoryArt({ ticker }: { ticker: string }) {
  if (!Object.hasOwn(covers, ticker)) return null;
  return (
    <View style={{ width: 90, height: 75, borderRadius: 10, overflow: 'hidden' }}>
      <Svg width={90} height={75} viewBox="0 0 96 80">
        {covers[ticker as keyof typeof covers]}
      </Svg>
    </View>
  );
}
