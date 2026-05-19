import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const providers = await prisma.provider.findMany({
      orderBy: { name: 'asc' },
      include: {
        assignments: {
          include: {
            lead: {
              include: {
                service: true
              }
            }
          },
          orderBy: { assigned_at: 'desc' }
        }
      }
    });

    return NextResponse.json({ providers });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
