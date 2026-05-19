import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('Starting seed...')

  // Clean existing data
  await prisma.leadAssignment.deleteMany()
  await prisma.lead.deleteMany()
  await prisma.allocationState.deleteMany()
  await prisma.service.deleteMany()
  await prisma.provider.deleteMany()
  await prisma.webhookEvent.deleteMany()

  // 1. Create Services
  const services = []
  for (let i = 1; i <= 3; i++) {
    const service = await prisma.service.create({
      data: { name: `Service ${i}` }
    })
    services.push(service)
  }

  // 2. Create Providers
  for (let i = 1; i <= 8; i++) {
    await prisma.provider.create({
      data: { 
        name: `Provider ${i}`,
        monthly_quota: 10,
        leads_received_count: 0
      }
    })
  }

  // 3. Create AllocationState for each service
  for (const service of services) {
    await prisma.allocationState.create({
      data: {
        service_id: service.id,
        last_assigned_index: 0
      }
    })
  }

  console.log('Seed completed successfully.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
