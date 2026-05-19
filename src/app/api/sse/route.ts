import { NextRequest } from 'next/server';
import { addClient, removeClient } from '@/lib/sse';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const clientId = crypto.randomUUID();

  const stream = new ReadableStream({
    start(controller) {
      const client = { id: clientId, controller };
      addClient(client);

      // Initial ping to establish connection
      controller.enqueue(new TextEncoder().encode(`event: connected\ndata: {"id": "${clientId}"}\n\n`));

      // Keep-alive ping every 30 seconds
      const keepAliveId = setInterval(() => {
        try {
          controller.enqueue(new TextEncoder().encode(`:\n\n`)); // SSE comment for keep-alive
        } catch (e) {
          clearInterval(keepAliveId);
        }
      }, 30000);

      // Cleanup when connection closes
      req.signal.addEventListener('abort', () => {
        clearInterval(keepAliveId);
        removeClient(client);
        try { controller.close(); } catch (e) {}
      });
    },
    cancel() {
      // Find client by ID and remove if cancel is called
      // The abort listener usually handles this though
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
    },
  });
}
