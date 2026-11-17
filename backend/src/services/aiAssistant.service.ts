import { AIMessageRole, InvoiceStatus, SupplierMatchStatus, TaskStatus } from '@prisma/client';
import { env, isAiConfigured } from '../config/env';
import { buildPrismaDateFilter, resolveDateRange } from '../utils/dateRange';
import { prisma } from '../utils/prisma';
import { round2 } from './invoice.service';

interface FinancialSnapshot {
  businessName: string;
  periodLabel: string;
  totalIncomeCollected: number;
  totalBilled: number;
  totalExpenses: number;
  netProfit: number;
  expenseByCategory: Array<{ category: string; amount: number; count: number }>;
  unpaidInvoices: Array<{
    invoiceNumber: string;
    customerName: string;
    dueDate: string;
    totalAmount: number;
    balanceDue: number;
    status: string;
  }>;
  overdueInvoices: Array<{
    invoiceNumber: string;
    customerName: string;
    dueDate: string;
    balanceDue: number;
  }>;
  upcomingComplianceTasks: Array<{
    title: string;
    category: string;
    dueDate: string;
    priority: string;
    status: string;
  }>;
  unresolvedSupplierMismatches: number;
}

async function buildReadOnlyBusinessSnapshot(
  businessId: string,
  preset?: string,
  startDate?: string,
  endDate?: string
): Promise<FinancialSnapshot> {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { name: true, financialYearStartMonth: true },
  });

  const range = resolveDateRange(
    preset || 'this_month',
    startDate,
    endDate,
    business?.financialYearStartMonth ?? 4
  );
  const dateFilter = buildPrismaDateFilter(range.startDate, range.endDate);

  const [invoicesInPeriod, expensesInPeriod, openInvoices, tasks, unresolvedMismatches] =
    await Promise.all([
      prisma.invoice.findMany({
        where: {
          businessId,
          paymentStatus: { not: InvoiceStatus.DRAFT },
          ...(dateFilter ? { invoiceDate: dateFilter } : {}),
        },
        select: { totalAmount: true, paidAmount: true },
      }),
      prisma.expense.findMany({
        where: {
          businessId,
          ...(dateFilter ? { expenseDate: dateFilter } : {}),
        },
        select: { category: true, amount: true },
      }),
      prisma.invoice.findMany({
        where: {
          businessId,
          paymentStatus: {
            in: [InvoiceStatus.UNPAID, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE],
          },
        },
        orderBy: { dueDate: 'asc' },
        take: 25,
      }),
      prisma.complianceTask.findMany({
        where: {
          businessId,
          status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS, TaskStatus.OVERDUE] },
        },
        orderBy: { dueDate: 'asc' },
        take: 15,
      }),
      prisma.supplierRecord.count({
        where: {
          businessId,
          matchStatus: {
            in: [
              SupplierMatchStatus.MISMATCH,
              SupplierMatchStatus.MISSING_IN_PURCHASE,
              SupplierMatchStatus.MISSING_IN_SUPPLIER,
            ],
          },
        },
      }),
    ]);

  let totalIncomeCollected = 0;
  let totalBilled = 0;
  for (const inv of invoicesInPeriod) {
    totalIncomeCollected = round2(totalIncomeCollected + Number(inv.paidAmount));
    totalBilled = round2(totalBilled + Number(inv.totalAmount));
  }

  let totalExpenses = 0;
  const catMap = new Map<string, { category: string; amount: number; count: number }>();
  for (const exp of expensesInPeriod) {
    const amt = Number(exp.amount);
    totalExpenses = round2(totalExpenses + amt);
    const cur = catMap.get(exp.category) || { category: exp.category, amount: 0, count: 0 };
    cur.amount = round2(cur.amount + amt);
    cur.count += 1;
    catMap.set(exp.category, cur);
  }

  const expenseByCategory = Array.from(catMap.values()).sort((a, b) => b.amount - a.amount);

  const unpaidInvoices = openInvoices.map((inv) => ({
    invoiceNumber: inv.invoiceNumber,
    customerName: inv.customerName,
    dueDate: new Date(inv.dueDate).toISOString().slice(0, 10),
    totalAmount: Number(inv.totalAmount),
    balanceDue: Math.max(0, round2(Number(inv.totalAmount) - Number(inv.paidAmount))),
    status: inv.paymentStatus,
  }));

  const overdueInvoices = unpaidInvoices
    .filter((i) => i.status === InvoiceStatus.OVERDUE)
    .map(({ invoiceNumber, customerName, dueDate, balanceDue }) => ({
      invoiceNumber,
      customerName,
      dueDate,
      balanceDue,
    }));

  return {
    businessName: business?.name || 'Your Business',
    periodLabel: range.label,
    totalIncomeCollected,
    totalBilled,
    totalExpenses,
    netProfit: round2(totalIncomeCollected - totalExpenses),
    expenseByCategory,
    unpaidInvoices,
    overdueInvoices,
    upcomingComplianceTasks: tasks.map((t) => ({
      title: t.title,
      category: t.category,
      dueDate: new Date(t.dueDate).toISOString().slice(0, 10),
      priority: t.priority,
      status: t.status,
    })),
    unresolvedSupplierMismatches: unresolvedMismatches,
  };
}

function generateRuleBasedAnswer(question: string, snapshot: FinancialSnapshot): string {
  const q = question.toLowerCase();

  if (q.includes('highest') && q.includes('category')) {
    if (snapshot.expenseByCategory.length === 0) {
      return `No expenses were recorded for ${snapshot.businessName} during ${snapshot.periodLabel}, so there is no expense category breakdown yet.`;
    }
    const top = snapshot.expenseByCategory[0];
    const rest = snapshot.expenseByCategory
      .slice(0, 4)
      .map((c) => `${c.category}: INR ${c.amount.toFixed(2)} (${c.count} entry/entries)`)
      .join('; ');
    return `For ${snapshot.periodLabel}, your highest expense category is **${top.category}** at **INR ${top.amount.toFixed(2)}** across ${top.count} record(s).\n\nBreakdown: ${rest}.`;
  }

  if (q.includes('total expense') || (q.includes('expense') && !q.includes('income'))) {
    if (snapshot.expenseByCategory.length === 0) {
      return `Your total recorded expenses for ${snapshot.periodLabel} are **INR 0.00**.`;
    }
    const breakdown = snapshot.expenseByCategory
      .map((c) => `- ${c.category}: INR ${c.amount.toFixed(2)} (${c.count})`)
      .join('\n');
    return `Total recorded expenses for ${snapshot.businessName} (${snapshot.periodLabel}) are **INR ${snapshot.totalExpenses.toFixed(2)}**.\n\nCategory breakdown:\n${breakdown}`;
  }

  if (q.includes('overdue')) {
    if (snapshot.overdueInvoices.length === 0) {
      return `You currently have **0 overdue invoices** across ${snapshot.businessName}.`;
    }
    const totalOverdue = snapshot.overdueInvoices.reduce((sum, i) => sum + i.balanceDue, 0);
    const list = snapshot.overdueInvoices
      .map(
        (i) =>
          `- #${i.invoiceNumber} (${i.customerName}): INR ${i.balanceDue.toFixed(2)} due on ${i.dueDate}`
      )
      .join('\n');
    return `You have **${snapshot.overdueInvoices.length} overdue invoice(s)** totaling **INR ${totalOverdue.toFixed(2)}**:\n${list}`;
  }

  if (q.includes('unpaid') || q.includes('pending') || q.includes('outstanding')) {
    if (snapshot.unpaidInvoices.length === 0) {
      return `All issued invoices for ${snapshot.businessName} are currently paid. Outstanding receivables: **INR 0.00**.`;
    }
    const totalDue = snapshot.unpaidInvoices.reduce((sum, i) => sum + i.balanceDue, 0);
    const list = snapshot.unpaidInvoices
      .slice(0, 10)
      .map(
        (i) =>
          `- #${i.invoiceNumber} (${i.customerName}) [${i.status}]: INR ${i.balanceDue.toFixed(2)} due ${i.dueDate}`
      )
      .join('\n');
    return `You have **${snapshot.unpaidInvoices.length} open/unpaid invoice(s)** with **INR ${totalDue.toFixed(2)}** outstanding:\n${list}`;
  }

  if (q.includes('compliance') || q.includes('task') || q.includes('deadline') || q.includes('gst')) {
    if (snapshot.upcomingComplianceTasks.length === 0 && snapshot.unresolvedSupplierMismatches === 0) {
      return `You have **0 pending compliance tasks** and **0 unresolved supplier invoice discrepancies** for ${snapshot.businessName}.`;
    }
    const taskLines =
      snapshot.upcomingComplianceTasks.length > 0
        ? snapshot.upcomingComplianceTasks
            .slice(0, 8)
            .map((t) => `- [${t.status}] ${t.title} (${t.category}) — Due ${t.dueDate} (${t.priority})`)
            .join('\n')
        : 'No pending compliance tasks.';
    return `Compliance status for ${snapshot.businessName}:\n- Open compliance tasks: **${snapshot.upcomingComplianceTasks.length}**\n- Unresolved supplier mismatches: **${snapshot.unresolvedSupplierMismatches}**\n\nUpcoming / Open Tasks:\n${taskLines}\n\nNote: MSME SMARTFIN AI is a compliance assistance tool; please consult a qualified tax professional before statutory filings.`;
  }

  // Default comprehensive monthly summary
  return [
    `Financial Activity Summary for **${snapshot.businessName}** (${snapshot.periodLabel}):`,
    `- **Collected Income:** INR ${snapshot.totalIncomeCollected.toFixed(2)} (Total Billed: INR ${snapshot.totalBilled.toFixed(2)})`,
    `- **Total Expenses:** INR ${snapshot.totalExpenses.toFixed(2)}`,
    `- **Net Profit / Cash Flow:** INR ${snapshot.netProfit.toFixed(2)}`,
    `- **Open / Unpaid Invoices:** ${snapshot.unpaidInvoices.length} (${snapshot.overdueInvoices.length} overdue)`,
    `- **Open Compliance Tasks:** ${snapshot.upcomingComplianceTasks.length}`,
    snapshot.expenseByCategory[0]
      ? `- **Top Expense Category:** ${snapshot.expenseByCategory[0].category} (INR ${snapshot.expenseByCategory[0].amount.toFixed(2)})`
      : '- **Top Expense Category:** None recorded yet',
  ].join('\n');
}

async function queryConfiguredAi(question: string, snapshot: FinancialSnapshot): Promise<string> {
  const systemPrompt = `You are the MSME SMARTFIN AI Financial Assistant.
Rules:
1. Answer ONLY using the verified read-only JSON financial snapshot provided below for the logged-in user's business.
2. NEVER invent figures, invoices, deadlines, or tax rates.
3. Always mention the data period (${snapshot.periodLabel}) in your explanation.
4. You have READ-ONLY access. Never claim to have edited, created, or deleted records or filed GST returns.
5. Keep answers concise, structured, and practical for an MSME business owner.`;

  const userPrompt = `Authorized Read-Only Financial Snapshot (${snapshot.periodLabel}):
${JSON.stringify(snapshot, null, 2)}

User Question: ${question}`;

  if (env.aiProvider === 'gemini' && env.geminiApiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.geminiModel
    )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.2 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini error HTTP ${res.status}`);
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error('Gemini returned empty response');
    return text;
  }

  if (env.aiProvider === 'openai' && env.openaiApiKey) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: env.openaiModel,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI error HTTP ${res.status}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('OpenAI returned empty response');
    return text;
  }

  throw new Error('No AI provider configured');
}

export async function handleAiAssistantQuery(params: {
  userId: string;
  businessId: string;
  message: string;
  sessionId: string;
  preset?: string;
  startDate?: string;
  endDate?: string;
}) {
  // Detect natural-language period override if user didn't pass preset
  let effectivePreset = params.preset;
  if (!effectivePreset) {
    const lower = params.message.toLowerCase();
    if (lower.includes('last month')) effectivePreset = 'last_month';
    else if (lower.includes('3 months') || lower.includes('quarter')) effectivePreset = 'last_3_months';
    else if (lower.includes('financial year') || lower.includes('this year'))
      effectivePreset = 'this_financial_year';
    else effectivePreset = 'this_month';
  }

  const snapshot = await buildReadOnlyBusinessSnapshot(
    params.businessId,
    effectivePreset,
    params.startDate,
    params.endDate
  );

  await prisma.aIConversationHistory.create({
    data: {
      userId: params.userId,
      businessId: params.businessId,
      sessionId: params.sessionId,
      role: AIMessageRole.USER,
      message: params.message,
      dataPeriod: snapshot.periodLabel,
    },
  });

  let answer: string;
  let providerUsed = 'rule-based-fallback';
  let isFallback = true;
  let configNotice: string | null = null;

  if (isAiConfigured()) {
    try {
      answer = await queryConfiguredAi(params.message, snapshot);
      providerUsed = env.aiProvider;
      isFallback = false;
    } catch (err) {
      console.error('[AI Assistant] AI provider failed, falling back:', err);
      answer = generateRuleBasedAnswer(params.message, snapshot);
      configNotice =
        'Configured AI provider was unreachable; answered using deterministic database query fallback.';
    }
  } else {
    answer = generateRuleBasedAnswer(params.message, snapshot);
    configNotice =
      'AI API key is not configured (AI_PROVIDER=none). Answered using deterministic read-only database queries.';
  }

  const savedAssistant = await prisma.aIConversationHistory.create({
    data: {
      userId: params.userId,
      businessId: params.businessId,
      sessionId: params.sessionId,
      role: AIMessageRole.ASSISTANT,
      message: answer,
      dataPeriod: snapshot.periodLabel,
      providerUsed,
      isFallback,
      metadataJson: {
        totalIncomeCollected: snapshot.totalIncomeCollected,
        totalExpenses: snapshot.totalExpenses,
        netProfit: snapshot.netProfit,
      },
    },
  });

  return {
    reply: answer,
    messageId: savedAssistant.id,
    dataPeriod: snapshot.periodLabel,
    providerUsed,
    isFallback,
    aiConfigured: isAiConfigured(),
    configNotice,
    snapshotSummary: {
      totalIncomeCollected: snapshot.totalIncomeCollected,
      totalExpenses: snapshot.totalExpenses,
      netProfit: snapshot.netProfit,
      unpaidInvoicesCount: snapshot.unpaidInvoices.length,
      overdueInvoicesCount: snapshot.overdueInvoices.length,
      upcomingComplianceTasksCount: snapshot.upcomingComplianceTasks.length,
    },
  };
}

