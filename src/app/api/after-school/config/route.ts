import { api, body, sameOrigin } from "@/lib/after-school/http";
import { actor } from "@/lib/after-school/auth";
import { getAfterSchoolConfig } from "@/lib/after-school/config";
import { configSchema } from "@/lib/after-school/validation";
import { readiness, saveConfig } from "@/lib/after-school/settings";
export const dynamic = "force-dynamic";
export async function GET() {
  return api(async () => {
    const user = await actor();
    return {
      config: await getAfterSchoolConfig(),
      readiness: readiness(),
      isAdmin: user.isAdmin,
    };
  });
}
export async function PUT(req: Request) {
  return api(async () => {
    sameOrigin(req);
    const a = await actor(true);
    return saveConfig(await body(req, configSchema), a.id);
  });
}
