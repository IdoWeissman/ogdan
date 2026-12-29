import { useMemo, type CSSProperties } from 'react';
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

/** The drawn destination behind the overview's header: sky, landmark and weather (rules §2 · 10). */
export function TripScene({
  scene,
  light,
  condition,
}: {
  scene: SceneId;
  light: Light;
  condition: WeatherCondition | null;
}) {
  const mirrored = isRtl(useLocale());
  const reach = useMediaQuery('(min-width: 1024px)') ? WIDE : NARROW;
  const drawn = useMemo(
    () => drawScene({ scene, light, condition, mirrored, ...reach }),
    [scene, light, condition, mirrored, reach],
  );
  const moving = [
    [drawn.stars, 'motion-safe:animate-twinkle'],
    [drawn.heavens, ''],
    [drawn.clouds, 'moves motion-safe:animate-drift'],
    [drawn.scene, ''],
    [
      drawn.falling,
      condition === 'SNOW' ? 'moves motion-safe:animate-snow' : 'moves motion-safe:animate-rain',
    ],
  ] as const;
  return (
    <div
      aria-hidden="true"
      data-testid="trip-scene"
      data-scene={scene}
      className="scene pointer-events-none"
      style={
        {
          backgroundImage: `linear-gradient(${drawn.sky.join(', ')})`,
          '--scene-after': `${reach.after}px`,
        } as CSSProperties
      }
    >
      {moving.map(
        ([svg, motion], i) =>
          svg && (
            // our own drawing (lib/scenes), never text from the trip
            <div
              key={i}
              className={`scene-layer ${motion}`}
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
