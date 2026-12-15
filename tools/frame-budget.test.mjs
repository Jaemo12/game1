import {test} from 'node:test';
import assert from 'node:assert/strict';
import {frameBudget} from '../public/frame-budget.js';

function feed(budget, fps, seconds) {
  for (let i=0; i<Math.round(fps*seconds); i++) budget.sample(1/fps);
}

test('a single hitch or a background tab does not reduce resolution', () => {
  const b = frameBudget();
  feed(b, 60, 3);
  b.sample(.2);
  feed(b, 60, 2);
  b.sample(5);
  feed(b, 60, 4);
  assert.equal(b.scale, 1);
});

test('sustained load drops in bounded steps, then recovers slowly', () => {
  const b = frameBudget();
  feed(b, 40, 3);
  assert.equal(b.scale, .875);
  feed(b, 35, 10);
  assert.equal(b.scale, .75);
  feed(b, 55, 12);
  assert.equal(b.scale, .75);
  feed(b, 60, 4);
  assert.equal(b.scale, .75);
  feed(b, 60, 18);
  assert.equal(b.scale, 1);
});

test('pause resets the measurement window and fixed restores full size', () => {
  const b = frameBudget();
  feed(b, 30, 2.4);
  b.reset();
  feed(b, 30, 2);
  assert.equal(b.scale, 1);
  feed(b, 30, 4);
  assert.equal(b.scale, .75);
  b.fullSize();
  assert.equal(b.scale, 1);
});
