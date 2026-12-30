import { UAParser } from 'ua-parser-js';

const label = (...parts) => parts.filter(Boolean).join(' ');

export function userAgentFields(userAgent) {
  const { device, os, browser } = UAParser(userAgent);
  return {
    userAgent,
    device: label(device.type, device.vendor, device.model),
    operatingSystem: label(os.name, os.version),
    browser: label(browser.name, browser.version)
  };
}
