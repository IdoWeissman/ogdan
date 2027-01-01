import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { setLocale } from '../../lib/i18n/locale';
import { TripScene } from './TripScene';

describe('TripScene', () => {
  afterEach(() => act(() => setLocale('en')));

  const layers = (scene: HTMLElement) =>
    [...scene.lastElementChild!.children].map((c) => c.className);

  it('is hidden from screen readers and moves only when motion is welcome', () => {
    const { getByTestId } = render(<TripScene scene="paris" light="day" condition="SNOW" />);
    const scene = getByTestId('trip-scene');
    expect(scene.getAttribute('aria-hidden')).toBe('true');
    const moving = layers(scene).filter((c) => c.includes('animate-'));
    expect(moving).toHaveLength(3); // clouds, the balloon and snow
    expect(moving.every((c) => c.includes('motion-safe:animate-'))).toBe(true);
  });

  // jsdom has no AnimationEvent, so React listens for the prefixed name there
  const animationEnd = (el: Element) =>
    fireEvent(el, new Event('webkitAnimationEnd', { bubbles: true }));

  it("fades in over the old picture when the weather's answer comes, then drops it", () => {
    const { getByTestId, rerender } = render(
      <TripScene scene="paris" light="day" condition={null} />,
    );
    const scene = getByTestId('trip-scene');
    expect(scene.children).toHaveLength(1);
    expect(scene.lastElementChild!.className).not.toContain('fade-in');
    rerender(<TripScene scene="paris" light="day" condition="RAIN" />);
    expect(scene.children).toHaveLength(2);
    expect(scene.lastElementChild!.className).toContain('motion-safe:animate-fade-in');
    animationEnd(scene.lastElementChild!.lastElementChild!); // the rain's own end
    expect(scene.children).toHaveLength(2);
    animationEnd(scene.lastElementChild!);
    expect(scene.children).toHaveLength(1);
  });

  it('is drawn smaller on a page narrower than its block, and again when that changes', () => {
    const width = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(195);
    const { container } = render(<TripScene scene="paris" light="day" condition={null} />);
    const height = () => container.querySelector('svg')!.getAttribute('height');
    expect(height()).toBe('230');
    width.mockReturnValue(1280);
    fireEvent(window, new Event('resize'));
    expect(height()).toBe('460');
    width.mockRestore();
  });

  it('turns around in Hebrew', () => {
    const { getByTestId } = render(<TripScene scene="paris" light="night" condition={null} />);
    expect(getByTestId('trip-scene').innerHTML).not.toContain('scale(-1 1)');
    act(() => setLocale('he'));
    expect(getByTestId('trip-scene').innerHTML).toContain('scale(-1 1)');
  });
});
