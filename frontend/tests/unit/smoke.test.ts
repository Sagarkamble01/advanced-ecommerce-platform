import { describe, expect, it } from 'vitest';
import { siteConfig } from '../../src/config/site.js';

describe('Site Configuration', () => {
  it('defines brand and footer links', () => {
    expect(siteConfig.brand.name).toBe('Maison Lumière');
    expect(siteConfig.footer.legal.length).toBeGreaterThanOrEqual(2);
    expect(siteConfig.footer.social.length).toBeGreaterThanOrEqual(1);
  });
});
