import { createEriseVoogaPageOverride } from "./erise-vooga.mjs";
import { createShizumiOtoPageOverride } from "./shizumi-oto.mjs";

const overrideFactories = new Map([
  ["shizumi-oto", createShizumiOtoPageOverride],
  ["erise-vooga", createEriseVoogaPageOverride]
]);

export function resolveCharacterPageOverride(character, helpers) {
  const createOverride = overrideFactories.get(character.id);
  return createOverride ? createOverride({ character, ...helpers }) : {};
}
