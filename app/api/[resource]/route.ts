import { currentUser } from "@/lib/auth";
import { canAccess, getMenu, getModuleData, modules } from "@/lib/store";

export async function GET(_request: Request, { params }: { params: Promise<{ resource: string }> }) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
  const { resource } = await params;
  if (resource === "menu") return Response.json(getMenu(user));
  const selectedModule = modules.find((item) => item.id === resource && item.id !== "inicio");
  if (!selectedModule) return Response.json({ error: "Recurso no encontrado" }, { status: 404 });
  if (!canAccess(user, selectedModule.id)) return Response.json({ error: "Acceso denegado" }, { status: 403 });
  return Response.json(getModuleData(selectedModule.id));
}
