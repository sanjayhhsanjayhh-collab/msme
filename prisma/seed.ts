import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const DEFAULT_BUSINESS_CATEGORIES = [
  {
    name: 'Retail & Wholesale Trading',
    description: 'General merchandise, retail outlets, distributors, and wholesalers.',
  },
  {
    name: 'Manufacturing & Fabrication',
    description: 'Small-scale manufacturing, workshops, and component fabrication units.',
  },
  {
    name: 'Professional & Consulting Services',
    description: 'Agencies, consultants, freelancers, and B2B service providers.',
  },
  {
    name: 'IT & Software Services',
    description: 'Software development, SaaS startups, and IT support firms.',
  },
  {
    name: 'Food, Beverage & Hospitality',
    description: 'Restaurants, bakeries, cloud kitchens, and catering businesses.',
  },
  {
    name: 'Textiles & Apparel',
    description: 'Garment manufacturers, tailoring units, and fabric traders.',
  },
  {
    name: 'Logistics & Transport',
    description: 'Freight operators, couriers, warehousing, and fleet services.',
  },
  {
    name: 'Healthcare & Pharmacy',
    description: 'Clinics, diagnostic centers, and retail pharmacies.',
  },
  {
    name: 'Construction & Hardware',
    description: 'Contractors, building material suppliers, and interior decorators.',
  },
  {
    name: 'Agriculture & Allied Enterprises',
    description: 'Agri-processing, dairy, seed/fertilizer dealers, and farm services.',
  },
];

export const DEFAULT_COMPLIANCE_RULES = [
  {
    title: 'Sales Invoice Register & Tax Summary Preparation',
    category: 'GST Outward Records',
    description:
      'Organize monthly outward sales invoices, verify customer GSTINs where applicable, and reconcile taxable values before submitting records to your tax preparer.',
    frequency: 'Monthly',
    defaultDueDay: 11,
    applicableTo: 'GST-registered MSMEs (verify filing scheme with a qualified tax professional)',
    sourceName: 'CBIC GST Compliance Reference (Configurable Template)',
    sourceUrl: 'https://www.gst.gov.in/',
    lastUpdatedDate: new Date('2026-01-15T00:00:00.000Z'),
    disclaimer:
      'Reference checklist only. MSME SMARTFIN AI does not file returns or connect to the GST portal. Verify statutory due dates and applicability with an authorized Chartered Accountant.',
  },
  {
    title: 'Purchase Register & Supplier Invoice Reconciliation',
    category: 'Input Tax Verification',
    description:
      'Match internal purchase records against supplier tax invoices for invoice number, supplier GSTIN, date, taxable value, and tax amounts.',
    frequency: 'Monthly',
    defaultDueDay: 15,
    applicableTo: 'Businesses tracking supplier invoices and input tax documentation',
    sourceName: 'Internal MSME Reconciliation Checklist (Configurable Template)',
    sourceUrl: null,
    lastUpdatedDate: new Date('2026-01-15T00:00:00.000Z'),
    disclaimer:
      'Assistance tool only. Reconciled records must be reviewed by an authorized tax professional prior to statutory filings.',
  },
  {
    title: 'Monthly Financial Summary & Document Backup Check',
    category: 'Bookkeeping Readiness',
    description:
      'Ensure all expense receipts and sales invoice PDFs for the closing month are uploaded, categorized, and linked to supporting documents.',
    frequency: 'Monthly',
    defaultDueDay: 5,
    applicableTo: 'All micro and small businesses',
    sourceName: 'MSME SMARTFIN Best Practices Reference',
    sourceUrl: null,
    lastUpdatedDate: new Date('2026-01-15T00:00:00.000Z'),
    disclaimer:
      'Operational readiness checklist generated for internal bookkeeping hygiene.',
  },
  {
    title: 'Quarterly Cash Flow & Expense Audit Review',
    category: 'Financial Review',
    description:
      'Export quarterly financial reports, review overdue customer receivables, and verify categorized operational expenditure.',
    frequency: 'Quarterly',
    defaultDueDay: 20,
    applicableTo: 'All MSMEs preparing quarterly summaries',
    sourceName: 'MSME SMARTFIN Best Practices Reference',
    sourceUrl: null,
    lastUpdatedDate: new Date('2026-01-15T00:00:00.000Z'),
    disclaimer:
      'Internal management guidance only; consult an authorized accountant for statutory compliance obligations.',
  },
  {
    title: 'Annual Financial Year Closing Checklist',
    category: 'Annual Readiness',
    description:
      'Compile full financial-year income, expense, and supplier reconciliation packs for your Chartered Accountant or auditor.',
    frequency: 'Annual',
    defaultDueDay: 31,
    applicableTo: 'All MSMEs closing the April–March financial year',
    sourceName: 'MSME SMARTFIN Best Practices Reference',
    sourceUrl: null,
    lastUpdatedDate: new Date('2026-01-15T00:00:00.000Z'),
    disclaimer:
      'Reference preparation checklist only. Statutory audit thresholds and tax dates must be confirmed with an authorized tax professional.',
  },
];

export async function seedReferenceData(client: PrismaClient = prisma) {
  for (const category of DEFAULT_BUSINESS_CATEGORIES) {
    await client.businessCategory.upsert({
      where: { name: category.name },
      update: { description: category.description },
      create: {
        name: category.name,
        description: category.description,
        isActive: true,
      },
    });
  }

  for (const rule of DEFAULT_COMPLIANCE_RULES) {
    await client.complianceRule.upsert({
      where: { title: rule.title },
      update: {
        category: rule.category,
        description: rule.description,
        frequency: rule.frequency,
        defaultDueDay: rule.defaultDueDay,
        applicableTo: rule.applicableTo,
        sourceName: rule.sourceName,
        sourceUrl: rule.sourceUrl,
        lastUpdatedDate: rule.lastUpdatedDate,
        disclaimer: rule.disclaimer,
      },
      create: {
        ...rule,
        isActive: true,
      },
    });
  }
}

if (require.main === module) {
  seedReferenceData()
    .then(() => {
      console.log('Seeded reference business categories and configurable compliance rules.');
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

