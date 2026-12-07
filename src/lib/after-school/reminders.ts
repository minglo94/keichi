import { TYPES, scheduleFor, type ResolvedParticipant } from "./model";

export function reminderGroups(date: string, rows: ResolvedParticipant[]) {
  const schedule = scheduleFor(date);
  if (!schedule) return [];
  const students = new Map<string, ResolvedParticipant[]>();
  for (const row of rows) {
    const groups = students.get(row.studentId) ?? [];
    if (!groups.some((group) => group.type === row.type)) groups.push(row);
    students.set(row.studentId, groups);
  }
  return [...students].map(([studentId, groups]) => {
    groups.sort((a, b) => a.type.localeCompare(b.type));
    const row = groups[0];
    const multiple = groups.length > 1;
    const location = multiple
      ? groups.map((group) => `${TYPES[group.type].title}（${TYPES[group.type].location}）`).join("／")
      : TYPES[row.type].location;
    return {
      studentId,
      groupType: multiple ? "MULTIPLE" : row.type,
      payload: {
        title: `課後班提醒：${groups.map((group) => TYPES[group.type].title).join("／")}`,
        body: `${row.className} #${row.number}　${date} ${schedule.start}–${schedule.end} · ${location}${multiple ? "；時間重疊，請向老師確認出席安排" : ""}`,
        link: "/student/activities",
      },
    };
  });
}
