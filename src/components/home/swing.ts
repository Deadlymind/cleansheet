/**
 * The washing line as a string of points that pull on each other. A tug at one end runs along it as
 * a wave; the cloth leans behind and swings back. It only computes while something is still moving.
 *
 * It looks for elements with `data-point` (hang from that point) and `data-span` (reach from that
 * point to the next) and gives them `--dy` and `--ds`. The style sheet adds these to the shape at rest.
 */
const tension = 900;
const stiffness = 60;
const damping = 3.4;
const gravity = 90;
const air = 4.2;

export class Swing {
  private frame = 0;
  private before = 0;
  private lean = 0;
  private leaning = 0;
  private readonly lift: Float64Array;
  private readonly speed: Float64Array;
  private readonly points: HTMLElement[];
  private readonly spans: { element: HTMLElement; at: number; width: number }[];

  constructor(private readonly root: HTMLElement) {
    this.points = [...root.querySelectorAll<HTMLElement>("[data-point]")];
    this.spans = [...root.querySelectorAll<HTMLElement>("[data-span]")].map((element) => ({ element, at: Number(element.dataset.span), width: 1 }));
    const count = this.spans.reduce((most, { at }) => Math.max(most, at + 2), 2);
    this.lift = new Float64Array(count);
    this.speed = new Float64Array(count);
  }

  /** Pulls the line at its far end. 1 is a good tug. */
  tug(force: number): void {
    const last = this.speed.length - 1;
    this.speed[last] -= 210 * force;
    this.speed[last - 1] -= 120 * force;
    this.leaning = Math.max(-0.5, Math.min(0.5, this.leaning - 0.34 * force));
    if (this.frame) return;
    for (const span of this.spans) span.width = span.element.offsetWidth || 1;
    this.before = performance.now();
    this.frame = requestAnimationFrame(this.step);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.lift.fill(0);
    this.speed.fill(0);
    this.lean = 0;
    this.leaning = 0;
    this.write();
  }

  private readonly step = (now: number): void => {
    const { lift, speed } = this;
    const last = lift.length - 1;
    let rest = Math.min(48, now - this.before) / 1000;
    this.before = now;
    while (rest > 0) {
      const dt = Math.min(rest, 0.008);
      rest -= dt;
      for (let at = 0; at <= last; at += 1) {
        const left = at ? lift[at - 1] : 0;
        const right = at < last ? lift[at + 1] : 0;
        speed[at] += (tension * (left + right - 2 * lift[at]) - stiffness * lift[at] - damping * speed[at]) * dt;
      }
      for (let at = 0; at <= last; at += 1) lift[at] += speed[at] * dt;
      this.leaning += (-gravity * this.lean - air * this.leaning) * dt;
      this.lean += this.leaning * dt;
    }
    const moving = Math.abs(this.lean) > 0.0006 || Math.abs(this.leaning) > 0.006 || lift.some((value, at) => Math.abs(value) > 0.08 || Math.abs(speed[at]) > 1.5);
    if (!moving) {
      this.stop();
      return;
    }
    this.write();
    this.frame = requestAnimationFrame(this.step);
  };

  private write(): void {
    const { lift } = this;
    this.root.style.setProperty("--lean", this.lean.toFixed(4));
    for (const element of this.points) element.style.setProperty("--dy", `${lift[Number(element.dataset.point)].toFixed(2)}px`);
    for (const { element, at, width } of this.spans) {
      element.style.setProperty("--dy", `${lift[at].toFixed(2)}px`);
      element.style.setProperty("--ds", ((lift[at + 1] - lift[at]) / width).toFixed(5));
    }
  }
}
