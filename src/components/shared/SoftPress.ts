// Use a single animation per target so rapid taps restart at the current scale.
const springs = new WeakMap<HTMLElement, Animation>();
export function softPress(target: HTMLElement, strength = 1) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const from = getComputedStyle(target).transform;
  springs.get(target)?.cancel();
  const squash = (x: number, y: number) => 'scale(' + (1 + strength*x) + ',' + (1 + strength*y) + ')';
  const anim = target.animate([
    { transform: from, offset: 0 },
    { transform: squash(.09, -.2), offset: .13 },
    { transform: squash(-.075, .13), offset: .32 },
    { transform: squash(.045, -.055), offset: .54 },
    { transform: squash(-.02, .026), offset: .73 },
    { transform: 'scale(1)', offset: 1 },
  ].map(frame => ({ ...frame, easing: 'cubic-bezier(.3,0,.25,1)' })), 530);
  springs.set(target, anim);
  anim.onfinish = () => springs.delete(target);
}
