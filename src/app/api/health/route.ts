export async function GET() {
  return Response.json({
    status: 'ok',
    timestamp: Date.now(),
    service: 'traffic-monitor',
    version: '0.1.0',
  });
}
