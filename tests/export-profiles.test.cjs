const { test } = require('node:test');
const assert = require('node:assert/strict');
const utils = import('../editor/media-utils.js');
test('los perfiles reducen detalle antes que fluidez y no exportan silenciosamente a 5 fps', async () => {
  const { ANIMATION_PROFILES, animationFilter } = await utils;
  assert(ANIMATION_PROFILES.length >= 2);
  assert(ANIMATION_PROFILES.every(p => p.fps === 15));
  assert(ANIMATION_PROFILES.at(-1).detail < ANIMATION_PROFILES[0].detail);
  assert.match(animationFilter('format=rgba', ANIMATION_PROFILES.at(-1)), /scale=256:256,scale=512:512/);
  assert.doesNotMatch(animationFilter('format=rgba', ANIMATION_PROFILES[0]), /lutrgb/);
  assert(ANIMATION_PROFILES.at(-1).colorLevels < ANIMATION_PROFILES.at(-2).colorLevels);
  assert.match(animationFilter('format=rgba', ANIMATION_PROFILES.at(-1)), /lutrgb=r=round\(val\*31\/255\)/);
});
test('el arrastre acepta un visual y un audio en cualquier orden y rechaza selecciones ambiguas', async () => {
  const { classifyDroppedFiles } = await utils;
  const visual = { name: 'video.MP4' }, audio = { name: 'pista.wav' };
  assert.deepEqual(classifyDroppedFiles([audio, visual]), { visual, audio });
  assert.deepEqual(classifyDroppedFiles([audio]), { visual: null, audio });
  assert.throws(() => classifyDroppedFiles([visual, { name: 'otro.png' }]));
  assert.throws(() => classifyDroppedFiles([{ name: 'archivo.exe' }]));
});
