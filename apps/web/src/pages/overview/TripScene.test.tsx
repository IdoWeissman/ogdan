import { render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { setLocale } from '../../lib/i18n/locale';
import { TripScene } from './TripScene';

describe('TripScene', () => {
  afterEach(() => act(() => setLocale('en')));

  const layers = (scene: HTMLElement) => [...scene.children].map((c) => c.className);

  it('is hidden from screen readers and moves only when motion is welcome', () => {
    const { getByTestId } = render(<TripScene scene="paris" light="day" condition="SNOW" />);
    const scene = getByTestId('trip-scene');
    expect(scene.getAttribute('aria-hidden')).toBe('true');
    const moving = layers(scene).filter((c) => c.includes('animate-'));
    expect(moving).toHaveLength(2); // clouds and snow
    expect(moving.every((c) => c.includes('motion-safe:animate-'))).toBe(true);
  });

  it('turns around in Hebrew', () => {
    const { getByTestId } = render(<TripScene scene="paris" light="night" condition={null} />);
    expect(getByTestId('trip-scene').innerHTML).not.toContain('scale(-1 1)');
    act(() => setLocale('he'));
    expect(getByTestId('trip-scene').innerHTML).toContain('scale(-1 1)');
  });
});
