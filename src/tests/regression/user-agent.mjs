import assert from 'node:assert/strict';
import test from 'node:test';
import { userAgentFields } from '../../client/services/UserAgent.js';

for (const [userAgent, browser, operatingSystem, device] of [
  ['Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0',
    'Firefox 120.0', 'Linux', ''],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    'Chrome 130.0.0.0', 'Windows 10', ''],
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
    'Mobile Safari 17.2', 'iOS 17.2', 'mobile Apple iPhone'],
  ['UnrecognizedFixture', '', '', '']
]) {
  test(`user log preserves the original agent and available labels for ${browser || 'an unknown browser'}`, () => {
    assert.deepEqual(userAgentFields(userAgent), { userAgent, browser, operatingSystem, device });
  });
}
