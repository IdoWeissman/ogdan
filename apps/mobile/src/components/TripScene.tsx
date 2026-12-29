import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useMemo, useState, type ComponentProps } from 'react';
import { Animated, Easing, I18nManager, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  BLOCK,
  drawScene,
  FALL,
  LEAN,
  MARGIN,
  type Light,
  type SceneId,
} from '../../../web/src/lib/scenes';
import { motion } from '../theme/tokens';
import { useMotionAllowed } from '../lib/useReduceMotion';
import type { WeatherCondition } from '../gql/graphql';
import { CloudIcon, FogIcon, MoonIcon, RainIcon, SnowIcon, StormIcon, SunIcon } from './Icons';

/** The scene moves for this long when the screen opens, then rests (rules §1.8). */
const MOVES_MS = 5000;
const SETTLE = Easing.out(Easing.quad);

/**
 * Each run goes 0 → 1 and rests at 1; the last one slows down. Native driver: no work in JS.
 * Without motion it is at rest from the start.
 */
function useRuns(on: boolean, linearRuns: number, runMs: number, lastMs: number) {
  const [value] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!on) return;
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
    return () => {
      all.stop();
      value.setValue(1);
    };
  }, [on, linearRuns, runMs, lastMs, value]);
  return value;
}

interface SceneProps {
  scene: SceneId;
  light: Light;
  condition: WeatherCondition | null;
}

/**
 * The drawn destination behind the overview's header: sky, landmark and weather (rules §2 · 10),
 * the same drawings as the web's. It fills its parent and stands on the parent's bottom, so the
 * sky grows with the text.
 */
export function TripScene(props: SceneProps) {
  const key = `${props.scene} ${props.light} ${props.condition}`;
  const [shown, setShown] = useState<{ key: string; props: SceneProps }[]>([{ key, props }]);
  if (shown.at(-1)!.key !== key) setShown([shown.at(-1)!, { key, props }]);
  return (
    <View
      testID="trip-scene"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
    >
      {shown.map((s, i) => (
        <Picture
          key={s.key}
          {...s.props}
          fades={i > 0}
          onShown={() => setShown((now) => now.slice(-1))}
        />
      ))}
    </View>
  );
}

function Picture({
  scene,
  light,
  condition,
  fades,
  onShown,
}: SceneProps & { fades: boolean; onShown: () => void }) {
  const { width } = useWindowDimensions();
  const drawn = useMemo(
    () =>
      drawScene({
        scene,
        light,
        condition,
        before: Math.max(0, Math.ceil(width) - BLOCK),
        mirrored: I18nManager.isRTL,
      }),
    [scene, light, condition, width],
  );
  const focused = useIsFocused();
  const moves = useMotionAllowed() && focused;
  const snow = condition === 'SNOW';
  const arrive = useRuns(moves, 0, 0, MOVES_MS);
  // one tile of rain every 0.9s, then a slow last one
  const rain = useRuns(moves && !!drawn.falling && !snow, 3, 900, 1800);
  const twinkle = useRuns(moves && !!drawn.stars, 1, MOVES_MS / 2, MOVES_MS / 2);
  const fall = snow ? arrive : rain;
  const from = (start: number) =>
    arrive.interpolate({ inputRange: [0, 1], outputRange: [start, 0] });

  const [opacity] = useState(() => new Animated.Value(fades ? 0 : 1));
  const shown = useEffectEvent(onShown);
  useEffect(() => {
    if (!fades) return;
    if (!moves) {
      opacity.setValue(1);
      shown();
      return;
    }
    const fade = Animated.timing(opacity, {
      toValue: 1,
      duration: motion.slide.duration,
      useNativeDriver: true,
    });
    fade.start(({ finished }) => finished && shown());
    return () => fade.stop();
    // the picture fades in once, whatever the motion setting does later
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  color,
}: {
  condition: WeatherCondition;
  night: boolean;
  color: string;
}) {
  const Icon = condition === 'CLEAR' && night ? MoonIcon : ICONS[condition];
  return <Icon size={18} color={color} />;
}
