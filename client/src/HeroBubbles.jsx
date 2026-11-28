import { useEffect, useRef } from "react";

const bubbles = [
  { id: "second", label: "upper bubble", period: 3080, rise: 15, sway: -10, tilt: -4, phase: .31 },
  { id: "largest", label: "largest bubble", period: 3450, rise: 19, sway: 9, tilt: 4, phase: .05 },
  { id: "middle", label: "middle bubble", period: 3010, rise: 14, sway: 7, tilt: 5, phase: -.25 },
  { id: "smallest", label: "smallest bubble", period: 2590, rise: 16, sway: 9, tilt: -5, phase: .24 },
  { id: "lower-right", label: "lower-right bubble", period: 2790, rise: 17, sway: -8, tilt: 5, phase: -.52 },
];

export default function HeroBubbles() {
  const fieldRef = useRef(null);

  useEffect(() => {
    const field = fieldRef.current;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const states = bubbles.map(profile => {
      const button = field.querySelector(`[data-bubble="${profile.id}"]`);
      return { profile, button, face: button.firstElementChild, hovered: false, tapUntil: 0, elapsed: 0, strength: 0 };
    });
    let frame = 0;
    let previousTime = 0;

    function reset(bubble) {
      bubble.tapUntil = 0;
      bubble.elapsed = 0;
      bubble.strength = 0;
      bubble.face.style.removeProperty("transform");
    }

    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      previousTime = 0;
      states.forEach(reset);
    }

    function schedule() {
      if (!frame && !reducedMotion.matches) frame = requestAnimationFrame(float);
    }

    function float(now) {
      if (reducedMotion.matches) {
        stop();
        return;
      }
      const delta = previousTime ? Math.min(now - previousTime, 40) : 16;
      previousTime = now;
      frame = 0;
      let moving = false;

      for (const bubble of states) {
        const active = bubble.hovered || now < bubble.tapUntil;
        if (!active && bubble.strength === 0) continue;

        const ease = 1 - Math.exp(-delta / (active ? 300 : 165));
        bubble.strength += (Number(active) - bubble.strength) * ease;
        if (!active && bubble.strength < .012) {
          reset(bubble);
          continue;
        }

        bubble.elapsed += delta;
        const { period, rise, sway, tilt, phase } = bubble.profile;
        const cycle = bubble.elapsed * 2 * Math.PI / period;
        const x = sway * (.82 * Math.sin(cycle + phase - .45) + .18 * Math.sin(cycle * .61)) * bubble.strength;
        const y = -rise * Math.cos(cycle + phase) * bubble.strength;
        const rotation = tilt * Math.sin(cycle + phase - .8) * bubble.strength;
        bubble.face.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${rotation.toFixed(2)}deg)`;
        moving = true;
      }

      if (moving) schedule();
      else previousTime = 0;
    }

    function updateMotionPreference() {
      if (reducedMotion.matches) stop();
      else if (states.some(bubble => bubble.hovered)) schedule();
    }

    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    for (const bubble of states) {
      bubble.button.addEventListener("pointerenter", event => {
        if (event.pointerType === "touch") return;
        bubble.hovered = true;
        schedule();
      }, options);
      bubble.button.addEventListener("pointerleave", event => {
        if (event.pointerType !== "touch") bubble.hovered = false;
      }, options);
      bubble.button.addEventListener("click", () => {
        if (bubble.hovered || reducedMotion.matches) return;
        bubble.tapUntil = performance.now() + bubble.profile.period;
        schedule();
      }, options);
    }
    reducedMotion.addEventListener("change", updateMotionPreference);

    return () => {
      listeners.abort();
      reducedMotion.removeEventListener("change", updateMotionPreference);
      stop();
    };
  }, []);

  return (
    <div className="dusk-bubbles" ref={fieldRef} role="group" aria-label="Floating bubbles">
      {bubbles.map(({ id, label }) => (
        <button key={id} className="dusk-bubble" data-bubble={id} type="button" aria-label={`Float the ${label}`}>
          <span className="dusk-bubble-face" aria-hidden="true"/>
        </button>
      ))}
    </div>
  );
}
