import type { Button, Controls } from '../input/controls.ts';
import { el } from './dom.ts';
import { icon, type IconName } from './icons.ts';

const REACH = 54;

/** A stick that appears under your left thumb, and buttons for the right. */
export function touchPad(controls: Controls): HTMLElement {
  const knob = el('div', 'stick-knob');
  const base = el('div', 'stick', knob);
  const zone = el('div', 'stick-zone', base);
  let finger: number | null = null;
  let origin = { x: 0, y: 0 };

  const move = (e: PointerEvent): void => {
    const [dx, dy] = [e.clientX - origin.x, e.clientY - origin.y];
    const length = Math.hypot(dx, dy);
    const push = Math.min(1, length / REACH);
    const k = length > 0 ? (push * REACH) / length : 0;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    const strength = push < 0.18 ? 0 : Math.min(1, 0.4 + push * 0.8);
    Object.assign(controls.stick, length > 0 ? { x: (dx / length) * strength, y: (dy / length) * strength } : { x: 0, y: 0 });
  };
  const end = (e?: PointerEvent): void => {
    if (finger === null || (e && e.pointerId !== finger)) return;
    finger = null;
    base.style.left = '';
    base.style.top = '';
    base.classList.remove('held');
    knob.style.transform = '';
    Object.assign(controls.stick, { x: 0, y: 0 });
  };
  zone.addEventListener('pointerdown', (e) => {
    if (finger !== null) return;
    e.preventDefault();
    finger = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    const box = zone.getBoundingClientRect();
    origin = { x: e.clientX, y: e.clientY };
    base.style.left = `${e.clientX - box.left}px`;
    base.style.top = `${e.clientY - box.top}px`;
    base.classList.add('held');
    move(e);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === finger) move(e); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) zone.addEventListener(type, end);
  controls.onRelease = end;

  const pad = (name: Button, picture: IconName, label: string): HTMLElement => {
    const node = el('button', `pad pad-${name}`, icon(picture));
    node.setAttribute('aria-label', label);
    node.type = 'button';
    let repeat = 0;
    node.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      controls.mouse.used = false;
      controls.press(name);
      node.classList.add('down');
      if (name === 'attack') repeat = window.setInterval(() => controls.press('attack'), 90);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) node.addEventListener(type, () => { node.classList.remove('down'); clearInterval(repeat); });
    return node;
  };
  const root = el('div', 'touch', zone, pad('attack', 'claw', '할퀴기'), pad('dash', 'dash', '회피'), pad('power', 'rage', '분노'), pad('eat', 'fish', '먹기'), pad('swap', 'swap', '무기 교체'));
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  return root;
}
