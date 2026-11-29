// A fixed camera tour, so that pan and zoom speed can be compared between devices: the
// camera flies in and out of the cloud twice while moving sideways, for `duration` ms, and
// the time between frames is recorded.

/**
 * `moveCamera(x, y, distance)` places the camera; `box` is the cloud's {left, right, top,
 * bottom}. Resolves to {fps, frames, worst, median, slow, duration}: `slow` counts the frames
 * that took more than one and a half times the usual one (a frame the screen had to skip).
 */
export function runSpeedTest(scene, moveCamera, box, duration = 6000) {
  const drawContext = scene.getDrawContext();
  const far = drawContext.view.position[2];
  const near = far / 14;
  const reachX = (box.right - box.left) * 0.3, reachY = (box.top - box.bottom) * 0.3;

  return new Promise((resolve) => {
    const frames = [];
    let started = 0, last = 0;

    requestAnimationFrame(step);

    function step(now) {
      if (!started) {
        started = last = now;
      } else {
        frames.push(now - last);
        last = now;
      }
      const t = Math.min(1, (now - started) / duration);
      // In and out twice, on a logarithmic scale so that zooming feels even
      const zoom = 0.5 - 0.5 * Math.cos(t * Math.PI * 4);
      const distance = far * Math.pow(near / far, zoom);
      const x = Math.sin(t * Math.PI * 2) * reachX * zoom;
      const y = Math.sin(t * Math.PI * 6) * reachY * zoom;
      moveCamera(x, y, distance);

      if (t < 1) {
        requestAnimationFrame(step);
        return;
      }
      const sorted = frames.slice().sort((a, b) => a - b);
      const median = sorted[sorted.length >> 1] || 0;
      const total = frames.reduce((sum, v) => sum + v, 0);
      resolve({
        fps: frames.length / (total / 1000),
        frames: frames.length,
        worst: sorted[sorted.length - 1] || 0,
        median,
        slow: frames.filter((v) => v > median * 1.5).length,
        duration: total
      });
    }
  });
}
