import "server-only";
import { cookies } from "next/headers";
import { getSessionUser } from "@/lib/store";

export const SESSION_COOKIE = "ventabase_session";

export async function currentUser() {
  const cookieStore = await cookies();
  return getSessionUser(cookieStore.get(SESSION_COOKIE)?.value);
}
