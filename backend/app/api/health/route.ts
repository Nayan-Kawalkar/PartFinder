export const dynamic = "force-dynamic";

/** Open /api/health to see if the server runs and has an AI key. It never shows the key. */
export const GET = () => Response.json({ ok: true, aiReady: Boolean(process.env.GEMINI_API_KEY) });
