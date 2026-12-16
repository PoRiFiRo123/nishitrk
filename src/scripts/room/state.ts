import type { Light } from '../../lib/light';
import type { Place } from './camera';
import type { CloseUp, Device, Rect, RoomRenderer, ScreenState } from './gl';
import { DAY, type Mix, type RGB } from './lights';

const screen = (): ScreenState => ({ a: 0, b: 0, fade: 0, to: 0 });

/** Everything that changes while someone looks around. */
export const state = {
  renderer: null as RoomRenderer | null,
  /** Where the visitor is. */
  at: 'hero' as Place,
  /** Seconds, from the page's own clock. */
  now: 0,
  /** Set to draw one more frame. */
  redraw: true,

  /** The light the visitor picked on the first screen. */
  pick: 'now' as Light | 'now',
  /** The scene the bulb plays, or 'hue' for a colour from the slider. */
  scene: null as string | null,
  hue: 210,
  /** null until someone touches the switch. */
  bulbOn: null as boolean | null,
  /** The bulb switched on at a stop that has its own light. */
  bulbHere: false,

  camera: null as Rect | null,
  /** A direct flight to another place, instead of walking there. */
  flight: null as { from: Rect; start: number; time: number } | null,
  parallax: [0, 0] as [number, number],
  parallaxTo: [0, 0] as [number, number],
  swing: 0,
  swingSpeed: 0,
  held: false,
  light: structuredClone(DAY.morning) as Mix,
  glow: { monitor: [0, 0, 0], frame: [0, 0, 0], phone: [0, 0, 0], bike: [0, 0, 0] } as Record<Device, RGB>,
  screens: { frame: screen(), phone: screen(), bike: screen(), monitor: screen() } as Record<
    Device,
    ScreenState
  >,
  closeUps: [] as CloseUp[],
  /** The project to show first at the next stop, when two share a device there. */
  wanted: '',
};

/** Fades a device to another of its pictures. */
export function show(device: Device, layer: number) {
  const s = state.screens[device];
  if (s.to === layer) return;
  if (s.fade > 0.5) s.a = s.b;
  s.b = layer;
  s.fade = 0.001;
  s.to = layer;
  state.redraw = true;
}
