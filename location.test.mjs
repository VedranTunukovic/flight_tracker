import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const script = readFileSync(new URL('./tracker.js', import.meta.url), 'utf8');
const validation = script.slice(script.indexOf('function validCustomLocation'), script.indexOf('let live = []'));
function restore(settings) {
  const context = vm.createContext({ settings, location: { name: 'Detected' }, locationPresets: {
    glasgow: { name: 'Glasgow', point: [55.86515, -4.25763], zone: 'Europe/London' },
  } });
  vm.runInContext(validation, context);
  return context;
}
test('saved preset overrides automatic location on startup', () => {
  assert.equal(restore({ locationChoice: 'glasgow' }).location.name, 'Glasgow');
});
test('saved custom coordinates and timezone survive startup', () => {
  const customLocation = { name: 'Home', point: [45.8, 15.78], zone: 'Europe/Zagreb' };
  const context = restore({ locationChoice: 'custom', customLocation });
  assert.equal(context.location, customLocation);
});
test('invalid saved coordinates and timezone fall back to automatic', () => {
  for (const customLocation of [null,
    { name: 'Home', point: [NaN, 0], zone: 'UTC' },
    { name: 'Home', point: [86, 0], zone: 'UTC' },
    { name: 'Home', point: [0, 181], zone: 'UTC' },
    { name: 'Home', point: [0, 0], zone: 'Invalid/Zone' }]) {
    assert.equal(restore({ locationChoice: 'custom', customLocation }).settings.locationChoice, 'auto');
  }
});
test('late automatic lookup cannot overwrite a manual selection', async () => {
  const start = script.indexOf('async function useAutomaticLocation()');
  const end = script.indexOf('async function api(', start);
  let finish;
  const context = vm.createContext({ settings: { locationChoice: 'auto' }, locationRequest: 0,
    location: { name: 'Glasgow' }, api: () => new Promise(resolve => { finish = resolve; }) });
  vm.runInContext(script.slice(start, end), context);
  const pending = context.useAutomaticLocation();
  context.settings.locationChoice = 'glasgow';
  context.locationRequest++;
  finish({ name: 'London', lat: 51.5, lon: -0.12, timezone: 'Europe/London' });
  await pending;
  assert.equal(context.location.name, 'Glasgow');
});
