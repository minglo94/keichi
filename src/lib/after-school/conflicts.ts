// READY runs may carry this explicitly accepted warning in the legacy status
// message field. Arbitrary errors must never be treated as deliverable notes.
const PREFIX = "備註：已確認接受時間重疊，仍按設定提醒。";
export function conflictNote(warnings: string[]) {
  return warnings.length ? PREFIX + "與課外活動重疊時課後班優先；兩類課後班重疊請協調出席安排；" + warnings.join("；") : null;
}
export function isAcceptedConflictNote(note: string | null) {
  return !!note && note.startsWith(PREFIX) && note.length > PREFIX.length;
}

import { TYPES, type Participant } from "./model";

export function afterSchoolOverlapWarnings(rows: Participant[]) {
  const groups = new Map<string, Set<string>>();
  for (const row of rows) {
    const key = `${row.className} #${row.number}`;
    const types = groups.get(key) ?? new Set<string>();
    types.add(TYPES[row.type].title);
    groups.set(key, types);
  }
  return [...groups].filter(([, types]) => types.size > 1).map(([student, types]) =>
    `${student} 同時安排「${[...types].sort().join("」及「")}」，時間重疊，請協調出席安排`,
  );
}
