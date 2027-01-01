import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type RefObject,
} from 'react';
import type { WeatherCondition } from '../../gql/graphql';
import {
  CloudIcon,
  FogIcon,
  MoonIcon,
  RainIcon,
  ShowersIcon,
  SnowIcon,
  StormIcon,
  SunIcon,
} from '../../components/Icons';
import {
  BLOCK,
  drawScene,
  firstPicture,
  fitTo,
  settled,
  withPicture,
  type SceneProps,
} from '../../lib/scenes';
import { isRtl } from '../../lib/i18n/locale';
import { useLocale } from '../../lib/language';
import { useMediaQuery } from '../../lib/useMediaQuery';

/**
 * How far the drawing runs past its 390px block, which holds the landmark. Past `lg` the block
 * stands in from the edge, and wide screens need drawing on both sides of it.
 */
const NARROW = { before: 640, after: 0 };
const WIDE = { before: 1600, after: 900 };

const onResize = (changed: () => void) => {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
};
/** Only a page narrower than the block redraws as it is resized. */
const useFit = () =>
  fitTo(
    useSyncExternalStore(onResize, () =>
      Math.min(document.documentElement.clientWidth || BLOCK, BLOCK),
    ),
  );

/**
 * The drawn destination behind the overview's header: sky, landmark and weather (rules §2 · 10).
 * When the weather's answer changes the picture, the new one fades in over the old.
 */
export function TripScene({ scene, light, condition }: SceneProps) {
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [shown, setShown] = useState(() => firstPicture({ scene, light, condition }));
  const now = withPicture(shown, { scene, light, condition });
  if (now !== shown) setShown(still ? now.slice(-1) : now);
  const openedAt = useRef(0);
  useLayoutEffect(() => {
    openedAt.current = performance.now();
  }, []);
  return (
    <div
      aria-hidden="true"
      data-testid="trip-scene"
      data-scene={scene}
      className="scene pointer-events-none"
    >
      {shown.map(({ id, props, news }, i) => (
        <ScenePicture
          key={id}
          {...props}
          news={news}
          fades={i > 0}
          openedAt={openedAt}
          onShown={() => setShown((all) => settled(all, id))}
        />
      ))}
    </div>
  );
}

function ScenePicture({
  scene,
  light,
  condition,
  news,
  fades,
  openedAt,
  onShown,
}: SceneProps & {
  news: boolean;
  fades: boolean;
  openedAt: RefObject<number>;
  onShown: () => void;
}) {
  const picture = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // the first picture runs before `openedAt` is known, and is on time
    if (openedAt.current)
      picture.current?.style.setProperty(
        '--late',
        `${Math.round(openedAt.current - performance.now())}ms`,
      );
  }, [openedAt]);
  const mirrored = isRtl(useLocale());
  const reach = useMediaQuery('(min-width: 1024px)') ? WIDE : NARROW;
  const fit = useFit();
  const drawn = useMemo(
    () => drawScene({ scene, light, condition, mirrored, fit, ...reach }),
    [scene, light, condition, mirrored, fit, reach],
  );
  const arrives = 'motion-safe:animate-arrive';
  const falls = condition === 'SNOW' ? 'motion-safe:animate-snow' : 'motion-safe:animate-rain';
  const layers = [
    [drawn.stars, news ? 'motion-safe:animate-twinkle' : ''],
    [drawn.heavens, ''],
    [drawn.clouds, `moves ${arrives}`, [-24, 0]],
    [drawn.scene, ''],
    [drawn.mover.svg, arrives, drawn.mover.from],
    [drawn.mist, ''],
    [drawn.falling, `moves ${news ? falls : ''}`],
  ] as const;
  return (
    <div
      ref={picture}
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
                ({
                  '--from-x': `${from[0]}px`,
                  '--from-y': `${from[1]}px`,
                  // goes on from where the last picture was
                  animationDelay: 'var(--late, 0s)',
                } as CSSProperties)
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

export function WeatherIcon({
  condition,
  night,
  showers = false,
  size = 18,
}: {
  condition: WeatherCondition;
  night: boolean;
  /** Rain for only a part of the day. */
  showers?: boolean;
  size?: number;
}) {
  const Icon = condition === 'CLEAR' && night ? MoonIcon : showers ? ShowersIcon : ICONS[condition];
  return <Icon size={size} className="shrink-0" />;
}
