import { useMemo, useState, type CSSProperties } from 'react';
import type { WeatherCondition } from '../../gql/graphql';
import {
  CloudIcon,
  FogIcon,
  MoonIcon,
  RainIcon,
  SnowIcon,
  StormIcon,
  SunIcon,
} from '../../components/Icons';
import { drawScene, type Light, type SceneId } from '../../lib/scenes';
import { isRtl } from '../../lib/i18n/locale';
import { useLocale } from '../../lib/language';
import { useMediaQuery } from '../../lib/useMediaQuery';

/**
 * How far the drawing runs past its 390px block, which holds the landmark. Past `lg` the block
 * stands in from the edge, and wide screens need drawing on both sides of it.
 */
const NARROW = { before: 640, after: 0 };
const WIDE = { before: 1600, after: 900 };

interface SceneProps {
  scene: SceneId;
  light: Light;
  condition: WeatherCondition | null;
}

/**
 * The drawn destination behind the overview's header: sky, landmark and weather (rules §2 · 10).
 * When the weather's answer changes the picture, the new one fades in over the old.
 */
export function TripScene(props: SceneProps) {
  const key = `${props.scene} ${props.light} ${props.condition}`;
  const [shown, setShown] = useState<{ key: string; props: SceneProps }[]>([{ key, props }]);
  if (shown.at(-1)!.key !== key) setShown([shown.at(-1)!, { key, props }]);
  return (
    <div
      aria-hidden="true"
      data-testid="trip-scene"
      data-scene={props.scene}
      className="scene pointer-events-none"
    >
      {shown.map((s, i) => (
        <Picture
          key={s.key}
          {...s.props}
          fades={i > 0}
          onShown={() => setShown((now) => now.slice(-1))}
        />
      ))}
    </div>
  );
}

function Picture({
  scene,
  light,
  condition,
  fades,
  onShown,
}: SceneProps & { fades: boolean; onShown: () => void }) {
  const mirrored = isRtl(useLocale());
  const reach = useMediaQuery('(min-width: 1024px)') ? WIDE : NARROW;
  const drawn = useMemo(
    () => drawScene({ scene, light, condition, mirrored, ...reach }),
    [scene, light, condition, mirrored, reach],
  );
  const arrives = 'motion-safe:animate-drift';
  const layers = [
    [drawn.stars, 'motion-safe:animate-twinkle'],
    [drawn.heavens, ''],
    [drawn.clouds, `moves ${arrives}`, [-24, 0]],
    [drawn.scene, ''],
    [drawn.mover.svg, arrives, drawn.mover.from],
    [
      drawn.falling,
      condition === 'SNOW' ? 'moves motion-safe:animate-snow' : 'moves motion-safe:animate-rain',
    ],
  ] as const;
  return (
    <div
      className={`absolute inset-0 ${fades ? 'motion-safe:animate-fade-in' : ''}`}
      onAnimationEnd={(e) => {
        if (fades && e.target === e.currentTarget) onShown();
      }}
      style={
        {
          backgroundImage: `linear-gradient(${drawn.sky.join(', ')})`,
          '--scene-after': `${reach.after}px`,
        } as CSSProperties
      }
    >
      {layers.map(
        ([svg, motion, from], i) =>
          svg && (
            // our own drawing (lib/scenes), never text from the trip
            <div
              key={i}
              className={`scene-layer ${motion}`}
              style={
                from &&
                ({ '--from-x': `${from[0]}px`, '--from-y': `${from[1]}px` } as CSSProperties)
              }
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          ),
      )}
    </div>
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

export function WeatherIcon({ condition, night }: { condition: WeatherCondition; night: boolean }) {
  const Icon = condition === 'CLEAR' && night ? MoonIcon : ICONS[condition];
  return <Icon size={18} className="shrink-0" />;
}
