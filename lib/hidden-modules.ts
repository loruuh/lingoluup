// Verb-Module vorübergehend ausgeblendet – auf false setzen, um sie überall wieder anzuzeigen
// (Modulauswahl und Zufallsvokabeln im Vokabelheft).
export const VERBS_HIDDEN = true;

export function isHiddenModule(moduleId: string): boolean {
  return VERBS_HIDDEN && moduleId.startsWith("verben-");
}
