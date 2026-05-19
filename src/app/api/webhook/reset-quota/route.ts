import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { broadcast } from '@/lib/sse';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { idempotency_key } = body;

    if (!idempotency_key) {
      return NextResponse.json({ error: 'Missing idempotency_key' }, { status: 400 });
    }

    const EVENT_TYPE = 'RESET_QUOTA';

    // Transaction to safely handle idempotency check and updates
    const result = await prisma.$transaction(async (tx) => {
      // 1. Check if event has already been processed using unique constraint or explicit check
      const existingEvent = await tx.webhookEvent.findUnique({
        where: {
          event_type_idempotency_key: {
            event_type: EVENT_TYPE,
            idempotency_key: idempotency_key
          }
        }
      });

      if (existingEvent) {
        return { alreadyProcessed: true };
      }

      // 2. Register the event
      await tx.webhookEvent.create({
        data: {
          event_type: EVENT_TYPE,
          idempotency_key: idempotency_key
        }
      });

      // 3. Reset all providers' quotas
      await tx.provider.updateMany({
        data: {
          leads_received_count: 0
        }
      });

      return { alreadyProcessed: false };
    });

    if (result.alreadyProcessed) {
      return NextResponse.json({ message: 'already processed' }, { status: 200 });
    }

    // Broadcast event to refresh UI
    process.nextTick(() => {
      broadcast('quota-reset');
    });

    return NextResponse.json({ success: true }, { status: 200 });

  } catch (error: any) {
    if (error.code === 'P2002') {
      // Caught the unique constraint violation during create
      return NextResponse.json({ message: 'already processed' }, { status: 200 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
