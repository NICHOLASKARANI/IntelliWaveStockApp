-- ============================================================================
-- INTELLIWAVESTOCKAPP - DATABASE MIGRATION
-- PostgreSQL Initial Schema Migration
-- ============================================================================

-- Enable Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ============================================================================
-- CREATE ENUM TYPES
-- ============================================================================

DO $$ BEGIN
    CREATE TYPE "TenantTier" AS ENUM ('FREE', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE', 'UNLIMITED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "TenantStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'TRIAL', 'CANCELLED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED', 'PENDING', 'LOCKED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "UserRole" AS ENUM ('SUPER_ADMIN', 'TENANT_ADMIN', 'BRANCH_MANAGER', 'INVENTORY_MANAGER', 'SALES_MANAGER', 'FINANCE_MANAGER', 'HR_MANAGER', 'ACCOUNTANT', 'CASHIER', 'EMPLOYEE', 'CUSTOMER', 'SUPPLIER');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "OrganizationType" AS ENUM ('RETAIL', 'RESTAURANT', 'PHARMACY', 'WHOLESALE', 'DISTRIBUTION', 'MANUFACTURING', 'SERVICE', 'OTHER');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "StockMovementType" AS ENUM ('PURCHASE', 'SALE', 'RETURN', 'TRANSFER_IN', 'TRANSFER_OUT', 'ADJUSTMENT', 'COUNT', 'WASTE', 'PRODUCTION');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "SaleStatus" AS ENUM ('PENDING', 'COMPLETED', 'VOIDED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'ON_HOLD');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'MPESA', 'AIRTEL_MONEY', 'CARD', 'BANK_TRANSFER', 'CHEQUE', 'STRIPE', 'PAYPAL', 'FLUTTERWAVE', 'PESAPAL', 'MOBILE_BANKING', 'CREDIT', 'OTHER');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'SENT', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED', 'VOIDED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "PurchaseOrderStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "LeaveType" AS ENUM ('ANNUAL', 'SICK', 'MATERNITY', 'PATERNITY', 'UNPAID', 'COMPASSIONATE', 'STUDY', 'OTHER');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'HALF_DAY', 'OVERTIME', 'ON_LEAVE');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "EmploymentStatus" AS ENUM ('ACTIVE', 'PROBATION', 'SUSPENDED', 'TERMINATED', 'RESIGNED', 'RETIRED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "PayrollStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PROCESSED', 'PAID', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "TransactionStatus" AS ENUM ('INITIATED', 'PROCESSING', 'COMPLETED', 'FAILED', 'REVERSED', 'TIMEOUT');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "CurrencyCode" AS ENUM ('KES', 'UGX', 'TZS', 'NGN', 'GHS', 'ZAR', 'USD', 'GBP', 'EUR', 'CAD', 'AUD', 'INR', 'CNY', 'JPY', 'AED', 'SAR');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "AIPredictionType" AS ENUM ('SALES_FORECAST', 'INVENTORY_FORECAST', 'REORDER_PREDICTION', 'FRAUD_DETECTION', 'PRICE_RECOMMENDATION', 'CASH_FLOW_FORECAST', 'CUSTOMER_CHURN', 'DEMAND_PREDICTION');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "AIConfidenceLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- ============================================================================
-- CREATE FUNCTIONS & TRIGGERS
-- ============================================================================

-- Function to auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Function to generate invoice numbers
CREATE OR REPLACE FUNCTION generate_invoice_number()
RETURNS TRIGGER AS $$
DECLARE
    tenant_prefix TEXT;
    next_number INT;
BEGIN
    SELECT COALESCE(s.slug, 'DEF') INTO tenant_prefix
    FROM tenants t
    LEFT JOIN organizations o ON o.tenant_id = t.id
    LEFT JOIN settings s ON s.tenant_id = t.id AND s.key = 'invoice_prefix'
    WHERE t.id = NEW.tenant_id
    LIMIT 1;
    
    SELECT COALESCE(COUNT(*) + 1, 1) INTO next_number
    FROM invoices
    WHERE tenant_id = NEW.tenant_id;
    
    NEW.invoice_number := 'INV-' || tenant_prefix || '-' || LPAD(next_number::TEXT, 6, '0');
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Function to handle soft deletes
CREATE OR REPLACE FUNCTION soft_delete()
RETURNS TRIGGER AS $$
BEGIN
    NEW.deleted_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- ============================================================================
-- CREATE INDEXES FOR PERFORMANCE
-- ============================================================================

-- Full-text search indexes
CREATE INDEX idx_products_name_trgm ON products USING gin (name gin_trgm_ops);
CREATE INDEX idx_customers_name_trgm ON customers USING gin (first_name gin_trgm_ops, last_name gin_trgm_ops);
CREATE INDEX idx_suppliers_name_trgm ON suppliers USING gin (company_name gin_trgm_ops);

-- Partial indexes for active records
CREATE INDEX idx_products_active ON products (id) WHERE is_active = true;
CREATE INDEX idx_customers_active ON customers (id) WHERE is_active = true;
CREATE INDEX idx_users_active ON users (id) WHERE status = 'ACTIVE';

-- Composite indexes for common queries
CREATE INDEX idx_sales_tenant_date ON sales (tenant_id, sale_date DESC);
CREATE INDEX idx_stock_movements_product_date ON stock_movements (product_id, created_at DESC);
CREATE INDEX idx_invoices_status_due ON invoices (status, due_date);
CREATE INDEX idx_notifications_user_unread ON notifications (user_id, created_at DESC) WHERE is_read = false;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

-- Enable RLS on all tenant-scoped tables
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;

-- Create policy: Users can only see data from their tenant
CREATE POLICY tenant_isolation ON organizations
    FOR ALL
    USING (tenant_id = current_setting('app.current_tenant_id')::uuid);

CREATE POLICY tenant_isolation ON branches
    FOR ALL
    USING (organization_id IN (
        SELECT id FROM organizations 
        WHERE tenant_id = current_setting('app.current_tenant_id')::uuid
    ));

-- ============================================================================
-- MATERIALIZED VIEWS FOR ANALYTICS
-- ============================================================================

-- Daily sales summary
CREATE MATERIALIZED VIEW mv_daily_sales_summary AS
SELECT
    tenant_id,
    DATE(sale_date) as sale_day,
    COUNT(*) as total_transactions,
    SUM(total) as total_revenue,
    SUM(discount_amount) as total_discounts,
    SUM(tax_amount) as total_tax,
    AVG(total) as avg_transaction_value,
    COUNT(DISTINCT customer_id) as unique_customers
FROM sales
WHERE status IN ('COMPLETED', 'PARTIALLY_REFUNDED')
GROUP BY tenant_id, DATE(sale_date);

CREATE UNIQUE INDEX idx_mv_daily_sales ON mv_daily_sales_summary (tenant_id, sale_day);

-- Product performance
CREATE MATERIALIZED VIEW mv_product_performance AS
SELECT
    p.tenant_id,
    p.id as product_id,
    p.name as product_name,
    p.sku,
    c.name as category_name,
    COUNT(si.id) as times_sold,
    SUM(si.quantity) as total_quantity_sold,
    SUM(si.total) as total_revenue,
    AVG(si.unit_price) as avg_selling_price,
    p.cost_price as avg_cost_price,
    SUM(si.total) - (SUM(si.quantity) * p.cost_price) as gross_profit
FROM products p
LEFT JOIN sale_items si ON si.product_id = p.id
LEFT JOIN sales s ON s.id = si.sale_id AND s.status IN ('COMPLETED', 'PARTIALLY_REFUNDED')
LEFT JOIN categories c ON c.id = p.category_id
GROUP BY p.tenant_id, p.id, p.name, p.sku, c.name, p.cost_price;

CREATE UNIQUE INDEX idx_mv_product_perf ON mv_product_performance (tenant_id, product_id);

-- Inventory status
CREATE MATERIALIZED VIEW mv_inventory_status AS
SELECT
    si.warehouse_id,
    w.name as warehouse_name,
    p.tenant_id,
    COUNT(DISTINCT si.product_id) as unique_products,
    SUM(si.quantity) as total_quantity,
    SUM(si.quantity * p.cost_price) as total_inventory_value,
    SUM(si.quantity * p.selling_price) as total_retail_value,
    COUNT(CASE WHEN si.quantity <= p.reorder_point THEN 1 END) as products_below_reorder
FROM stock_items si
JOIN warehouses w ON w.id = si.warehouse_id
JOIN products p ON p.id = si.product_id AND p.is_active = true
GROUP BY si.warehouse_id, w.name, p.tenant_id;

CREATE UNIQUE INDEX idx_mv_inventory_status ON mv_inventory_status (tenant_id, warehouse_id);

-- ============================================================================
-- SEED DEFAULT DATA
-- ============================================================================

-- Default chart of accounts for new tenants
CREATE OR REPLACE FUNCTION create_default_chart_of_accounts(tenant_uuid UUID)
RETURNS VOID AS $$
DECLARE
    asset_id UUID;
    liability_id UUID;
    equity_id UUID;
    income_id UUID;
    expense_id UUID;
BEGIN
    -- Asset accounts
    INSERT INTO chart_of_accounts (tenant_id, code, name, type, subtype, is_system) VALUES
    (tenant_uuid, '1000', 'Assets', 'ASSET', NULL, true)
    RETURNING id INTO asset_id;
    
    INSERT INTO chart_of_accounts (tenant_id, code, name, type, subtype, parent_id, is_system) VALUES
    (tenant_uuid, '1100', 'Current Assets', 'ASSET', 'CURRENT_ASSET', asset_id, true),
    (tenant_uuid, '1110', 'Cash in Hand', 'ASSET', 'CASH', asset_id, true),
    (tenant_uuid, '1120', 'Bank Accounts', 'ASSET', 'BANK', asset_id, true),
    (tenant_uuid, '1130', 'Accounts Receivable', 'ASSET', 'RECEIVABLE', asset_id, true),
    (tenant_uuid, '1140', 'Inventory', 'ASSET', 'INVENTORY', asset_id, true),
    (tenant_uuid, '1200', 'Fixed Assets', 'ASSET', 'FIXED_ASSET', asset_id, true);
    
    -- Liability accounts
    INSERT INTO chart_of_accounts (tenant_id, code, name, type, subtype, is_system) VALUES
    (tenant_uuid, '2000', 'Liabilities', 'LIABILITY', NULL, true)
    RETURNING id INTO liability_id;
    
    INSERT INTO chart_of_accounts (tenant_id, code, name, type, subtype, parent_id, is_system) VALUES
    (tenant_uuid, '2100', 'Current Liabilities', 'LIABILITY', 'CURRENT_LIABILITY', liability_id, true),
    (tenant_uuid, '2110', 'Accounts Payable', 'LIABILITY', 'PAYABLE', liability_id, true),
    (tenant_uuid, '2120', 'Tax Payable', 'LIABILITY', 'TAX', liability_id, true);
    
    -- Equity accounts
    INSERT INTO chart_of_accounts (tenant_id, code, name, type, subtype, is_system) VALUES
    (tenant_uuid, '3000', 'Equity', 'EQUITY', NULL, true)
    RETURNING id INTO equity_id;
    
    INSERT INTO chart_of_accounts (tenant_id, code, name, type, subtype, parent_id, is_system) VALUES
    (tenant_uuid, '3100', 'Owner Equity', 'EQUITY', 'OWNER_EQUITY', equity_id, true),
    (tenant_uuid, '3200', 'Retained Earnings', 'EQUITY', 'RETAINED_EARNINGS', equity_id, true);
    
    -- Income accounts
    INSERT INTO chart_of_accounts (tenant_id, code, name, type, subtype, is_system) VALUES
    (tenant_uuid, '4000', 'Income', 'INCOME', NULL, true)
    RETURNING id INTO income_id;
    
    INSERT INTO chart_of_accounts (tenant_id, code, name, type, subtype, parent_id, is_system) VALUES
    (tenant_uuid, '4100', 'Sales Revenue', 'INCOME', 'SALES', income_id, true),
    (tenant_uuid, '4200', 'Service Revenue', 'INCOME', 'SERVICE', income_id, true),
    (tenant_uuid, '4300', 'Other Income', 'INCOME', 'OTHER_INCOME', income_id, true);
    
    -- Expense accounts
    INSERT INTO chart_of_accounts (tenant_id, code, name, type, subtype, is_system) VALUES
    (tenant_uuid, '5000', 'Expenses', 'EXPENSE', NULL, true)
    RETURNING id INTO expense_id;
    
    INSERT INTO chart_of_accounts (tenant_id, code, name, type, subtype, parent_id, is_system) VALUES
    (tenant_uuid, '5100', 'Cost of Goods Sold', 'EXPENSE', 'COGS', expense_id, true),
    (tenant_uuid, '5200', 'Operating Expenses', 'EXPENSE', 'OPERATING', expense_id, true),
    (tenant_uuid, '5210', 'Rent', 'EXPENSE', 'RENT', expense_id, true),
    (tenant_uuid, '5220', 'Salaries', 'EXPENSE', 'SALARY', expense_id, true),
    (tenant_uuid, '5230', 'Utilities', 'EXPENSE', 'UTILITY', expense_id, true),
    (tenant_uuid, '5300', 'Marketing', 'EXPENSE', 'MARKETING', expense_id, true);
END;
$$ LANGUAGE plpgsql;

-- Create default admin user function
CREATE OR REPLACE FUNCTION create_super_admin()
RETURNS VOID AS $$
DECLARE
    admin_tenant_id UUID;
    admin_org_id UUID;
    admin_branch_id UUID;
    admin_user_id UUID;
BEGIN
    -- Create super admin tenant
    INSERT INTO tenants (id, name, slug, email, tier, status)
    VALUES (gen_random_uuid(), 'IntelliWave Admin', 'intelliwave-admin', 'admin@intelliwave.app', 'UNLIMITED', 'ACTIVE')
    ON CONFLICT (slug) DO NOTHING
    RETURNING id INTO admin_tenant_id;
    
    IF admin_tenant_id IS NULL THEN
        SELECT id INTO admin_tenant_id FROM tenants WHERE slug = 'intelliwave-admin';
    END IF;
    
    -- Create organization
    INSERT INTO organizations (id, tenant_id, name, type, is_default)
    VALUES (gen_random_uuid(), admin_tenant_id, 'IntelliWave Technologies', 'OTHER', true)
    ON CONFLICT DO NOTHING
    RETURNING id INTO admin_org_id;
    
    IF admin_org_id IS NULL THEN
        SELECT id INTO admin_org_id FROM organizations WHERE tenant_id = admin_tenant_id LIMIT 1;
    END IF;
    
    -- Create branch
    INSERT INTO branches (id, organization_id, name, is_headquarters)
    VALUES (gen_random_uuid(), admin_org_id, 'Head Office', true)
    ON CONFLICT DO NOTHING
    RETURNING id INTO admin_branch_id;
    
    IF admin_branch_id IS NULL THEN
        SELECT id INTO admin_branch_id FROM branches WHERE organization_id = admin_org_id LIMIT 1;
    END IF;
    
    -- Create super admin user (password: Admin@123456)
    INSERT INTO users (id, tenant_id, organization_id, branch_id, email, password_hash, first_name, last_name, role, status, email_verified_at)
    VALUES (
        gen_random_uuid(),
        admin_tenant_id,
        admin_org_id,
        admin_branch_id,
        'admin@intelliwave.app',
        '$2b$12$LJ3m4ys3Lk0TSwHCpNqrDO9CqCxQTZ3ViUx5VOxpXpLCGjZcVFS3y',
        'Super',
        'Admin',
        'SUPER_ADMIN',
        'ACTIVE',
        NOW()
    )
    ON CONFLICT (email) DO NOTHING;
    
    -- Create default chart of accounts
    PERFORM create_default_chart_of_accounts(admin_tenant_id);
    
    -- Create default units
    INSERT INTO units (tenant_id, name, symbol, type) VALUES
    (admin_tenant_id, 'Piece', 'pc', 'piece'),
    (admin_tenant_id, 'Kilogram', 'kg', 'weight'),
    (admin_tenant_id, 'Gram', 'g', 'weight'),
    (admin_tenant_id, 'Litre', 'L', 'volume'),
    (admin_tenant_id, 'Millilitre', 'mL', 'volume'),
    (admin_tenant_id, 'Meter', 'm', 'length'),
    (admin_tenant_id, 'Box', 'box', 'package'),
    (admin_tenant_id, 'Carton', 'ctn', 'package'),
    (admin_tenant_id, 'Dozen', 'doz', 'package'),
    (admin_tenant_id, 'Pair', 'pr', 'pair')
    ON CONFLICT DO NOTHING;
    
    -- Create default tax rates
    INSERT INTO tax_rates (tenant_id, name, code, rate, type, is_default) VALUES
    (admin_tenant_id, 'VAT 16%', 'VAT16', 16.00, 'VAT', true),
    (admin_tenant_id, 'VAT 0%', 'VAT0', 0.00, 'VAT', false),
    (admin_tenant_id, 'VAT Exempt', 'VATEX', 0.00, 'VAT', false)
    ON CONFLICT DO NOTHING;
    
    -- Create default subscription
    INSERT INTO subscriptions (tenant_id, plan, tier, status, max_users, max_branches, max_products)
    VALUES (admin_tenant_id, 'Enterprise Unlimited', 'UNLIMITED', 'ACTIVE', 999999, 999999, 999999)
    ON CONFLICT DO NOTHING;
    
END;
$$ LANGUAGE plpgsql;

-- Execute seed function
SELECT create_super_admin();