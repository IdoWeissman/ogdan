import type { SceneRequest } from './index';

export type SceneProps = Pick<SceneRequest, 'scene' | 'light' | 'condition'>;

/** A picture on the overview's scene. A new one fades in over the last, which then goes. */
export interface Picture {
  id: number;
  props: SceneProps;
  /** Its weather is news, so rain falls; a new light alone leaves everything at rest. */
  news: boolean;
}

export const firstPicture = (props: SceneProps): Picture[] => [{ id: 0, props, news: true }];

/** The pictures once `props` is what should show: the same list when it already does. */
export function withPicture(shown: Picture[], props: SceneProps): Picture[] {
  const top = shown.at(-1)!;
  const { scene, light, condition } = top.props;
  if (scene === props.scene && light === props.light && condition === props.condition) return shown;
  return [...shown, { id: top.id + 1, props, news: condition !== props.condition }];
}

/** Picture `id` covers the ones before it. */
export const settled = (shown: Picture[], id: number) => shown.filter((p) => p.id >= id);
