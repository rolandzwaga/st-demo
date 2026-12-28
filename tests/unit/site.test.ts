import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pins } from '../../tools/toolchain/pins.ts';
import { renderPage } from '../../tools/web/site.ts';

test('the page gets the pinned versions, and an unknown placeholder is an error', () => {
  assert.equal(
    renderPage('NeoST @NEOST_VERSION@, EmuTOS @EMUTOS_VERSION@', pins),
    `NeoST ${pins.neost.version}, EmuTOS ${pins.emutos.version}`,
  );
  assert.throws(() => renderPage('@NEOST_VERSOIN@', pins), /unknown placeholder @NEOST_VERSOIN@/);
});
