import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import bcrypt from 'bcryptjs';
import PDFDocument from 'pdfkit';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const TEST_PORT = 15543;
const TEST_UPLOAD_DIR = process.env.UPLOAD_DIR!;

import { createApp } from '../app';
import { prisma } from '../utils/prisma';
import { seedReferenceData } from '../../../prisma/seed';

let pglite: PGlite;
let pgServer: PGLiteSocketServer;
let app: ReturnType<typeof createApp>;

function extractCookieJar(setCookieHeader?: string[] | string): {
  cookieHeader: string;
  csrfToken: string;
} {
  const cookies = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const pairs: string[] = [];
  let csrfToken = '';
  for (const raw of cookies) {
    const firstPart = raw.split(';')[0];
    pairs.push(firstPart);
    if (firstPart.startsWith('smartfin_csrf=')) {
      csrfToken = decodeURIComponent(firstPart.slice('smartfin_csrf='.length));
    }
  }
  return { cookieHeader: pairs.join('; '), csrfToken };
}

function makeTestPdfBuffer(textLines: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument();
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    for (const line of textLines) {
      doc.text(line);
    }
    doc.end();
  });
}

beforeAll(async () => {
  fs.mkdirSync(TEST_UPLOAD_DIR, { recursive: true });
  pglite = new PGlite();
  await pglite.waitReady;

  const migrationPath = path.resolve(
    __dirname,
    '../../../prisma/migrations/20261111000000_init/migration.sql'
  );
  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  await pglite.exec(migrationSql);

  pgServer = new PGLiteSocketServer({
    db: pglite,
    port: TEST_PORT,
    host: '127.0.0.1',
    maxConnections: 15,
  });
  await pgServer.start();

  await seedReferenceData(prisma);
  app = createApp();
});

afterAll(async () => {
  await prisma.$disconnect();
  await pgServer.stop();
  await pglite.close();
  fs.rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true });
});

describe('MSME SMARTFIN AI Full-Stack Backend Verification', () => {
  let userACookie = '';
  let userACsrf = '';
  let userBCookie = '';
  let userBCsrf = '';
  let adminCookie = '';
  let adminCsrf = '';

  let userAInvoiceId = '';
  let userAExpenseId = '';
  let userATaskId = '';
  let userASupplierMatchId = '';
  let userADocId = '';
  let userBId = '';

  it('checks health endpoint and public categories + contact inquiry', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.data.database).toBe('connected');

    const cats = await request(app).get('/api/public/business-categories');
    expect(cats.status).toBe(200);
    expect(cats.body.data.length).toBeGreaterThanOrEqual(5);

    const contact = await request(app).post('/api/public/contact').send({
      name: 'Meera Nair',
      email: 'meera@naircraft.in',
      subject: 'Onboarding Question',
      message: 'We would like to track our workshop invoices and GST records.',
    });
    expect(contact.status).toBe(201);
  });

  it('registers users, prevents duplicate email, and blocks unauthenticated access', async () => {
    const unauth = await request(app).get('/api/dashboard/summary');
    expect(unauth.status).toBe(401);

    const regA = await request(app).post('/api/auth/register').send({
      fullName: 'Aarav Patel',
      businessName: 'Patel Precision Components',
      email: 'aarav@patelworks.in',
      phone: '+91 9820011223',
      password: 'Password123',
      businessType: 'Sole Proprietorship',
      businessAddress: 'Plot 21, MIDC, Pune',
      gstin: '27ABCDE1234F1Z5',
      state: 'Maharashtra',
      businessCategory: 'Manufacturing & Fabrication',
    });
    expect(regA.status).toBe(201);
    expect(regA.body.data.business.name).toBe('Patel Precision Components');

    const jarA = extractCookieJar(regA.headers['set-cookie']);
    userACookie = jarA.cookieHeader;
    userACsrf = jarA.csrfToken;

    const dup = await request(app).post('/api/auth/register').send({
      fullName: 'Aarav Clone',
      businessName: 'Clone Biz',
      email: 'aarav@patelworks.in',
      phone: '+91 9820011224',
      password: 'Password123',
      businessType: 'Sole Proprietorship',
      businessAddress: 'Some address here',
      state: 'Maharashtra',
      businessCategory: 'Manufacturing & Fabrication',
    });
    expect(dup.status).toBe(409);

    const regB = await request(app).post('/api/auth/register').send({
      fullName: 'Priya Verma',
      businessName: 'Verma Retail Hub',
      email: 'priya@vermaretail.in',
      phone: '+91 9811122334',
      password: 'Password123',
      businessType: 'Partnership Firm',
      businessAddress: 'MG Road, Bengaluru',
      state: 'Karnataka',
      businessCategory: 'Retail & Wholesale Trading',
    });
    expect(regB.status).toBe(201);
    userBId = regB.body.data.user.id;
    const jarB = extractCookieJar(regB.headers['set-cookie']);
    userBCookie = jarB.cookieHeader;
    userBCsrf = jarB.csrfToken;
  });

  it('starts new user dashboards with zero fabricated numbers and enforces CSRF on cookie writes', async () => {
    const emptyDash = await request(app)
      .get('/api/dashboard/summary')
      .set('Cookie', userACookie);
    expect(emptyDash.status).toBe(200);
    expect(emptyDash.body.data.cards.totalIncome).toBe(0);
    expect(emptyDash.body.data.cards.totalExpenses).toBe(0);
    expect(emptyDash.body.data.cards.netProfit).toBe(0);

    // Cookie-authenticated POST without X-CSRF-Token must fail with 403
    const noCsrf = await request(app)
      .post('/api/expenses')
      .set('Cookie', userACookie)
      .send({
        title: 'Should fail CSRF',
        expenseDate: new Date().toISOString().slice(0, 10),
        category: 'RENT',
        amount: 1000,
      });
    expect(noCsrf.status).toBe(403);
  });

  it('performs password reset workflow securely end-to-end', async () => {
    const forgot = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'priya@vermaretail.in' });
    expect(forgot.status).toBe(200);

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    await prisma.passwordResetToken.create({
      data: {
        userId: userBId,
        tokenHash,
        expiresAt: new Date(Date.now() + 3600 * 1000),
      },
    });

    const reset = await request(app).post('/api/auth/reset-password').send({
      token: rawToken,
      newPassword: 'NewPassword456',
    });
    expect(reset.status).toBe(200);

    const loginB = await request(app).post('/api/auth/login').send({
      email: 'priya@vermaretail.in',
      password: 'NewPassword456',
    });
    expect(loginB.status).toBe(200);
    const jarB = extractCookieJar(loginB.headers['set-cookie']);
    userBCookie = jarB.cookieHeader;
    userBCsrf = jarB.csrfToken;
  });

  it('handles Invoice CRUD, server-side calculations, PDF download, and Expense CRUD', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

    const paidInv = await request(app)
      .post('/api/invoices')
      .set('Cookie', userACookie)
      .set('X-CSRF-Token', userACsrf)
      .send({
        invoiceNumber: 'INV-A-001',
        invoiceDate: today,
        dueDate: nextWeek,
        customerName: 'Bharat Motors',
        customerAddress: 'Chakan, Pune',
        paymentStatus: 'PAID',
        items: [{ description: 'CNC Machined Bracket', quantity: 2, unitPrice: 5000, taxRate: 18 }],
      });
    expect(paidInv.status).toBe(201);
    expect(paidInv.body.data.subtotal).toBe(10000);
    expect(paidInv.body.data.taxAmount).toBe(1800);
    expect(paidInv.body.data.totalAmount).toBe(11800);
    expect(paidInv.body.data.paidAmount).toBe(11800);
    userAInvoiceId = paidInv.body.data.id;

    const unpaidInv = await request(app)
      .post('/api/invoices')
      .set('Cookie', userACookie)
      .set('X-CSRF-Token', userACsrf)
      .send({
        invoiceNumber: 'INV-A-002',
        invoiceDate: today,
        dueDate: nextWeek,
        customerName: 'Zenith Robotics',
        customerAddress: 'Hinjewadi, Pune',
        paymentStatus: 'UNPAID',
        items: [{ description: 'Aluminum Housing', quantity: 1, unitPrice: 2000, taxRate: 18 }],
      });
    expect(unpaidInv.status).toBe(201);
    expect(unpaidInv.body.data.totalAmount).toBe(2360);

    const pdfDownload = await request(app)
      .get(`/api/invoices/${userAInvoiceId}/download`)
      .set('Cookie', userACookie);
    expect(pdfDownload.status).toBe(200);
    expect(pdfDownload.headers['content-type']).toContain('application/pdf');
    expect(Buffer.from(pdfDownload.body).subarray(0, 4).toString()).toBe('%PDF');

    // Reject disguised executable renamed to .pdf
    const fakePdf = await request(app)
      .post('/api/expenses/upload-receipt')
      .set('Cookie', userACookie)
      .set('X-CSRF-Token', userACsrf)
      .attach('file', Buffer.from('MZ_FAKE_EXECUTABLE_DATA'), {
        filename: 'malware.pdf',
        contentType: 'application/pdf',
      });
    expect(fakePdf.status).toBe(400);

    // Upload valid receipt PDF and create expense
    const validReceiptPdf = await makeTestPdfBuffer(['Workshop Rent Receipt INR 5000']);
    const receiptRes = await request(app)
      .post('/api/expenses/upload-receipt')
      .set('Cookie', userACookie)
      .set('X-CSRF-Token', userACsrf)
      .attach('file', validReceiptPdf, {
        filename: 'rent-receipt.pdf',
        contentType: 'application/pdf',
      });
    expect(receiptRes.status).toBe(201);

    const expRes = await request(app)
      .post('/api/expenses')
      .set('Cookie', userACookie)
      .set('X-CSRF-Token', userACsrf)
      .send({
        title: 'Workshop Rent',
        vendorName: 'Industrial Park Trust',
        expenseDate: today,
        category: 'RENT',
        amount: 5000,
        taxAmount: 0,
        documentId: receiptRes.body.data.id,
      });
    expect(expRes.status).toBe(201);
    userAExpenseId = expRes.body.data.id;

    // Dashboard recalculation check
    const dash = await request(app)
      .get('/api/dashboard/summary?preset=this_month')
      .set('Cookie', userACookie);
    expect(dash.status).toBe(200);
    expect(dash.body.data.cards.totalIncome).toBe(11800);
    expect(dash.body.data.cards.totalExpenses).toBe(5000);
    expect(dash.body.data.cards.netProfit).toBe(6800);
    expect(dash.body.data.cards.pendingInvoicesCount).toBe(1);
    expect(dash.body.data.cards.outstandingPayments).toBe(2360);
  });

  it('runs OCR extraction with fallback and requires user confirmation before saving', async () => {
    const sampleBillPdf = await makeTestPdfBuffer([
      'Apex Industrial Supplies',
      'GSTIN: 27AAACX1234F1Z2',
      'Invoice No: OCR-901',
      'Invoice Date: 2026-11-01',
      'Taxable Value: 4000',
      'Total GST: 720',
      'Grand Total: 4720',
    ]);

    const beforeCountRes = await request(app).get('/api/invoices').set('Cookie', userACookie);
    const beforeCount = beforeCountRes.body.data.invoices.length;

    const ocrUpload = await request(app)
      .post('/api/invoices/upload')
      .set('Cookie', userACookie)
      .set('X-CSRF-Token', userACsrf)
      .attach('file', sampleBillPdf, {
        filename: 'supplier-bill.pdf',
        contentType: 'application/pdf',
      });
    expect(ocrUpload.status).toBe(201);
    expect(ocrUpload.body.data.extractedDraft.requiresReview).toBe(true);
    expect(ocrUpload.body.data.extractedDraft.aiConfigured).toBe(false);
    expect(ocrUpload.body.data.extractedDraft.extractionMode).toBe('rule-based-fallback');
    expect(ocrUpload.body.data.extractedDraft.invoiceNumber).toBe('OCR-901');
    expect(ocrUpload.body.data.extractedDraft.taxableAmount).toBe(4000);
    userADocId = ocrUpload.body.data.document.id;

    // Must NOT auto-save invoice before review confirmation
    const afterUploadCountRes = await request(app).get('/api/invoices').set('Cookie', userACookie);
    expect(afterUploadCountRes.body.data.invoices.length).toBe(beforeCount);
  });

  it('enforces strict business data isolation between User A and User B', async () => {
    const bReadAInvoice = await request(app)
      .get(`/api/invoices/${userAInvoiceId}`)
      .set('Cookie', userBCookie);
    expect(bReadAInvoice.status).toBe(404);

    const bDeleteAExpense = await request(app)
      .delete(`/api/expenses/${userAExpenseId}`)
      .set('Cookie', userBCookie)
      .set('X-CSRF-Token', userBCsrf);
    expect(bDeleteAExpense.status).toBe(404);

    const bDownloadADoc = await request(app)
      .get(`/api/compliance/documents/${userADocId}/download`)
      .set('Cookie', userBCookie);
    expect(bDownloadADoc.status).toBe(404);

    const bAssistant = await request(app)
      .post('/api/ai/assistant')
      .set('Cookie', userBCookie)
      .set('X-CSRF-Token', userBCsrf)
      .send({ message: 'What are my total expenses this month?' });
    expect(bAssistant.status).toBe(200);
    expect(bAssistant.body.data.snapshotSummary.totalExpenses).toBe(0);
  });

  it('manages compliance tasks, supplier matching, analytics export, and AI assistant fallback', async () => {
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

    const taskRes = await request(app)
      .post('/api/compliance/tasks')
      .set('Cookie', userACookie)
      .set('X-CSRF-Token', userACsrf)
      .send({
        title: 'Prepare Monthly GSTR-1 Invoice Summary',
        category: 'GST Outward Records',
        dueDate: tomorrow,
        priority: 'HIGH',
        status: 'PENDING',
      });
    expect(taskRes.status).toBe(201);
    userATaskId = taskRes.body.data.id;

    const matchRes = await request(app)
      .post('/api/compliance/matches')
      .set('Cookie', userACookie)
      .set('X-CSRF-Token', userACsrf)
      .send({
        invoiceNumber: 'SUP-77',
        supplierName: 'Steel India Corp',
        supplierGstin: '27AAACX1234F1Z2',
        invoiceDate: tomorrow,
        taxableValue: 10000,
        taxAmount: 1800,
        purchaseInvoiceNumber: 'SUP-77',
        purchaseSupplierGstin: '27AAACX1234F1Z2',
        purchaseInvoiceDate: tomorrow,
        purchaseTaxableValue: 9500,
        purchaseTaxAmount: 1710,
      });
    expect(matchRes.status).toBe(201);
    expect(matchRes.body.data.matchStatus).toBe('MISMATCH');
    userASupplierMatchId = matchRes.body.data.id;

    const resolveRes = await request(app)
      .put(`/api/compliance/matches/${userASupplierMatchId}/resolve`)
      .set('Cookie', userACookie)
      .set('X-CSRF-Token', userACsrf)
      .send({
        matchStatus: 'RESOLVED',
        resolutionNotes: 'Adjusted credit note difference with supplier.',
      });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.matchStatus).toBe('RESOLVED');

    // Notifications sync
    const notifRes = await request(app).get('/api/notifications').set('Cookie', userACookie);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.notifications.length).toBeGreaterThanOrEqual(1);

    // Analytics & Exports
    const csvExport = await request(app)
      .get('/api/analytics/export?format=csv&period=monthly')
      .set('Cookie', userACookie);
    expect(csvExport.status).toBe(200);
    expect(csvExport.text).toContain('Patel Precision Components');
    expect(csvExport.text).toContain('11800.00');

    const pdfExport = await request(app)
      .get('/api/analytics/export?format=pdf&period=monthly')
      .set('Cookie', userACookie);
    expect(pdfExport.status).toBe(200);
    expect(Buffer.from(pdfExport.body).subarray(0, 4).toString()).toBe('%PDF');

    // AI Financial Assistant fallback
    const aiRes = await request(app)
      .post('/api/ai/assistant')
      .set('Cookie', userACookie)
      .set('X-CSRF-Token', userACsrf)
      .send({ message: 'Which expense category is highest?' });
    expect(aiRes.status).toBe(200);
    expect(aiRes.body.data.isFallback).toBe(true);
    expect(aiRes.body.data.reply).toContain('RENT');
    expect(aiRes.body.data.reply).toContain('5000.00');
  });

  it('restricts admin endpoints from normal users and allows authorized ADMIN actions', async () => {
    const userBlocked = await request(app).get('/api/admin/users').set('Cookie', userACookie);
    expect(userBlocked.status).toBe(403);

    const adminHash = await bcrypt.hash('AdminSecret99', 10);
    await prisma.user.create({
      data: {
        fullName: 'Platform Admin',
        email: 'admin@test.local',
        phone: '9999999999',
        passwordHash: adminHash,
        role: 'ADMIN',
        status: 'ACTIVE',
      },
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@test.local',
      password: 'AdminSecret99',
    });
    expect(adminLogin.status).toBe(200);
    const jarAdmin = extractCookieJar(adminLogin.headers['set-cookie']);
    adminCookie = jarAdmin.cookieHeader;
    adminCsrf = jarAdmin.csrfToken;

    const adminUsers = await request(app).get('/api/admin/users').set('Cookie', adminCookie);
    expect(adminUsers.status).toBe(200);
    // Ensure passwordHash is never returned
    expect(JSON.stringify(adminUsers.body.data)).not.toContain('passwordHash');

    // Suspend User B and verify User B is blocked
    const suspend = await request(app)
      .put(`/api/admin/users/${userBId}/status`)
      .set('Cookie', adminCookie)
      .set('X-CSRF-Token', adminCsrf)
      .send({ status: 'SUSPENDED', reason: 'Test suspension' });
    expect(suspend.status).toBe(200);

    const userBBlocked = await request(app)
      .get('/api/dashboard/summary')
      .set('Cookie', userBCookie);
    expect(userBBlocked.status).toBe(403);

    // Cleanup task created above verified
    const delTask = await request(app)
      .delete(`/api/compliance/tasks/${userATaskId}`)
      .set('Cookie', userACookie)
      .set('X-CSRF-Token', userACsrf);
    expect(delTask.status).toBe(200);
  });
});
