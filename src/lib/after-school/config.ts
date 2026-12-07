import { prisma } from "@/lib/prisma";

export const TRACE_BACK_KEY = "after_school_trace_back";

export async function getAfterSchoolConfig() {
  return prisma.$transaction(async (tx) => {
    const config = await tx.afterSchoolConfig.findUnique({ where: { key: "school" } });
    if (!config) return null;
    const setting = await tx.schoolSetting.findUnique({ where: { key: TRACE_BACK_KEY } });
    return { ...config, traceBack: setting?.value === "true" };
  });
}
