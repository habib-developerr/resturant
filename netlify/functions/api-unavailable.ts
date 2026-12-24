export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  return new Response(
    JSON.stringify({
      error: `Backend endpoint ${url.pathname} is not hosted on this Netlify static deployment. Deploy the Express server (server.ts) and set VITE_API_BASE_URL to enable live backend operations.`,
      code: 'BACKEND_NOT_CONFIGURED',
    }),
    {
      status: 503,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }
  );
}
