import { NextRequest, NextResponse } from 'next/server';
import { assignLead } from '@/lib/allocation';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    
    // Basic validation
    const { customer_name, phone_number, city, service_id } = body;
    if (!customer_name || !phone_number || !city || !service_id) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const lead = await assignLead({
      customer_name,
      phone_number,
      city,
      service_id,
      description: body.description,
    });

    return NextResponse.json({ success: true, lead }, { status: 201 });
  } catch (error: any) {
    if (error.message.includes('already exists')) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
