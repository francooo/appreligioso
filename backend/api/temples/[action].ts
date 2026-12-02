import { errorResponse, getSessionUser } from "../../lib/auth.js";
import { TEMPLE_ACTIONS } from "../../lib/temples.js";

// Todas as rotas /api/temples/* numa só função (limite de funções do plano Hobby da Vercel).
// Os handlers ficam em lib/temples.ts.

export async function GET(request: Request) {
  try {
    const action = new URL(request.url).pathname.split("/").filter(Boolean).pop() ?? "";
    const handler = TEMPLE_ACTIONS[action]?.GET;
    if (!handler) return Response.json({ ok: false, error: "Rota não encontrada." }, { status: 404 });

    const user = await getSessionUser(request);
    const result = await handler({ user, request });
    // Dados públicos que mudam no máximo uma vez por mês: cache no aparelho por 1 hora.
    return Response.json({ ok: true, ...(result as object) }, { headers: { "Cache-Control": "private, max-age=3600" } });
  } catch (err) {
    return errorResponse(err);
  }
}

export function OPTIONS() {
  return new Response(null, { status: 204 });
}
