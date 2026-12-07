import assert from "node:assert/strict";
import { prisma } from "../src/lib/prisma";
import { getAfterSchoolConfig } from "../src/lib/after-school/config";
import { saveConfig } from "../src/lib/after-school/settings";
import { prepareDay, previewDay, type Reader } from "../src/lib/after-school/service";
import { deliverDay } from "../src/lib/after-school/delivery";
import { tick } from "../src/lib/after-school/scheduler";

if (!["127.0.0.1", "localhost"].includes(new URL(process.env.DATABASE_URL || "http://invalid").hostname)) {
  throw new Error("Local disposable DB required");
}
const date = "2027-01-04";
const now = (time: string) => new Date(`${date}T${time}:00+08:00`);
const header = ["班別", "學號", "日期", "類型", "出席"];
const old: unknown[] = ["1A", 9, "2027-01-01", "正向班", "invalid-checkbox"];
const values = [header, ["1A", 8, date, "功課班", false], ["1A", 8, date, "正向班", false], old];
const reader: Reader = async () => values;

async function main() {
  await prisma.user.createMany({ data: [
    { id: "trace-admin", email: "trace-admin@example.invalid", role: "ADMIN" },
    { id: "trace-s1", email: "trace-s1@example.invalid", role: "STUDENT" },
    { id: "trace-s2", email: "trace-s2@example.invalid", role: "STUDENT" },
  ] });
  await prisma.class.create({ data: { id: "trace-class", name: "1A", classCode: "trace-class", teacherId: "trace-admin" } });
  await prisma.classEnrollment.createMany({ data: [
    { classId: "trace-class", studentId: "trace-s1", classNumber: "08" },
    { classId: "trace-class", studentId: "trace-s2", classNumber: "09" },
  ] });
  await prisma.afterSchoolConfig.create({ data: {
    spreadsheetId: "synthetic_source_id", sheetTitle: "工作表1", schoolYearStart: 2026,
    approverId: "trace-admin", enabled: true,
  } });
  const input = {
    spreadsheetId: "synthetic_source_id", sheetTitle: "工作表1", schoolYearStart: 2026,
    enabled: true, authorizeAutoApproval: true,
  };
  assert.equal((await getAfterSchoolConfig())!.traceBack, false);
  let preview = await previewDay(date, reader, now("06:00"));
  assert.deepEqual(preview.errors, []);
  assert.equal(preview.rows.length, 2);
  assert.equal(preview.warnings.length, 1);
  await prepareDay(date, "trace-admin", { reader, automatic: true, now: now("06:00") });
  assert.equal(await prisma.activityAssignment.count(), 2);
  assert.equal(await prisma.afterSchoolReminder.count(), 2);
  const reminder = await prisma.afterSchoolReminder.findFirstOrThrow();
  assert.equal(reminder.groupType, "MULTIPLE");
  assert.match(JSON.stringify(reminder.payload), /303室/);
  assert.match(JSON.stringify(reminder.payload), /304室/);
  await prisma.pushSubscription.create({ data: {
    userId: "trace-s1", endpoint: "https://push.invalid/trace", p256dh: "synthetic", auth: "synthetic",
  } });
  let sent = 0;
  const delivery = { clock: () => now("08:15"), sender: async () => { sent++; }, pushReady: () => true };
  await deliverDay(date, delivery);
  await deliverDay(date, delivery);
  assert.equal(sent, 1);
  assert.equal(await prisma.activityAssignment.count({ where: { alertSent: true } }), 2);
  assert.equal(await prisma.notification.count(), 1);

  let saved = await saveConfig({ ...input, expectedVersion: 1, traceBack: true }, "trace-admin");
  assert.equal((await getAfterSchoolConfig())!.traceBack, true);
  assert.equal((await prisma.afterSchoolRun.findUniqueOrThrow({ where: { date } })).automaticPreparedAt, null);
  preview = await previewDay(date, reader, now("06:01"));
  assert.ok(preview.errors.some((error) => error.includes("核取方塊值無效")));
  old[4] = false;
  await prepareDay(date, "trace-admin", { reader, automatic: true, now: now("06:01") });
  let run = await prisma.afterSchoolRun.findUniqueOrThrow({ where: { date } });
  assert.equal((run.participants as { makeupFrom?: string }[]).filter((row) => row.makeupFrom).length, 1);
  assert.equal(await prisma.activityAssignment.count(), 3);
  // Older clients that omit the checkbox must preserve the saved choice.
  saved = await saveConfig({ ...input, expectedVersion: saved.version }, "trace-admin");
  assert.equal((await getAfterSchoolConfig())!.traceBack, true);
  await assert.rejects(saveConfig({ ...input, expectedVersion: 1, traceBack: false }, "trace-admin"), /設定已改變/);
  assert.equal((await getAfterSchoolConfig())!.traceBack, true);

  saved = await saveConfig({ ...input, expectedVersion: saved.version, traceBack: false }, "trace-admin");
  await tick({ now: now("06:02"), reader });
  run = await prisma.afterSchoolRun.findUniqueOrThrow({ where: { date } });
  assert.equal((run.participants as { makeupFrom?: string }[]).some((row) => row.makeupFrom), false);
  assert.equal(await prisma.activityAssignment.count(), 2);
  assert.equal(await prisma.announcement.count(), 1);
  // Reproduce an old saved makeup snapshot with a fresh preparation timestamp.
  await prisma.afterSchoolRun.update({ where: { date }, data: {
    participants: [...preview.rows, { className: "1A", number: "09", type: "POSITIVE", studentId: "trace-s2", makeupFrom: "2027-01-01" }],
    sourceHash: "legacy-makeup-snapshot",
    automaticPreparedAt: now("06:02"),
  } });
  await tick({ now: now("06:03"), reader });
  run = await prisma.afterSchoolRun.findUniqueOrThrow({ where: { date } });
  assert.equal((run.participants as unknown[]).length, 2);
  console.log("TRACE INTEGRATION PASS: default off, dual groups, combined deduplicated push, setting persistence and version conflict, trace on/off, frozen snapshot removal");
}
main().finally(() => prisma.$disconnect()).catch((error) => { console.error(error); process.exitCode = 1; });
