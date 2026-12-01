// Checks which pictures have a ground, and so a shape. Run: node src/lib/repo/picture.test.mjs
import assert from 'node:assert/strict';
import { groundOf } from './picture.js';

const SIZE = 50;
// A picture of SIZE x SIZE pixels: `color(x, y)` gives [r, g, b, a] of each
function picture(color) {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) data.set(color(x, y), (y * SIZE + x) * 4);
  return data;
}
const inside = (x, y) => x >= 15 && x < 35 && y >= 15 && y < 35;

// A mark on nothing: the ground is what is see-through, whatever its color
let ground = groundOf(picture((x, y) => (inside(x, y) ? [200, 30, 30, 255] : [0, 0, 0, 0])), SIZE, SIZE);
assert.equal(ground(0, 0, 0, 0), true);
assert.equal(ground(200, 30, 30, 255), false);
assert.equal(ground(0, 0, 0, 255), false);

// A white mark on a black plate: the ground is the color of the corners, and what is near it
ground = groundOf(picture((x, y) => (inside(x, y) ? [255, 255, 255, 255] : [0, 0, 0, 255])), SIZE, SIZE);
assert.equal(ground(0, 0, 0, 255), true);
assert.equal(ground(30, 20, 10, 255), true);
assert.equal(ground(255, 255, 255, 255), false);
assert.equal(ground(60, 0, 0, 255), false);

// A photograph: its corners are of different colors, and it has no ground
assert.equal(groundOf(picture((x, y) => [x * 5, y * 5, 120, 255]), SIZE, SIZE), null);

console.log('picture.test: ok');
