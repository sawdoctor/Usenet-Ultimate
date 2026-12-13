/** Adapted from contributor PR #12 (@mxttbennett).
 * Deployment identity is resolved once at startup so the manifest and
 * autoplay groups cannot diverge during a settings update.
 * No generated identity or network requests; existing defaults stay intact.
 */
import { configData } from '../config/schema.js';

type IdentityConfig = { addonId?: string; addonName?: string; bingeGroup?: string };
type IdentityEnv = { ADDON_ID?: string; ADDON_NAME?: string; BINGE_GROUP?: string };

function nonempty(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function resolveAddonIdentity(cfg: IdentityConfig, env: IdentityEnv) {
  return Object.freeze({
    id: nonempty(env.ADDON_ID) ?? nonempty(cfg.addonId) ?? 'com.usenetultimate.addon',
    name: nonempty(env.ADDON_NAME) ?? nonempty(cfg.addonName) ?? 'Usenet Ultimate',
    bingeGroup: nonempty(env.BINGE_GROUP) ?? nonempty(cfg.bingeGroup) ?? 'usenetultimate',
  });
}

export const addonIdentity = resolveAddonIdentity(configData, {
  ADDON_ID: process.env.ADDON_ID, ADDON_NAME: process.env.ADDON_NAME,
  BINGE_GROUP: process.env.BINGE_GROUP,
});
