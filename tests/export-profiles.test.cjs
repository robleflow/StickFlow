const { test } = require('node:test');
const assert = require('node:assert/strict');
const utils = import('../editor/media-utils.js');
test('los perfiles reducen detalle antes que fluidez, optimizan la animación y no posterizan colores', async () => {
  const { ANIMATION_PROFILES, animationFilter } = await utils;
  assert(ANIMATION_PROFILES.length >= 2);
  assert(ANIMATION_PROFILES.every(p => p.fps === 15));
  assert.equal(ANIMATION_PROFILES[0].codec, 'libwebp_anim');
  assert(ANIMATION_PROFILES.at(-1).detail < ANIMATION_PROFILES[0].detail);
  assert.match(animationFilter('format=rgba', ANIMATION_PROFILES.at(-1)), /scale=64:64.*scale=512:512/);
  for (const profile of ANIMATION_PROFILES) {
    assert.equal(profile.colorLevels, undefined);
    assert.doesNotMatch(animationFilter('format=rgba', profile), /lutrgb/);
  }
});
test('el arrastre acepta un visual y un audio en cualquier orden y rechaza selecciones ambiguas', async () => {
  const { classifyDroppedFiles } = await utils;
  const visual = { name: 'video.MP4' }, audio = { name: 'pista.wav' };
  assert.deepEqual(classifyDroppedFiles([audio, visual]), { visual, audio });
  assert.deepEqual(classifyDroppedFiles([audio]), { visual: null, audio });
  assert.throws(() => classifyDroppedFiles([visual, { name: 'otro.png' }]));
  assert.throws(() => classifyDroppedFiles([{ name: 'archivo.exe' }]));
});
