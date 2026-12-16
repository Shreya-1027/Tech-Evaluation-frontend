const colorsByClient = new Map<string, string>();
const usedColors = new Set<string>();

function hashClientName(name: string): number {
  let hash = 2166136261;
  for (let index = 0; index < name.length; index += 1) {
    hash ^= name.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getClientColor(clientName: string): string {
  const normalizedName = clientName.trim().replace(/\s+/g, ' ').toLowerCase();
  const assignedColor = colorsByClient.get(normalizedName);
  if (assignedColor) return assignedColor;

  const hash = hashClientName(normalizedName);
  const colorCount = 360 * 19 * 17;
  const startIndex = hash % colorCount;
  let color = '';

  for (let offset = 0; offset < colorCount; offset += 1) {
    const colorIndex = (startIndex + offset) % colorCount;
    const hue = colorIndex % 360;
    const saturation = 62 + (Math.floor(colorIndex / 360) % 19);
    const lightness = 38 + Math.floor(colorIndex / (360 * 19));
    const candidateColor = `hsl(${hue} ${saturation}% ${lightness}%)`;
    if (!usedColors.has(candidateColor)) {
      color = candidateColor;
      break;
    }
  }

  if (!color) throw new Error('No unused client colors remain.');

  colorsByClient.set(normalizedName, color);
  usedColors.add(color);
  return color;
}
