// One-off: generate illustrated agent avatars (DiceBear "Notionists", CC0) into public/avatars.
import fs from 'node:fs';
import { createAvatar } from '@dicebear/core';
import * as notionists from '@dicebear/notionists';

const AGENTS = ['ceo', 'lead', 'architect', 'ux', 'frontend', 'backend', 'qa', 'security', 'finance', 'support'];
const BG = ['c0aede', 'd1d4f9', 'b6e3f4', 'ffd5dc', 'ffdfbf', 'c1f4c5', 'fde68a', 'bae6fd', 'fbcfe8', 'ddd6fe'];
AGENTS.forEach((key, i) => {
  const svg = createAvatar(notionists, { seed: `daw-${key}`, backgroundColor: [BG[i]], radius: 50 }).toString();
  fs.writeFileSync(new URL(`../public/avatars/${key}.svg`, import.meta.url), svg);
});
console.log(`Generated ${AGENTS.length} avatars`);
