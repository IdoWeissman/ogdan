import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useMemo, useState, type ComponentProps } from 'react';
import { Animated, Easing, I18nManager, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  BLOCK,
  drawScene,
  FALL,
  firstPicture,
  fitTo,
  LEAN,
  MARGIN,
  settled,
  withPicture,
  type SceneProps,
} from '../../../web/src/lib/scenes';
import { motion } from '../theme/tokens';
import { useMotionAllowed } from '../lib/useReduceMotion';
import type { WeatherCondition } from '../gql/graphql';
import {
  CloudIcon,
  FogIcon,
  MoonIcon,
  RainIcon,
  ShowersIcon,
  SnowIcon,
  StormIcon,
  SunIcon,
} from './Icons';

/** The scene moves for this long when the screen opens, then rests (rules §1.8). */
const MOVES_MS = 5000;
const SETTLE = Easing.out(Easing.quad);

/**
 * Each run goes 0 → 1 and rests at 1; the last one slows down. Native driver: no work in JS.
 * Without motion it goes straight to rest; until that's known (null) it waits at the start.
 */
function useRuns(moves: boolean | null, linearRuns: number, runMs: number, lastMs: number) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (moves === null) return;
    if (!moves) {
      value.setValue(1);
      return;
    }
    const run = (duration: number, easing: (t: number) => number) =>
      Animated.sequence([
        Animated.timing(value, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.timing(value, { toValue: 1, duration, easing, useNativeDriver: true }),
      ]);
    const all = Animated.sequence([
      ...Array.from({ length: linearRuns }, () => run(runMs, Easing.linear)),
      run(lastMs, SETTLE),
    ]);
    all.start();
    return () => all.stop();
  }, [moves, linearRuns, runMs, lastMs, value]);
  return value;
}

/**
 * The drawn destination behind the overview's header: sky, landmark and weather (rules §2 · 10),
 * the same drawings as the web's. It fills its parent and stands on the parent's bottom, so the
 * sky grows with the text. When the weather's answer changes the picture, the new one fades in.
 */
export function TripScene({ scene, light, condition }: SceneProps) {
  const allowed = useMotionAllowed();
  const focused = useIsFocused();
  const moves = allowed && focused;
  const [shown, setShown] = useState(() => firstPicture({ scene, light, condition }));
  const now = withPicture(shown, { scene, light, condition });
  if (now !== shown) setShown(moves ? now : now.slice(-1));
  // one for all pictures, so a new one goes on from where the last one was
  const arrive = useRuns(moves, 0, 0, MOVES_MS);
  return (
    <View
      testID="trip-scene"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
    >
      {shown.map(({ id, props, news }, i) => (
        <ScenePicture
          key={id}
          {...props}
          moves={moves}
          news={news}
          arrive={arrive}
          fades={i > 0}
          onShown={() => setShown((all) => settled(all, id))}
        />
      ))}
    </View>
  );
}

function ScenePicture({
  scene,
  light,
  condition,
  moves,
  news,
  arrive,
  fades,
  onShown,
}: SceneProps & {
  moves: boolean | null;
  news: boolean;
  arrive: Animated.Value;
  fades: boolean;
  onShown: () => void;
}) {
  const { width } = useWindowDimensions();
  const drawn = useMemo(
    () =>
      drawScene({
        scene,
        light,
        condition,
        before: Math.max(0, Math.ceil(width) - BLOCK),
        mirrored: I18nManager.isRTL,
        fit: fitTo(width),
      }),
    [scene, light, condition, width],
  );
  const snow = condition === 'SNOW';
  const falls = moves && news && !!drawn.falling;
  // three tiles of rain at full speed, then a slow last one
  const fall = useRuns(falls, snow ? 0 : 3, 900, snow ? MOVES_MS : 1800);
  const twinkle = useRuns(moves && news && !!drawn.stars, 1, MOVES_MS / 2, MOVES_MS / 2);
  const from = (start: number) =>
    arrive.interpolate({ inputRange: [0, 1], outputRange: [start, 0] });

  const [opacity] = useState(() => new Animated.Value(fades ? 0 : 1));
  const shown = useEffectEvent(onShown);
  useEffect(() => {
    if (!fades) return;
    const fade = Animated.timing(opacity, {
      toValue: 1,
      duration: motion.slide.duration,
      useNativeDriver: true,
    });
    fade.start(({ finished }) => finished && shown());
    return () => fade.stop();
  }, [fades, opacity]);

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        {
          opacity,
          // the horizon's colour, for platforms that don't draw the gradient
          backgroundColor: drawn.sky[1],
          experimental_backgroundImage: `linear-gradient(${drawn.sky.join(', ')})`,
        },
      ]}
    >
      {drawn.stars && (
        <Layer
          xml={drawn.stars}
          move={{
            opacity: twinkle.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.35, 1] }),
          }}
        />
      )}
      {drawn.heavens && <Layer xml={drawn.heavens} />}
      {drawn.clouds && (
        <Layer xml={drawn.clouds} wide move={{ transform: [{ translateX: from(-24) }] }} />
      )}
      <Layer xml={drawn.scene} />
      <Layer
        xml={drawn.mover.svg}
        move={{
          transform: [
            { translateX: from(drawn.mover.from[0]) },
            { translateY: from(drawn.mover.from[1]) },
          ],
        }}
      />
      {drawn.mist && <Layer xml={drawn.mist} />}
      {drawn.falling && (
        <Layer
          xml={drawn.falling}
          wide
          move={{
            transform: [
              { translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [0, FALL] }) },
              {
                translateX: fall.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, snow ? 0 : -LEAN],
                }),
              },
            ],
          }}
        />
      )}
    </Animated.View>
  );
}

function Layer({
  xml,
  wide = false,
  move,
}: {
  xml: string;
  /** Drawn wider than the screen, as it moves sideways. */
  wide?: boolean;
  move?: ComponentProps<typeof Animated.View>['style'];
}) {
  const picture = useMemo(() => <SvgXml xml={xml} />, [xml]);
  // `right`, which React Native turns around for Hebrew: the block's far edge is the screen's
  const place = { position: 'absolute', bottom: 0, right: wide ? -MARGIN : 0 } as const;
  return move ? (
    <Animated.View style={[place, move]}>{picture}</Animated.View>
  ) : (
    <View style={place}>{picture}</View>
  );
}

const ICONS = {
  CLEAR: SunIcon,
  CLOUDY: CloudIcon,
  FOG: FogIcon,
  RAIN: RainIcon,
  SNOW: SnowIcon,
  STORM: StormIcon,
} satisfies Record<WeatherCondition, typeof SunIcon>;

export function WeatherIcon({
  condition,
  night,
  showers = false,
  color,
  size = 18,
}: {
  condition: WeatherCondition;
  night: boolean;
  /** Rain for only a part of the day. */
  showers?: boolean;
  color: string;
  size?: number;
}) {
  const Icon = condition === 'CLEAR' && night ? MoonIcon : showers ? ShowersIcon : ICONS[condition];
  return <Icon size={size} color={color} />;
}
