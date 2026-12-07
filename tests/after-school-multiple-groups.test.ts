import test from "node:test";
import assert from "node:assert/strict";
import { resolveParticipants } from "../src/lib/after-school/policy";
import { afterSchoolOverlapWarnings, conflictNote, isAcceptedConflictNote } from "../src/lib/after-school/conflicts";
import { reminderGroups } from "../src/lib/after-school/reminders";
import { studentAfterSchoolBody } from "../src/lib/after-school/student-body";

test("one student can join both groups with a warning and one combined reminder per stage", () => {
  const row = { className: "1A", number: "08", type: "TOOL_UP" as const };
  const resolved = resolveParticipants([row, { ...row, type: "POSITIVE" }, row], [
    { ...row, classId: "class", studentId: "student", role: "STUDENT" },
  ]);
  assert.deepEqual(resolved.errors, []);
  assert.equal(resolved.rows.length, 2);
  const warnings = afterSchoolOverlapWarnings(resolved.rows);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /時間重疊/);
  assert.equal(isAcceptedConflictNote(conflictNote(warnings)), true);
  const reminders = reminderGroups("2026-12-07", resolved.rows);
  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].groupType, "MULTIPLE");
  assert.match(reminders[0].payload.body, /303室/);
  assert.match(reminders[0].payload.body, /304室/);
  assert.match(reminders[0].payload.body, /確認出席安排/);
  const body = studentAfterSchoolBody({ date: "2026-12-07", participants: resolved.rows });
  assert.equal(body.split("1A #08").length - 1, 2);
});
