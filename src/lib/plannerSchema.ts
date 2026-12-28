/**
 * Validation constants synchronized verbatim with firebase-blueprint.json
 * and firestore.rules so client mutations never violate security constraints.
 */
export const BLUEPRINT_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  displayNameMaxLength: 100,
  pinPattern: /^[0-9]{4}$/,
  pinHashPattern: /^[a-f0-9]{64}$/,
  isoDatePattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  reflectionTimePattern: /^([01][0-9]|2[0-3]):[0-5][0-9]$/,
  taskTitleMaxLength: 200,
  taskTimeMaxLength: 10,
  taskRepeatMaxLength: 40,
  taskPeopleMaxCount: 10,
  taskPersonMaxLength: 60,
  journalTitleMaxLength: 160,
  journalTextMaxLength: 5000,
  reflectionTextMaxLength: 3000,
  dateLabelMaxLength: 60,
  sketchMaxLength: 250000,
  sketchPattern: /^data:image\/png;base64,[A-Za-z0-9+/=]+$/,
} as const;

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, BLUEPRINT_LIMITS.idMaxLength);
  return cleaned || `doc_${Date.now()}`;
}

export function sanitizeSketchForCloud(dataUrl?: string): string | undefined {
  if (!dataUrl) return undefined;
  if (
    dataUrl.length <= BLUEPRINT_LIMITS.sketchMaxLength &&
    BLUEPRINT_LIMITS.sketchPattern.test(dataUrl)
  ) {
    return dataUrl;
  }
  return undefined;
}
