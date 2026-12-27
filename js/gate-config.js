// Passwort-Sperre (siehe SECURITY.md). Erzeugt mit tools/make-gate.mjs – nicht von Hand ändern.
// Nur ein Prüfwert (PBKDF2-SHA-256), nicht das Passwort. Ändert sich id, fragen alle Geräte neu.
export const GATE = Object.freeze({
  id: 'hfpa0TTXCvhn',
  salt: '2/ugdgRdtCa624TzlL8a/A==',
  iter: 600000,
  hash: 'hfpa0TTXCvhniHV9BNh2EucJcW3mGL738t8niYe30YA=',
});
