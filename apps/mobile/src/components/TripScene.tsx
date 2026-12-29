import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  I18nManager,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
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
import type { WeatherCondition } from '../gql/graphql';
import { CloudIcon, FogIcon, MoonIcon, RainIcon, SnowIcon, StormIcon, SunIcon } from './Icons';

/** Runs 0 → 1 for as long as `on`, there and back or over again. Native driver: no work in JS. */
function useLoop(on: boolean, duration: number, back = false) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on) return;
    const to = (toValue: number) =>
      Animated.timing(value, {
        toValue,
        duration,
        easing: back ? Easing.inOut(Easing.ease) : Easing.linear,
        useNativeDriver: true,
      });
    const loop = Animated.loop(back ? Animated.sequence([to(1), to(0)]) : to(1));
    loop.start();
    return () => {
      loop.stop();
      value.setValue(0);
    };
  }, [on, duration, back, value]);
  return value;
}

/** Like `useReduceMotion`, but re-renders: a loop has no next start to read the setting at. */
function useMotionAllowed() {
  const [allowed, setAllowed] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (live.current) setAllowed(!on);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => setAllowed(!on));
    return () => {
      live.current = false;
      sub?.remove();
    };
  }, []);
  return allowed;
}

/**
 * The drawn destination behind the overview's header: sky, landmark and weather (rules §2 · 10),
 * the same drawings as the web's. It fills its parent and stands on the parent's bottom, so the
 * sky grows with the text.
 */
export function TripScene({
  scene,
  light,
  condition,
}: {
  scene: SceneId;
  light: Light;
  condition: WeatherCondition | null;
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
      }),
    [scene, light, condition, width],
  );
  const focused = useIsFocused();
  const moves = useMotionAllowed() && focused;
  const snow = condition === 'SNOW';
  const drift = useLoop(moves && !!drawn.clouds, 40_000, true);
  const twinkle = useLoop(moves && !!drawn.stars, 4000, true);
  const fall = useLoop(moves && !!drawn.falling, snow ? 9000 : 900);

  return (
    <View
      testID="trip-scene"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        {
          overflow: 'hidden',
          // the horizon's colour, for platforms that don't draw the gradient
          backgroundColor: drawn.sky[1],
          experimental_backgroundImage: `linear-gradient(${drawn.sky.join(', ')})`,
        },
      ]}
    >
      {drawn.stars && (
        <Layer
          xml={drawn.stars}
          motion={{
            opacity: twinkle.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }),
          }}
        />
      )}
      {drawn.heavens && <Layer xml={drawn.heavens} />}
      {drawn.clouds && (
        <Layer
          xml={drawn.clouds}
          wide
          motion={{
            transform: [
              { translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-24, 24] }) },
            ],
          }}
        />
      )}
      <Layer xml={drawn.scene} />
      {drawn.falling && (
        <Layer
          xml={drawn.falling}
          wide
          motion={{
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
    </View>
  );
}

function Layer({
  xml,
  wide = false,
  motion,
}: {
  xml: string;
  /** Drawn wider than the screen, as it moves sideways. */
  wide?: boolean;
  motion?: ComponentProps<typeof Animated.View>['style'];
}) {
  const picture = useMemo(() => <SvgXml xml={xml} />, [xml]);
  // `right`, which React Native turns around for Hebrew: the block's far edge is the screen's
  const place = { position: 'absolute', bottom: 0, right: wide ? -MARGIN : 0 } as const;
  return motion ? (
    <Animated.View style={[place, motion]}>{picture}</Animated.View>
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
