import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';

@Injectable()
export class FinancialReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async getTrialBalance(tenantId: string, asOfDate?: string) {
    const date = asOfDate ? new Date(asOfDate) : new Date();

    // Get all accounts with their balances
    const accounts = await this.prisma.chartOfAccount.findMany({
      where: { tenantId, isActive: true },
      include: {
        journalItems: {
          where: {
            journalEntry: {
              date: { lte: date },
              isPosted: true,
            },
          },
          select: {
            debit: true,
            credit: true,
          },
        },
      },
    });

    const trialBalance = accounts.map((account) => {
      const totalDebit = account.journalItems.reduce((sum, item) => sum + Number(item.debit), 0);
      const totalCredit = account.journalItems.reduce((sum, item) => sum + Number(item.credit), 0);
      const balance = Number(account.openingBalance || 0) + totalDebit - totalCredit;

      return {
        id: account.id,
        code: account.code,
        name: account.name,
        type: account.type,
        openingBalance: Number(account.openingBalance || 0),
        totalDebit,
        totalCredit,
        balance,
        debitBalance: balance > 0 ? balance : 0,
        creditBalance: balance < 0 ? Math.abs(balance) : 0,
      };
    });

    const totalDebits = trialBalance.reduce((sum, a) => sum + a.debitBalance, 0);
    const totalCredits = trialBalance.reduce((sum, a) => sum + a.creditBalance, 0);

    return {
      data: trialBalance,
      summary: {
        totalDebits,
        totalCredits,
        isBalanced: Math.abs(totalDebits - totalCredits) < 0.01,
        asOfDate: date.toISOString(),
      },
    };
  }

  async getProfitLoss(tenantId: string, startDate?: string, endDate?: string) {
    const start = startDate ? new Date(startDate) : new Date(new Date().getFullYear(), 0, 1);
    const end = endDate ? new Date(endDate) : new Date();

    // Get income accounts
    const incomeAccounts = await this.prisma.chartOfAccount.findMany({
      where: { tenantId, type: 'INCOME', isActive: true },
      include: {
        journalItems: {
          where: {
            journalEntry: {
              date: { gte: start, lte: end },
              isPosted: true,
            },
          },
          select: { credit: true, debit: true },
        },
      },
    });

    // Get expense accounts
    const expenseAccounts = await this.prisma.chartOfAccount.findMany({
      where: { tenantId, type: 'EXPENSE', isActive: true },
      include: {
        journalItems: {
          where: {
            journalEntry: {
              date: { gte: start, lte: end },
              isPosted: true,
            },
          },
          select: { debit: true, credit: true },
        },
      },
    });

    const income = incomeAccounts.map((a) => ({
      id: a.id,
      code: a.code,
      name: a.name,
      amount: a.journalItems.reduce((sum, item) => sum + Number(item.credit) - Number(item.debit), 0),
    }));

    const expenses = expenseAccounts.map((a) => ({
      id: a.id,
      code: a.code,
      name: a.name,
      amount: a.journalItems.reduce((sum, item) => sum + Number(item.debit) - Number(item.credit), 0),
    }));

    const totalIncome = income.reduce((sum, a) => sum + a.amount, 0);
    const totalExpenses = expenses.reduce((sum, a) => sum + a.amount, 0);
    const grossProfit = totalIncome - totalExpenses;

    // Also get COGS
    const cogsAccounts = await this.prisma.chartOfAccount.findMany({
      where: { tenantId, type: 'EXPENSE', subtype: 'COGS', isActive: true },
      include: {
        journalItems: {
          where: {
            journalEntry: {
              date: { gte: start, lte: end },
              isPosted: true,
            },
          },
          select: { debit: true, credit: true },
        },
      },
    });

    const totalCOGS = cogsAccounts.reduce(
      (sum, a) => sum + a.journalItems.reduce((s, item) => s + Number(item.debit) - Number(item.credit), 0),
      0,
    );

    return {
      period: { start: start.toISOString(), end: end.toISOString() },
      income: {
        items: income,
        total: totalIncome,
      },
      costOfGoodsSold: totalCOGS,
      grossProfit: totalIncome - totalCOGS,
      expenses: {
        items: expenses.filter((e) => !cogsAccounts.find((c) => c.id === e.id)),
        total: totalExpenses - totalCOGS,
      },
      netProfit: grossProfit - (totalExpenses - totalCOGS),
    };
  }

  async getBalanceSheet(tenantId: string, asOfDate?: string) {
    const date = asOfDate ? new Date(asOfDate) : new Date();

    const trialBalance = await this.getTrialBalance(tenantId, date.toISOString());

    const assets = trialBalance.data.filter((a) => a.type === 'ASSET');
    const liabilities = trialBalance.data.filter((a) => a.type === 'LIABILITY');
    const equity = trialBalance.data.filter((a) => a.type === 'EQUITY');

    const totalAssets = assets.reduce((sum, a) => sum + a.balance, 0);
    const totalLiabilities = liabilities.reduce((sum, a) => sum + Math.abs(a.balance), 0);
    const totalEquity = equity.reduce((sum, a) => sum + Math.abs(a.balance), 0);

    return {
      asOfDate: date.toISOString(),
      assets: {
        items: assets,
        total: totalAssets,
      },
      liabilities: {
        items: liabilities,
        total: totalLiabilities,
      },
      equity: {
        items: equity,
        total: totalEquity,
      },
      totalLiabilitiesAndEquity: totalLiabilities + totalEquity,
      isBalanced: Math.abs(totalAssets - (totalLiabilities + totalEquity)) < 0.01,
    };
  }

  async getCashFlow(tenantId: string, startDate?: string, endDate?: string) {
    const start = startDate ? new Date(startDate) : new Date(new Date().getFullYear(), 0, 1);
    const end = endDate ? new Date(endDate) : new Date();

    // Operating activities
    const operatingAccounts = await this.prisma.chartOfAccount.findMany({
      where: {
        tenantId,
        type: { in: ['INCOME', 'EXPENSE'] },
        subtype: { notIn: ['FIXED_ASSET', 'LONG_TERM', 'OWNER_EQUITY'] },
        isActive: true,
      },
      include: {
        journalItems: {
          where: {
            journalEntry: { date: { gte: start, lte: end }, isPosted: true },
          },
          select: { debit: true, credit: true },
        },
      },
    });

    // Get cash accounts
    const cashAccounts = await this.prisma.chartOfAccount.findMany({
      where: { tenantId, type: 'ASSET', subtype: { in: ['CASH', 'BANK'] }, isActive: true },
      select: { id: true },
    });

    const cashAccountIds = cashAccounts.map((a) => a.id);

    // Get cash movements
    const cashMovements = await this.prisma.journalEntryItem.findMany({
      where: {
        accountId: { in: cashAccountIds },
        journalEntry: {
          tenantId,
          date: { gte: start, lte: end },
          isPosted: true,
        },
      },
      select: {
        debit: true,
        credit: true,
        journalEntry: { select: { description: true, date: true } },
      },
    });

    const operatingCashFlow = cashMovements.reduce(
      (sum, m) => sum + Number(m.debit) - Number(m.credit),
      0,
    );

    return {
      period: { start: start.toISOString(), end: end.toISOString() },
      operatingActivities: {
        netCashFlow: operatingCashFlow,
      },
      openingBalance: 0, // Would need prior period data
      closingBalance: operatingCashFlow,
    };
  }

  async getAccountsReceivable(tenantId: string) {
    const now = new Date();

    const invoices = await this.prisma.invoice.findMany({
      where: {
        tenantId,
        status: { in: ['SENT', 'PARTIALLY_PAID', 'OVERDUE'] },
        balanceDue: { gt: 0 },
      },
      include: {
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            companyName: true,
            phone: true,
          },
        },
      },
      orderBy: { dueDate: 'asc' },
    });

    const aging = {
      current: { count: 0, total: 0 },
      days1to30: { count: 0, total: 0 },
      days31to60: { count: 0, total: 0 },
      days61to90: { count: 0, total: 0 },
      over90Days: { count: 0, total: 0 },
    };

    for (const invoice of invoices) {
      const daysOverdue = Math.floor(
        (now.getTime() - new Date(invoice.dueDate).getTime()) / (1000 * 60 * 60 * 24),
      );
      const balance = Number(invoice.balanceDue);

      if (daysOverdue <= 0) {
        aging.current.count++;
        aging.current.total += balance;
      } else if (daysOverdue <= 30) {
        aging.days1to30.count++;
        aging.days1to30.total += balance;
      } else if (daysOverdue <= 60) {
        aging.days31to60.count++;
        aging.days31to60.total += balance;
      } else if (daysOverdue <= 90) {
        aging.days61to90.count++;
        aging.days61to90.total += balance;
      } else {
        aging.over90Days.count++;
        aging.over90Days.total += balance;
      }
    }

    return {
      data: invoices.map((inv) => ({
        ...inv,
        customerName: inv.customer
          ? `${inv.customer.firstName || ''} ${inv.customer.lastName || ''}`.trim() || inv.customer.companyName
          : 'Unknown',
        daysOverdue: Math.floor(
          (now.getTime() - new Date(inv.dueDate).getTime()) / (1000 * 60 * 60 * 24),
        ),
      })),
      aging,
      totalOutstanding: invoices.reduce((sum, inv) => sum + Number(inv.balanceDue), 0),
      totalCustomers: invoices.length,
    };
  }

  async getAccountsPayable(tenantId: string) {
    const now = new Date();

    const unpaidExpenses = await this.prisma.expense.findMany({
      where: {
        tenantId,
        status: { in: ['PENDING', 'APPROVED'] },
      },
      include: {
        supplier: {
          select: { id: true, companyName: true, firstName: true, lastName: true },
        },
      },
    });

    const unpaidPurchaseOrders = await this.prisma.purchaseOrder.findMany({
      where: {
        tenantId,
        status: { in: ['APPROVED', 'SENT', 'PARTIALLY_RECEIVED'] },
      },
      include: {
        supplier: {
          select: { id: true, companyName: true, firstName: true, lastName: true },
        },
      },
    });

    const totalPayables =
      unpaidExpenses.reduce((sum, e) => sum + Number(e.amount), 0) +
      unpaidPurchaseOrders.reduce((sum, po) => sum + Number(po.total), 0);

    return {
      expenses: unpaidExpenses,
      purchaseOrders: unpaidPurchaseOrders,
      totalPayables,
    };
  }

  async getGeneralLedger(tenantId: string, startDate?: string, endDate?: string) {
    const start = startDate ? new Date(startDate) : new Date(new Date().getFullYear(), 0, 1);
    const end = endDate ? new Date(endDate) : new Date();

    const entries = await this.prisma.journalEntry.findMany({
      where: {
        tenantId,
        date: { gte: start, lte: end },
        isPosted: true,
      },
      include: {
        items: {
          include: {
            account: { select: { id: true, code: true, name: true } },
          },
        },
      },
      orderBy: { date: 'asc' },
    });

    return {
      period: { start: start.toISOString(), end: end.toISOString() },
      data: entries,
      totalEntries: entries.length,
    };
  }
}