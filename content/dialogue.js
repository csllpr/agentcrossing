// A character's ordered lines are authored in Backstage. Older gardeners keep
// their original greeting, selected when the exchange begins.
export function dialogueLines(character, resident, target) {
  if (character?.dialogue?.length) return [...character.dialogue];
  if (resident.assignment?.type !== 'water') return ['Good to see you around town.'];
  return [
    target?.wet
      ? 'That should keep them happy for the afternoon.'
      : "I'm just taking some water over to the flowers.",
  ];
}

export const validLines = (lines) =>
  Array.isArray(lines) && lines.every((line) => typeof line === 'string' && line.trim());
