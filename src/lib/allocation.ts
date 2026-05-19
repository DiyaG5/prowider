import { prisma } from './prisma';
import { broadcast } from './sse';

interface LeadInput {
  customer_name: string;
  phone_number: string;
  city: string;
  service_id: string;
  description?: string;
}

// Rules configuration based on names
const MANDATORY_RULES: Record<string, string[]> = {
  'Service 1': ['Provider 1'],
  'Service 2': ['Provider 5'],
  'Service 3': ['Provider 1', 'Provider 4'],
};

const POOL_RULES: Record<string, string[]> = {
  'Service 1': ['Provider 2', 'Provider 3', 'Provider 4'],
  'Service 2': ['Provider 6', 'Provider 7', 'Provider 8'],
  'Service 3': ['Provider 2', 'Provider 3', 'Provider 5', 'Provider 6', 'Provider 7', 'Provider 8'],
};

export async function assignLead(input: LeadInput) {
  try {
    return await prisma.$transaction(async (tx) => {
      // 1. Fetch Service to get its exact name
      const service = await tx.service.findUnique({
        where: { id: input.service_id },
      });
      if (!service) {
        throw new Error('Service not found');
      }

      // 2. Lock the allocation state for this service
      // We use raw query to SELECT FOR UPDATE
      const allocationStateRaw: any[] = await tx.$queryRaw`
        SELECT * FROM "AllocationState" 
        WHERE "service_id" = ${service.id} 
        FOR UPDATE
      `;
      
      if (!allocationStateRaw || allocationStateRaw.length === 0) {
        throw new Error('Allocation state not found for service');
      }
      
      let lastAssignedIndex = allocationStateRaw[0].last_assigned_index;
      
      // 3. Fetch all providers
      const allProviders = await tx.provider.findMany();
      const providerMap = new Map(allProviders.map(p => [p.name, p]));
      
      // Determine eligible mandatory providers
      const mandatoryNames = MANDATORY_RULES[service.name] || [];
      let selectedProviders = [];
      
      for (const pName of mandatoryNames) {
        const p = providerMap.get(pName);
        if (p && p.leads_received_count < p.monthly_quota) {
          selectedProviders.push(p);
        }
      }
      
      // Determine pool providers
      const poolNames = POOL_RULES[service.name] || [];
      const poolProviders = poolNames.map(name => providerMap.get(name)).filter(Boolean) as typeof allProviders;
      
      // We need exactly 3. If mandatory didn't fill it, we take from pool using round-robin.
      let attempts = 0;
      const maxAttempts = poolProviders.length * 2; // Prevent infinite loop if pool is too small or all exhausted
      
      while (selectedProviders.length < 3 && attempts < maxAttempts) {
        const poolIndex = lastAssignedIndex % poolProviders.length;
        const candidate = poolProviders[poolIndex];
        
        lastAssignedIndex++;
        attempts++;
        
        // Check if candidate is valid (not already selected, quota not met)
        if (
          !selectedProviders.find(p => p.id === candidate.id) &&
          candidate.leads_received_count < candidate.monthly_quota
        ) {
          selectedProviders.push(candidate);
        }
      }
      
      if (selectedProviders.length < 3) {
        throw new Error(`Cannot assign exactly 3 providers. Only found ${selectedProviders.length} available.`);
      }
      
      // 4. Update the index
      await tx.allocationState.update({
        where: { service_id: service.id },
        data: { last_assigned_index: lastAssignedIndex }
      });
      
      // 5. Update providers' counts
      for (const p of selectedProviders) {
        await tx.provider.update({
          where: { id: p.id },
          data: { leads_received_count: { increment: 1 } }
        });
      }
      
      // 6. Insert Lead and Assignments
      const newLead = await tx.lead.create({
        data: {
          customer_name: input.customer_name,
          phone_number: input.phone_number,
          city: input.city,
          service_id: service.id,
          description: input.description,
          assignments: {
            create: selectedProviders.map(p => ({
              provider_id: p.id
            }))
          }
        },
        include: {
          assignments: {
            include: {
              provider: true
            }
          }
        }
      });
      
      // Queue event broadcast for after transaction
      process.nextTick(() => {
        broadcast('new-lead');
      });
      
      return newLead;
    }, {
      isolationLevel: 'ReadCommitted', // Good enough when using SELECT FOR UPDATE
      maxWait: 5000, 
      timeout: 10000 
    });
  } catch (error: any) {
    if (error.code === 'P2002') {
      throw new Error('A lead with this phone number already exists for this service.');
    }
    throw error;
  }
}
