import React, { useEffect, useRef, useState } from 'react';
import { localDay, newYearFrom, previewFestival } from '../lib/newYear';

/**
 * The "ivory and gold" New Year look of the top bar: gold fireworks behind, a small gyroscope,
 * the greeting with flipping year digits, a light sweep and a gentle tilt. Everything decorative ignores the pointer.
 */

/** Asks the Festival API whether a New Year is on. `checked` turns true once there is an answer (or none can be had). */
export function useNewYear(apiUrl: string, app: string): { year: string | null; checked: boolean } {
  const [state, setState] = useState<{ year: string | null; checked: boolean }>({ year: null, checked: false });
  useEffect(() => {
    let active = true;
    let day = '';
    const controller = new AbortController();
    const check = async () => {
      const date = localDay();
      if (date === day) return;
      day = date;
      const preview = previewFestival(window.location.search, window.location.hash);
      // Previewing some other festival: leave the screen to it, even while a New Year is really on.
      if (preview && !preview.startsWith('new-year')) { setState({ year: null, checked: true }); return; }
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      try {
        const query = new URLSearchParams({ app, date, ...(preview ? { festival: preview } : {}) });
        const res = await fetch(`${apiUrl.replace(/\/+$/, '')}/api/festival?${query}`, { signal: controller.signal, credentials: 'omit' });
        const reply = res.ok ? await res.json() : null;
        if (active) setState({ year: newYearFrom(reply), checked: true });
      } catch {
        day = '';
        if (active) setState({ year: null, checked: true });
      } finally {
        window.clearTimeout(timeout);
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), 60000);
    return () => { active = false; window.clearInterval(timer); controller.abort(); };
  }, [apiUrl, app]);
  return state;
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const GOLD = ['#c29a45', '#d9b86c', '#b8860b', '#e3c67c'];
interface Spark { cx: number; cy: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; color: string }

/** Thin gold fireworks: each burst is a sphere of sparks seen in perspective, so the near ones look bigger. */
function Fireworks() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || reducedMotion()) return;
    let width = 0, height = 0, frame = 0, last = 0, sinceBurst = 1500;
    let sparks: Spark[] = [];
    const size = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth; height = canvas.clientHeight;
      canvas.width = width * ratio; canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    const burst = () => {
      // Mostly to the sides, so the greeting in the middle stays clear.
      const side = Math.random() < 0.5 ? 0.06 + Math.random() * 0.24 : 0.7 + Math.random() * 0.24;
      const cx = width * side, cy = height * (0.3 + Math.random() * 0.4);
      const color = GOLD[Math.floor(Math.random() * GOLD.length)];
      const speed = 38 + Math.random() * 20;
      for (let i = 0; i < 56; i++) {
        const up = Math.random() * 2 - 1, around = Math.random() * Math.PI * 2, flat = Math.sqrt(1 - up * up);
        sparks.push({ cx, cy, x: 0, y: 0, z: 0, vx: flat * Math.cos(around) * speed, vy: up * speed, vz: flat * Math.sin(around) * speed, life: 1, color });
      }
    };
    const draw = (now: number) => {
      frame = window.requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      if (!width) return;
      sinceBurst += dt * 1000;
      if (sinceBurst >= 1500) { sinceBurst = 0; burst(); }
      ctx.clearRect(0, 0, width, height);
      sparks = sparks.filter((s) => (s.life -= dt / 1.4) > 0);
      for (const s of sparks) {
        s.vx *= 0.97; s.vz *= 0.97; s.vy = s.vy * 0.97 + 9 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        const depth = 60 / (60 + s.z); // perspective: nearer (negative z) is larger
        ctx.globalAlpha = Math.max(0, s.life) * 0.85;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.cx + s.x * depth, s.cy + s.y * depth, 1.45 * depth * depth, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const start = () => { if (!frame && !document.hidden) { last = 0; frame = window.requestAnimationFrame(draw); } };
    const stop = () => { window.cancelAnimationFrame(frame); frame = 0; };
    const visibility = () => (document.hidden ? stop() : start());
    const observer = new ResizeObserver(size);
    observer.observe(canvas);
    size(); start();
    document.addEventListener('visibilitychange', visibility);
    return () => { stop(); observer.disconnect(); document.removeEventListener('visibilitychange', visibility); };
  }, []);
  return <canvas ref={ref} className="ny-canvas" />;
}

/** A very slight 3D tilt of the bar that follows the mouse, with the greeting moving a touch more. */
export function useNewYearTilt<T extends HTMLElement>(on: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !on || reducedMotion()) return;
    const move = (e: MouseEvent) => {
      const box = el.getBoundingClientRect();
      const x = (e.clientX - box.left) / box.width - 0.5, y = (e.clientY - box.top) / box.height - 0.5;
      el.style.setProperty('--ny-rx', `${(-y * 5).toFixed(2)}deg`);
      el.style.setProperty('--ny-ry', `${(x * 2.4).toFixed(2)}deg`);
      el.style.setProperty('--ny-px', `${(x * 8).toFixed(1)}px`);
    };
    const leave = () => ['--ny-rx', '--ny-ry', '--ny-px'].forEach((name) => el.style.removeProperty(name));
    el.addEventListener('mousemove', move);
    el.addEventListener('mouseleave', leave);
    return () => { el.removeEventListener('mousemove', move); el.removeEventListener('mouseleave', leave); leave(); };
  }, [on]);
  return ref;
}

/** Fireworks, light sweep and the gold line: place inside a positioned, isolated bar. */
export function NewYearBackdrop() {
  useEffect(() => {
    if (document.getElementById('ny-font')) return;
    const link = document.createElement('link');
    link.id = 'ny-font';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,700;1,700&display=swap';
    document.head.appendChild(link);
  }, []);
  return (
    <div className="ny-layer" aria-hidden="true">
      <style>{CSS}</style>
      <Fireworks />
      <span className="ny-sweep" />
      <span className="ny-line" />
    </div>
  );
}

/** Gyroscope, "Happy New Year" and the year. */
export function NewYearGreeting({ year, className = '' }: { year: string; className?: string }) {
  return (
    <div className={'ny-greeting ' + className} role="img" aria-label={`Happy New Year ${year}`}>
      <span className="ny-gyro" aria-hidden="true"><i /><i /><i /><b /></span>
      <span className="ny-rule ny-rule-left" aria-hidden="true" />
      <span className="ny-words" aria-hidden="true">Happy New Year</span>
      <span className="ny-year" aria-hidden="true">{year.split('').map((d, i) => <span key={i} className="ny-digit" style={{ animationDelay: `${i * 0.14}s` }}>{d}</span>)}</span>
      <span className="ny-rule ny-rule-right" aria-hidden="true" />
    </div>
  );
}

const CSS = `
.ny-bar{background:linear-gradient(100deg,#fffdf8,#fbf5e8 50%,#fffdf8)!important;border:1px solid #eadfc4!important;box-shadow:0 4px 18px rgba(151,114,42,.14);backdrop-filter:none!important;
  transform:perspective(900px) rotateX(var(--ny-rx,0deg)) rotateY(var(--ny-ry,0deg));transition:transform .25s ease-out}
.ny-layer{position:absolute;inset:0;z-index:-1;overflow:hidden;pointer-events:none}
.ny-canvas{position:absolute;inset:0;width:100%;height:100%}
.ny-line{position:absolute;left:0;right:0;bottom:0;height:1.5px;background:linear-gradient(90deg,transparent,#c29a45 22%,#e3c67c 50%,#c29a45 78%,transparent)}
.ny-sweep{position:absolute;top:0;bottom:0;left:0;width:22%;transform:translateX(-130%) skewX(-18deg);background:linear-gradient(90deg,transparent,rgba(255,255,255,.85),rgba(227,198,124,.28),transparent);animation:ny-sweep 7s ease-in-out infinite}
.ny-greeting{display:flex;align-items:center;justify-content:center;gap:.6rem;pointer-events:none;white-space:nowrap;line-height:1;transform:translateX(var(--ny-px,0px));transition:transform .25s ease-out}
.ny-words,.ny-year{font-family:'Cormorant Garamond',Georgia,serif;font-weight:700;font-size:clamp(18px,5vw,23px)}
.ny-words{font-style:italic;color:#1d1a2e}
.ny-year{color:#97722a;letter-spacing:.18em;display:inline-flex;perspective:200px;margin-right:-.18em}
.ny-digit{display:inline-block;transform-origin:50% 55%;animation:ny-flip 6s ease-in-out infinite both}
.ny-rule{width:42px;height:1.5px}
.ny-rule-left{background:linear-gradient(90deg,transparent,#c29a45)}
.ny-rule-right{background:linear-gradient(90deg,#c29a45,transparent)}
.ny-gyro{position:relative;width:30px;height:30px;transform-style:preserve-3d;animation:ny-turn 11s linear infinite}
.ny-gyro i{position:absolute;inset:0;border-radius:50%;border:1.2px solid #c29a45}
.ny-gyro i:nth-child(2){transform:rotateX(70deg);border-color:#e3c67c;animation:ny-ring-x 5s linear infinite}
.ny-gyro i:nth-child(3){transform:rotateY(70deg);border-color:#97722a;animation:ny-ring-y 7s linear infinite}
.ny-gyro b{position:absolute;left:12px;top:12px;width:6px;height:6px;border-radius:50%;background:#fff3cf;box-shadow:0 0 8px 3px rgba(227,198,124,.95)}
@keyframes ny-sweep{0%{transform:translateX(-130%) skewX(-18deg)}45%,100%{transform:translateX(620%) skewX(-18deg)}}
@keyframes ny-flip{0%{transform:rotateX(-92deg);opacity:0}9%,100%{transform:rotateX(0);opacity:1}}
@keyframes ny-turn{to{transform:rotateX(360deg) rotateY(360deg)}}
@keyframes ny-ring-x{to{transform:rotateX(430deg)}}
@keyframes ny-ring-y{to{transform:rotateY(430deg)}}
@media (max-width:899px){.ny-greeting{gap:.45rem}.ny-rule{width:24px}}
@media (max-width:599px){.ny-gyro,.ny-rule{display:none}}
@media (prefers-reduced-motion:reduce){.ny-bar,.ny-greeting{transform:none!important;transition:none}.ny-sweep,.ny-canvas{display:none}.ny-digit,.ny-gyro,.ny-gyro i{animation:none!important}}
`;

/** Computers have no top bar of their own, so during New Year a slim one carries the greeting. */
export function NewYearDesktopBar({ year }: { year: string }) {
  const ref = useNewYearTilt<HTMLElement>(true);
  return (
    <header ref={ref} className="ny-bar hidden md:flex relative isolate shrink-0 h-[54px] items-center justify-center px-4 print:hidden">
      <NewYearBackdrop />
      <NewYearGreeting year={year} />
    </header>
  );
}
