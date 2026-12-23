import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const { ConsoleMobileTabBar } = await import('../src/components/console-ui/mobile-tab-bar.tsx');

test('the phone bar shows an icon and the name of each section, not two letters', async () => {
  const items = [{ id: 'setter', label: 'Setter studio', shortLabel: 'Setter', icon: 'pencil' }, { id: 'stats', label: 'Stats' }];
  const ui = await mount(ConsoleMobileTabBar, { activeId: 'setter', items, onSelect: () => {} }, () => answer({}));
  const buttons = [...ui.host.querySelectorAll('nav button')];
  assert.deepEqual(buttons.map((b) => b.textContent), ['Setter', 'Stats']);
  assert.ok(buttons.every((b) => b.querySelector('svg path')?.getAttribute('d')));
  await ui.unmount();
});
