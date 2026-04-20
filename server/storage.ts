import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq, desc, sql, and } from "drizzle-orm";
import {
  users, customers, contacts, deals, parts, preBuildTemplates, quotes, workOrders, agentLogs, purchaseOrders, timeEntries, leads,
  vehicles, partCostHistory, notes, qcChecklists, dealCommunications, vendors,
  type User, type InsertUser,
  type Customer, type InsertCustomer,
  type Contact, type InsertContact,
  type Deal, type InsertDeal,
  type Part, type InsertPart,
  type PreBuildTemplate, type InsertTemplate,
  type Quote, type InsertQuote,
  type WorkOrder, type InsertWorkOrder,
  type AgentLog, type InsertAgentLog,
  type PurchaseOrder, type InsertPurchaseOrder,
  type TimeEntry, type InsertTimeEntry,
  type Lead, type InsertLead,
  type Vehicle, type InsertVehicle,
  type PartCostHistory, type InsertPartCostHistory,
  type Note, type InsertNote,
  type QcChecklist, type InsertQcChecklist,
  type DealComm, type InsertDealComm,
  type Vendor, type InsertVendor,
} from "@shared/schema";

const sqlite = new Database("chiefs_erp.db");
export const db = drizzle(sqlite);

// Run migrations
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'sales',
    email TEXT,
    is_active INTEGER DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'commercial',
    address TEXT,
    billing_address TEXT,
    tax_exempt INTEGER DEFAULT 0,
    email TEXT,
    phone TEXT,
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    role TEXT,
    email TEXT,
    phone TEXT,
    is_primary INTEGER DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS deals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL,
    contact_id INTEGER,
    sales_rep TEXT,
    stage TEXT NOT NULL DEFAULT 'prospect',
    vehicle_make TEXT,
    vehicle_model TEXT,
    vehicle_year TEXT,
    vin TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS parts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    part_number TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT,
    manufacturer TEXT,
    supplier TEXT,
    unit_of_measure TEXT DEFAULT 'ea',
    current_stock REAL DEFAULT 0,
    reorder_point REAL DEFAULT 0,
    reorder_qty REAL DEFAULT 0,
    location TEXT,
    costing_method TEXT DEFAULT 'average',
    cost_price REAL DEFAULT 0,
    sell_price_govt REAL DEFAULT 0,
    sell_price_commercial REAL DEFAULT 0,
    sell_price_retail REAL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT '',
    cost_layers TEXT NOT NULL DEFAULT '[]'
  );
  CREATE TABLE IF NOT EXISTS pre_build_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    vehicle_type TEXT,
    description TEXT,
    estimated_hours REAL DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    line_items TEXT NOT NULL DEFAULT '[]'
  );
  CREATE TABLE IF NOT EXISTS quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    deal_id INTEGER NOT NULL,
    quote_number TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    template_id INTEGER,
    sales_rep TEXT,
    subtotal REAL DEFAULT 0,
    total_discounts REAL DEFAULT 0,
    total_fees REAL DEFAULT 0,
    grand_total REAL DEFAULT 0,
    estimated_hours REAL DEFAULT 0,
    approved_by TEXT,
    notes TEXT,
    line_items TEXT NOT NULL DEFAULT '[]',
    fees TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS work_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    deal_id INTEGER NOT NULL,
    quote_id INTEGER,
    wo_number TEXT NOT NULL,
    stage TEXT NOT NULL DEFAULT 'po_received',
    assigned_tech TEXT,
    estimated_hours REAL DEFAULT 0,
    actual_hours REAL DEFAULT 0,
    vehicle_info TEXT,
    notes TEXT,
    parts_cost REAL DEFAULT 0,
    labor_cost REAL DEFAULT 0,
    total_cost REAL DEFAULT 0,
    revenue REAL DEFAULT 0,
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS purchase_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    po_number TEXT NOT NULL,
    supplier TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    work_order_id INTEGER,
    subtotal REAL DEFAULT 0,
    tax REAL DEFAULT 0,
    shipping REAL DEFAULT 0,
    grand_total REAL DEFAULT 0,
    notes TEXT,
    line_items TEXT NOT NULL DEFAULT '[]',
    created_by TEXT,
    received_at TEXT,
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS time_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    work_order_id INTEGER,
    clock_in TEXT NOT NULL,
    clock_out TEXT,
    hours_worked REAL DEFAULT 0,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL DEFAULT 'manual',
    status TEXT NOT NULL DEFAULT 'new',
    first_name TEXT,
    last_name TEXT,
    email TEXT,
    phone TEXT,
    vehicle_year TEXT,
    vehicle_make TEXT,
    vehicle_model TEXT,
    vehicle_vin TEXT,
    vehicle_stock TEXT,
    comments TEXT,
    request_type TEXT,
    converted_customer_id INTEGER,
    converted_deal_id INTEGER,
    raw_payload TEXT,
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS agent_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_name TEXT NOT NULL,
    trigger_event TEXT NOT NULL,
    output_summary TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    reviewed_by TEXT,
    related_id INTEGER,
    related_type TEXT,
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS vehicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vin TEXT NOT NULL,
    year TEXT,
    make TEXT,
    model TEXT,
    trim TEXT,
    color TEXT,
    mileage REAL DEFAULT 0,
    stock_number TEXT,
    zone TEXT NOT NULL DEFAULT 'dealership',
    status TEXT NOT NULL DEFAULT 'intake',
    condition TEXT,
    purchase_price REAL DEFAULT 0,
    list_price REAL DEFAULT 0,
    notes TEXT,
    customer_id INTEGER,
    intake_checklist TEXT NOT NULL DEFAULT '[]',
    intake_photos TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS part_cost_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    part_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    vendor TEXT,
    unit_cost REAL NOT NULL DEFAULT 0,
    quantity REAL DEFAULT 1,
    po_number TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL,
    entity_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_by TEXT,
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS qc_checklists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    work_order_id INTEGER NOT NULL,
    items TEXT NOT NULL DEFAULT '[]',
    completed_at TEXT,
    completed_by TEXT,
    created_at TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS deal_communications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    deal_id INTEGER NOT NULL,
    agent_name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'note',
    last_contact_date TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT ''
  );
`);
try { sqlite.exec(`ALTER TABLE deals ADD COLUMN assigned_to TEXT`); } catch {}

// Add new columns to existing tables if they don't exist (migration for existing DBs)
try { sqlite.exec(`ALTER TABLE parts ADD COLUMN cost_layers TEXT NOT NULL DEFAULT '[]'`); } catch {}
try { sqlite.exec(`ALTER TABLE quotes ADD COLUMN upfit_config TEXT DEFAULT ''`); } catch {}
try { sqlite.exec(`ALTER TABLE quotes ADD COLUMN customer_id INTEGER`); } catch {}
try { sqlite.exec(`ALTER TABLE work_orders ADD COLUMN parts_manifest TEXT DEFAULT '[]'`); } catch {}
try { sqlite.exec(`ALTER TABLE work_orders ADD COLUMN upfit_config TEXT DEFAULT ''`); } catch {}
try { sqlite.exec(`ALTER TABLE work_orders ADD COLUMN parts_cost REAL DEFAULT 0`); } catch {}
try { sqlite.exec(`ALTER TABLE work_orders ADD COLUMN labor_cost REAL DEFAULT 0`); } catch {}
try { sqlite.exec(`ALTER TABLE work_orders ADD COLUMN total_cost REAL DEFAULT 0`); } catch {}
try { sqlite.exec(`ALTER TABLE work_orders ADD COLUMN revenue REAL DEFAULT 0`); } catch {}
try { sqlite.exec(`ALTER TABLE work_orders ADD COLUMN completed_at TEXT`); } catch {}
// Leads table migration (adds to existing DBs)
try { sqlite.exec(`ALTER TABLE leads ADD COLUMN converted_customer_id INTEGER`); } catch {}
try { sqlite.exec(`ALTER TABLE leads ADD COLUMN converted_deal_id INTEGER`); } catch {}
// Archive columns migration (Phase 3 Session 2)
try { sqlite.exec(`ALTER TABLE customers ADD COLUMN archived_at TEXT`); } catch {}
try { sqlite.exec(`ALTER TABLE deals ADD COLUMN archived_at TEXT`); } catch {}
try { sqlite.exec(`ALTER TABLE quotes ADD COLUMN archived_at TEXT`); } catch {}
try { sqlite.exec(`ALTER TABLE work_orders ADD COLUMN archived_at TEXT`); } catch {}
try { sqlite.exec(`ALTER TABLE parts ADD COLUMN archived_at TEXT`); } catch {}
try { sqlite.exec(`ALTER TABLE vehicles ADD COLUMN archived_at TEXT`); } catch {}

// Sprint migrations — vendors, payments, geofence, pricing fields
try { sqlite.exec(`
  CREATE TABLE IF NOT EXISTS vendors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    contact_name TEXT,
    email TEXT,
    phone TEXT,
    address TEXT,
    account_number TEXT,
    notes TEXT,
    is_active INTEGER DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT ''
  )
`); } catch {}
try { sqlite.exec(`ALTER TABLE parts ADD COLUMN margin_pct REAL DEFAULT 0`); } catch {}
try { sqlite.exec(`ALTER TABLE parts ADD COLUMN markup_pct REAL DEFAULT 0`); } catch {}
try { sqlite.exec(`ALTER TABLE quotes ADD COLUMN down_payment REAL DEFAULT 0`); } catch {}
try { sqlite.exec(`ALTER TABLE quotes ADD COLUMN down_payment_date TEXT`); } catch {}
try { sqlite.exec(`ALTER TABLE quotes ADD COLUMN down_payment_note TEXT`); } catch {}
try { sqlite.exec(`ALTER TABLE quotes ADD COLUMN payments TEXT NOT NULL DEFAULT '[]'`); } catch {}
try { sqlite.exec(`ALTER TABLE quotes ADD COLUMN balance_due REAL DEFAULT 0`); } catch {}
try { sqlite.exec(`ALTER TABLE work_orders ADD COLUMN attached_quote_id INTEGER`); } catch {}
try { sqlite.exec(`ALTER TABLE time_entries ADD COLUMN clock_in_lat REAL`); } catch {}
try { sqlite.exec(`ALTER TABLE time_entries ADD COLUMN clock_in_lng REAL`); } catch {}
try { sqlite.exec(`ALTER TABLE time_entries ADD COLUMN clock_out_lat REAL`); } catch {}
try { sqlite.exec(`ALTER TABLE time_entries ADD COLUMN clock_out_lng REAL`); } catch {}
try { sqlite.exec(`ALTER TABLE time_entries ADD COLUMN geofence_status TEXT DEFAULT 'unknown'`); } catch {}

function now() {
  return new Date().toISOString();
}

export interface IStorage {
  // Users
  getUsers(): User[];
  getUser(id: number): User | undefined;
  getUserByUsername(username: string): User | undefined;
  createUser(data: InsertUser): User;
  updateUser(id: number, data: Partial<InsertUser>): User | undefined;

  // Customers
  getCustomers(includeArchived?: boolean): Customer[];
  getCustomer(id: number): Customer | undefined;
  createCustomer(data: InsertCustomer): Customer;
  updateCustomer(id: number, data: Partial<InsertCustomer>): Customer | undefined;
  deleteCustomer(id: number): void;

  // Contacts
  getContacts(customerId?: number): Contact[];
  createContact(data: InsertContact): Contact;

  // Deals
  getDeals(includeArchived?: boolean): Deal[];
  getDeal(id: number): Deal | undefined;
  createDeal(data: InsertDeal): Deal;
  updateDeal(id: number, data: Partial<InsertDeal>): Deal | undefined;

  // Deal Communications
  getDealComms(dealId: number): DealComm[];
  createDealComm(data: InsertDealComm): DealComm;
  deleteDealComm(id: number): void;

  // Vendors
  getVendors(): Vendor[];
  getVendor(id: number): Vendor | undefined;
  createVendor(data: InsertVendor): Vendor;
  updateVendor(id: number, data: Partial<InsertVendor>): Vendor | undefined;
  deleteVendor(id: number): void;

  // Parts
  getParts(includeArchived?: boolean): Part[];
  getPart(id: number): Part | undefined;
  createPart(data: InsertPart): Part;
  updatePart(id: number, data: Partial<InsertPart>): Part | undefined;
  deletePart(id: number): void;

  // Templates
  getTemplates(): PreBuildTemplate[];
  getTemplate(id: number): PreBuildTemplate | undefined;
  createTemplate(data: InsertTemplate): PreBuildTemplate;

  // Quotes
  getQuotes(includeArchived?: boolean): Quote[];
  getQuote(id: number): Quote | undefined;
  createQuote(data: InsertQuote): Quote;
  updateQuote(id: number, data: Partial<InsertQuote>): Quote | undefined;

  // Work Orders
  getWorkOrders(includeArchived?: boolean): WorkOrder[];
  getWorkOrder(id: number): WorkOrder | undefined;
  createWorkOrder(data: InsertWorkOrder): WorkOrder;
  updateWorkOrder(id: number, data: Partial<InsertWorkOrder>): WorkOrder | undefined;

  // Purchase Orders
  getPurchaseOrders(): PurchaseOrder[];
  getPurchaseOrder(id: number): PurchaseOrder | undefined;
  createPurchaseOrder(data: InsertPurchaseOrder): PurchaseOrder;
  updatePurchaseOrder(id: number, data: Partial<InsertPurchaseOrder>): PurchaseOrder | undefined;
  receivePurchaseOrder(id: number): PurchaseOrder | undefined;

  // Time Entries
  getTimeEntries(userId?: number): TimeEntry[];
  getActiveTimeEntry(userId: number): TimeEntry | undefined;
  createTimeEntry(data: InsertTimeEntry): TimeEntry;
  updateTimeEntry(id: number, data: Partial<InsertTimeEntry>): TimeEntry | undefined;

  // Leads
  getLeads(): Lead[];
  getLead(id: number): Lead | undefined;
  createLead(data: Partial<InsertLead>): Lead;
  updateLead(id: number, data: Partial<InsertLead>): Lead | undefined;
  convertLead(id: number): { customer: Customer; deal: Deal; lead: Lead };

  // Agent Logs
  getAgentLogs(): AgentLog[];
  createAgentLog(data: InsertAgentLog): AgentLog;
  updateAgentLog(id: number, data: Partial<InsertAgentLog>): AgentLog | undefined;

  // Vehicles
  getVehicles(includeArchived?: boolean): Vehicle[];
  getVehicle(id: number): Vehicle | undefined;
  createVehicle(data: InsertVehicle): Vehicle;
  updateVehicle(id: number, data: Partial<InsertVehicle>): Vehicle | undefined;
  deleteVehicle(id: number): void;

  // Part Cost History
  getPartCostHistory(partId: number): PartCostHistory[];
  addPartCostHistory(data: InsertPartCostHistory): PartCostHistory;

  // Notes
  getNotes(entityType: string, entityId: number): Note[];
  createNote(data: InsertNote): Note;
  deleteNote(id: number): void;

  // QC Checklists
  getQcChecklist(workOrderId: number): QcChecklist | undefined;
  createQcChecklist(data: InsertQcChecklist): QcChecklist;
  updateQcChecklist(id: number, data: Partial<InsertQcChecklist>): QcChecklist | undefined;

  // Stats
  getDashboardStats(): {
    activeWorkOrders: number;
    pendingQuotes: number;
    lowStockParts: number;
    agentQueue: number;
    openDeals: number;
    totalCustomers: number;
    openPOs: number;
    activeTechs: number;
    newLeads: number;
  };

  // Reporting
  getReportingData(): {
    monthlyData: { month: string; completedBuilds: number; revenue: number; totalCost: number }[];
    avgBuildCost: number;
    avgBuildTime: number;
    avgBuildRetail: number;
    cogsPerBuild: number;
    totalRevenue: number;
    totalCost: number;
    totalBuilds: number;
  };
}

export class Storage implements IStorage {
  // Users
  getUsers(): User[] {
    return db.select().from(users).all();
  }
  getUser(id: number): User | undefined {
    return db.select().from(users).where(eq(users.id, id)).get();
  }
  getUserByUsername(username: string): User | undefined {
    return db.select().from(users).where(eq(users.username, username)).get();
  }
  createUser(data: InsertUser): User {
    return db.insert(users).values({ ...data, createdAt: now() }).returning().get();
  }
  updateUser(id: number, data: Partial<InsertUser>): User | undefined {
    return db.update(users).set(data).where(eq(users.id, id)).returning().get();
  }

  // Customers
  getCustomers(includeArchived = false): Customer[] {
    if (includeArchived) return db.select().from(customers).orderBy(desc(customers.id)).all();
    return db.select().from(customers).where(sql`archived_at IS NULL`).orderBy(desc(customers.id)).all();
  }
  getCustomer(id: number): Customer | undefined {
    return db.select().from(customers).where(eq(customers.id, id)).get();
  }
  createCustomer(data: InsertCustomer): Customer {
    return db.insert(customers).values({ ...data, createdAt: now() }).returning().get();
  }
  updateCustomer(id: number, data: Partial<InsertCustomer>): Customer | undefined {
    return db.update(customers).set(data).where(eq(customers.id, id)).returning().get();
  }
  deleteCustomer(id: number): void {
    db.delete(customers).where(eq(customers.id, id)).run();
  }

  // Contacts
  getContacts(customerId?: number): Contact[] {
    if (customerId) {
      return db.select().from(contacts).where(eq(contacts.customerId, customerId)).all();
    }
    return db.select().from(contacts).all();
  }
  createContact(data: InsertContact): Contact {
    return db.insert(contacts).values({ ...data, createdAt: now() }).returning().get();
  }

  // Deals
  getDeals(includeArchived = false): Deal[] {
    if (includeArchived) return db.select().from(deals).orderBy(desc(deals.id)).all();
    return db.select().from(deals).where(sql`archived_at IS NULL`).orderBy(desc(deals.id)).all();
  }
  getDeal(id: number): Deal | undefined {
    return db.select().from(deals).where(eq(deals.id, id)).get();
  }
  createDeal(data: InsertDeal): Deal {
    return db.insert(deals).values({ ...data, createdAt: now() }).returning().get();
  }
  updateDeal(id: number, data: Partial<InsertDeal>): Deal | undefined {
    return db.update(deals).set(data).where(eq(deals.id, id)).returning().get();
  }

  // Deal Communications
  getDealComms(dealId: number): DealComm[] {
    return db.select().from(dealCommunications)
      .where(eq(dealCommunications.dealId, dealId))
      .orderBy(desc(dealCommunications.createdAt))
      .all();
  }
  createDealComm(data: InsertDealComm): DealComm {
    return db.insert(dealCommunications).values({ ...data, createdAt: now() }).returning().get();
  }
  deleteDealComm(id: number): void {
    db.delete(dealCommunications).where(eq(dealCommunications.id, id)).run();
  }

  // Vendors
  getVendors(): Vendor[] {
    return db.select().from(vendors).orderBy(vendors.name).all();
  }
  getVendor(id: number): Vendor | undefined {
    return db.select().from(vendors).where(eq(vendors.id, id)).get();
  }
  createVendor(data: InsertVendor): Vendor {
    return db.insert(vendors).values({ ...data, createdAt: now() }).returning().get();
  }
  updateVendor(id: number, data: Partial<InsertVendor>): Vendor | undefined {
    return db.update(vendors).set(data).where(eq(vendors.id, id)).returning().get();
  }
  deleteVendor(id: number): void {
    db.delete(vendors).where(eq(vendors.id, id)).run();
  }

  // Parts
  getParts(includeArchived = false): Part[] {
    if (includeArchived) return db.select().from(parts).orderBy(parts.partNumber).all();
    return db.select().from(parts).where(sql`archived_at IS NULL`).orderBy(parts.partNumber).all();
  }
  getPart(id: number): Part | undefined {
    return db.select().from(parts).where(eq(parts.id, id)).get();
  }
  createPart(data: InsertPart): Part {
    return db.insert(parts).values({ ...data, createdAt: now() }).returning().get();
  }
  updatePart(id: number, data: Partial<InsertPart>): Part | undefined {
    return db.update(parts).set(data).where(eq(parts.id, id)).returning().get();
  }
  deletePart(id: number): void {
    db.delete(parts).where(eq(parts.id, id)).run();
  }

  // Templates
  getTemplates(): PreBuildTemplate[] {
    return db.select().from(preBuildTemplates).all();
  }
  getTemplate(id: number): PreBuildTemplate | undefined {
    return db.select().from(preBuildTemplates).where(eq(preBuildTemplates.id, id)).get();
  }
  createTemplate(data: InsertTemplate): PreBuildTemplate {
    return db.insert(preBuildTemplates).values(data).returning().get();
  }

  // Quotes
  getQuotes(includeArchived = false): Quote[] {
    if (includeArchived) return db.select().from(quotes).orderBy(desc(quotes.id)).all();
    return db.select().from(quotes).where(sql`archived_at IS NULL`).orderBy(desc(quotes.id)).all();
  }
  getQuote(id: number): Quote | undefined {
    return db.select().from(quotes).where(eq(quotes.id, id)).get();
  }
  createQuote(data: InsertQuote): Quote {
    return db.insert(quotes).values({ ...data, createdAt: now() }).returning().get();
  }
  updateQuote(id: number, data: Partial<InsertQuote>): Quote | undefined {
    return db.update(quotes).set(data).where(eq(quotes.id, id)).returning().get();
  }

  // Work Orders
  getWorkOrders(includeArchived = false): WorkOrder[] {
    if (includeArchived) return db.select().from(workOrders).orderBy(desc(workOrders.id)).all();
    return db.select().from(workOrders).where(sql`archived_at IS NULL`).orderBy(desc(workOrders.id)).all();
  }
  getWorkOrder(id: number): WorkOrder | undefined {
    return db.select().from(workOrders).where(eq(workOrders.id, id)).get();
  }
  createWorkOrder(data: InsertWorkOrder): WorkOrder {
    const t = now();
    return db.insert(workOrders).values({ ...data, createdAt: t, updatedAt: t }).returning().get();
  }
  updateWorkOrder(id: number, data: Partial<InsertWorkOrder>): WorkOrder | undefined {
    return db.update(workOrders).set({ ...data, updatedAt: now() }).where(eq(workOrders.id, id)).returning().get();
  }

  // Purchase Orders
  getPurchaseOrders(): PurchaseOrder[] {
    return db.select().from(purchaseOrders).orderBy(desc(purchaseOrders.id)).all();
  }
  getPurchaseOrder(id: number): PurchaseOrder | undefined {
    return db.select().from(purchaseOrders).where(eq(purchaseOrders.id, id)).get();
  }
  createPurchaseOrder(data: InsertPurchaseOrder): PurchaseOrder {
    return db.insert(purchaseOrders).values({ ...data, createdAt: now() }).returning().get();
  }
  updatePurchaseOrder(id: number, data: Partial<InsertPurchaseOrder>): PurchaseOrder | undefined {
    return db.update(purchaseOrders).set(data).where(eq(purchaseOrders.id, id)).returning().get();
  }
  receivePurchaseOrder(id: number): PurchaseOrder | undefined {
    const po = this.getPurchaseOrder(id);
    if (!po) return undefined;
    const items = JSON.parse(po.lineItems || "[]");
    // Auto-update inventory stock for each line item
    for (const item of items) {
      if (item.partId) {
        const part = this.getPart(item.partId);
        if (part) {
          const newStock = (part.currentStock || 0) + (item.qty || 0);
          // Handle cost layers for FIFO
          let costLayers = JSON.parse(part.costLayers || "[]");
          if (part.costingMethod === "fifo") {
            costLayers.push({ qty: item.qty, unitCost: item.unitCost || part.costPrice, date: now() });
          }
          // For average costing, recalculate weighted average
          let newCostPrice = part.costPrice || 0;
          if (part.costingMethod === "average" && newStock > 0) {
            const oldValue = (part.currentStock || 0) * (part.costPrice || 0);
            const newValue = (item.qty || 0) * (item.unitCost || part.costPrice || 0);
            newCostPrice = (oldValue + newValue) / newStock;
          }
          this.updatePart(item.partId, {
            currentStock: newStock,
            costPrice: newCostPrice,
            costLayers: JSON.stringify(costLayers),
          });
          // Auto-add part cost history entry
          this.addPartCostHistory({
            partId: item.partId,
            date: now().split("T")[0],
            vendor: po.supplier,
            unitCost: item.unitCost || part.costPrice || 0,
            quantity: item.qty || 0,
            poNumber: po.poNumber,
            notes: `Auto-recorded from PO ${po.poNumber}`,
          });
        }
      }
    }
    return db.update(purchaseOrders).set({
      status: "received",
      receivedAt: now(),
    }).where(eq(purchaseOrders.id, id)).returning().get();
  }

  // Time Entries
  getTimeEntries(userId?: number): TimeEntry[] {
    if (userId) {
      return db.select().from(timeEntries).where(eq(timeEntries.userId, userId)).orderBy(desc(timeEntries.id)).all();
    }
    return db.select().from(timeEntries).orderBy(desc(timeEntries.id)).all();
  }
  getActiveTimeEntry(userId: number): TimeEntry | undefined {
    return db.select().from(timeEntries)
      .where(and(eq(timeEntries.userId, userId), sql`clock_out IS NULL`))
      .get();
  }
  createTimeEntry(data: InsertTimeEntry): TimeEntry {
    return db.insert(timeEntries).values({ ...data, createdAt: now() }).returning().get();
  }
  updateTimeEntry(id: number, data: Partial<InsertTimeEntry>): TimeEntry | undefined {
    return db.update(timeEntries).set(data).where(eq(timeEntries.id, id)).returning().get();
  }

  // Leads
  getLeads(): Lead[] {
    return db.select().from(leads).orderBy(desc(leads.id)).all();
  }
  getLead(id: number): Lead | undefined {
    return db.select().from(leads).where(eq(leads.id, id)).get();
  }
  createLead(data: Partial<InsertLead>): Lead {
    return db.insert(leads).values({ ...(data as any), createdAt: now() }).returning().get();
  }
  updateLead(id: number, data: Partial<InsertLead>): Lead | undefined {
    return db.update(leads).set(data as any).where(eq(leads.id, id)).returning().get();
  }
  convertLead(id: number): { customer: Customer; deal: Deal; lead: Lead } {
    const lead = this.getLead(id);
    if (!lead) throw new Error("Lead not found");
    // Create or find customer by email
    let customer: Customer | undefined;
    if (lead.email) {
      customer = db.select().from(customers).where(eq(customers.email, lead.email)).get();
    }
    if (!customer) {
      customer = this.createCustomer({
        name: [lead.firstName, lead.lastName].filter(Boolean).join(" ") || "Unknown",
        type: "commercial",
        email: lead.email || undefined,
        phone: lead.phone || undefined,
      });
    }
    // Create deal linked to customer
    const deal = this.createDeal({
      customerId: customer.id,
      stage: "prospect",
      vehicleMake: lead.vehicleMake || undefined,
      vehicleModel: lead.vehicleModel || undefined,
      vehicleYear: lead.vehicleYear || undefined,
      vin: lead.vehicleVin || undefined,
      notes: `Converted from ${lead.source} lead. ${lead.comments || ""}`.trim(),
    });
    // Mark lead as converted
    const updatedLead = this.updateLead(id, {
      status: "converted",
      convertedCustomerId: customer.id,
      convertedDealId: deal.id,
    })!;
    return { customer, deal, lead: updatedLead };
  }

  // Agent Logs
  getAgentLogs(): AgentLog[] {
    return db.select().from(agentLogs).orderBy(desc(agentLogs.id)).all();
  }
  createAgentLog(data: InsertAgentLog): AgentLog {
    return db.insert(agentLogs).values({ ...data, createdAt: now() }).returning().get();
  }
  updateAgentLog(id: number, data: Partial<InsertAgentLog>): AgentLog | undefined {
    return db.update(agentLogs).set(data).where(eq(agentLogs.id, id)).returning().get();
  }

  // Vehicles
  getVehicles(includeArchived = false): Vehicle[] {
    if (includeArchived) return db.select().from(vehicles).orderBy(desc(vehicles.id)).all();
    return db.select().from(vehicles).where(sql`archived_at IS NULL`).orderBy(desc(vehicles.id)).all();
  }
  getVehicle(id: number): Vehicle | undefined {
    return db.select().from(vehicles).where(eq(vehicles.id, id)).get();
  }
  createVehicle(data: InsertVehicle): Vehicle {
    return db.insert(vehicles).values({ ...data, createdAt: now() }).returning().get();
  }
  updateVehicle(id: number, data: Partial<InsertVehicle>): Vehicle | undefined {
    return db.update(vehicles).set(data).where(eq(vehicles.id, id)).returning().get();
  }
  deleteVehicle(id: number): void {
    db.delete(vehicles).where(eq(vehicles.id, id)).run();
  }

  // Part Cost History
  getPartCostHistory(partId: number): PartCostHistory[] {
    return db.select().from(partCostHistory).where(eq(partCostHistory.partId, partId)).orderBy(desc(partCostHistory.id)).all();
  }
  addPartCostHistory(data: InsertPartCostHistory): PartCostHistory {
    return db.insert(partCostHistory).values({ ...data, createdAt: now() }).returning().get();
  }

  // Notes
  getNotes(entityType: string, entityId: number): Note[] {
    return db.select().from(notes)
      .where(and(eq(notes.entityType, entityType), eq(notes.entityId, entityId)))
      .orderBy(desc(notes.id)).all();
  }
  createNote(data: InsertNote): Note {
    return db.insert(notes).values({ ...data, createdAt: now() }).returning().get();
  }
  deleteNote(id: number): void {
    db.delete(notes).where(eq(notes.id, id)).run();
  }

  // QC Checklists
  getQcChecklist(workOrderId: number): QcChecklist | undefined {
    return db.select().from(qcChecklists).where(eq(qcChecklists.workOrderId, workOrderId)).get();
  }
  createQcChecklist(data: InsertQcChecklist): QcChecklist {
    return db.insert(qcChecklists).values({ ...data, createdAt: now() }).returning().get();
  }
  updateQcChecklist(id: number, data: Partial<InsertQcChecklist>): QcChecklist | undefined {
    return db.update(qcChecklists).set(data).where(eq(qcChecklists.id, id)).returning().get();
  }

  getDashboardStats() {
    const activeWO = db.select({ count: sql<number>`count(*)` }).from(workOrders)
      .where(sql`stage NOT IN ('delivered')`).get()?.count ?? 0;
    const pendingQ = db.select({ count: sql<number>`count(*)` }).from(quotes)
      .where(sql`status IN ('draft', 'pending_review')`).get()?.count ?? 0;
    const lowStock = db.select({ count: sql<number>`count(*)` }).from(parts)
      .where(sql`current_stock <= reorder_point AND reorder_point > 0`).get()?.count ?? 0;
    const agentQ = db.select({ count: sql<number>`count(*)` }).from(agentLogs)
      .where(eq(agentLogs.status, "pending")).get()?.count ?? 0;
    const openDeals = db.select({ count: sql<number>`count(*)` }).from(deals)
      .where(sql`stage NOT IN ('delivered', 'lost')`).get()?.count ?? 0;
    const totalCustomers = db.select({ count: sql<number>`count(*)` }).from(customers).get()?.count ?? 0;
    const openPOs = db.select({ count: sql<number>`count(*)` }).from(purchaseOrders)
      .where(sql`status NOT IN ('received', 'cancelled')`).get()?.count ?? 0;
    const activeTechs = db.select({ count: sql<number>`count(DISTINCT user_id)` }).from(timeEntries)
      .where(sql`clock_out IS NULL`).get()?.count ?? 0;
    const newLeads = db.select({ count: sql<number>`count(*)` }).from(leads)
      .where(eq(leads.status, "new")).get()?.count ?? 0;
    return {
      activeWorkOrders: Number(activeWO),
      pendingQuotes: Number(pendingQ),
      lowStockParts: Number(lowStock),
      agentQueue: Number(agentQ),
      openDeals: Number(openDeals),
      totalCustomers: Number(totalCustomers),
      openPOs: Number(openPOs),
      activeTechs: Number(activeTechs),
      newLeads: Number(newLeads),
    };
  }

  getReportingData() {
    const allWOs = db.select().from(workOrders).all();
    const completedWOs = allWOs.filter(w => w.stage === "delivered" && w.completedAt);

    // Generate 12 months of data
    const monthlyMap = new Map<string, { completedBuilds: number; revenue: number; totalCost: number }>();
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      monthlyMap.set(key, { completedBuilds: 0, revenue: 0, totalCost: 0 });
    }

    for (const wo of completedWOs) {
      if (wo.completedAt) {
        const d = new Date(wo.completedAt);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const entry = monthlyMap.get(key);
        if (entry) {
          entry.completedBuilds++;
          entry.revenue += wo.revenue || 0;
          entry.totalCost += wo.totalCost || 0;
        }
      }
    }

    const monthlyData = Array.from(monthlyMap.entries()).map(([month, data]) => ({ month, ...data }));
    const totalBuilds = completedWOs.length || 1; // avoid divide by zero
    const totalRevenue = completedWOs.reduce((s, w) => s + (w.revenue || 0), 0);
    const totalCost = completedWOs.reduce((s, w) => s + (w.totalCost || 0), 0);
    const totalHours = completedWOs.reduce((s, w) => s + (w.actualHours || 0), 0);
    const totalPartsCost = completedWOs.reduce((s, w) => s + (w.partsCost || 0), 0);

    return {
      monthlyData,
      avgBuildCost: totalCost / totalBuilds,
      avgBuildTime: totalHours / totalBuilds,
      avgBuildRetail: totalRevenue / totalBuilds,
      cogsPerBuild: totalPartsCost / totalBuilds,
      totalRevenue,
      totalCost,
      totalBuilds: completedWOs.length,
    };
  }
}

export const storage = new Storage();

// Seed demo data if empty
const customerCount = db.select({ count: sql<number>`count(*)` }).from(customers).get()?.count ?? 0;
if (Number(customerCount) === 0) {
  // Users: 4 roles
  storage.createUser({ username: "admin", password: "admin123", displayName: "Nikit Bhatt", role: "admin", email: "nikit@chiefspursuit.com" });
  storage.createUser({ username: "mike", password: "mike123", displayName: "Mike Torres", role: "sales", email: "mike@chiefspursuit.com" });
  storage.createUser({ username: "lisa", password: "lisa123", displayName: "Lisa Park", role: "sales", email: "lisa@chiefspursuit.com" });
  storage.createUser({ username: "warehouse", password: "warehouse123", displayName: "Derek Johnson", role: "warehouse", email: "derek@chiefspursuit.com" });
  storage.createUser({ username: "carlos", password: "carlos123", displayName: "Carlos Martinez", role: "tech", email: "carlos@chiefspursuit.com" });
  storage.createUser({ username: "deon", password: "deon123", displayName: "Deon Williams", role: "tech", email: "deon@chiefspursuit.com" });

  const c1 = storage.createCustomer({ name: "Metro Police Dept", type: "government", email: "fleet@metropd.gov", phone: "555-0100", address: "100 Main St, Metro City", billingAddress: "100 Main St, Metro City", taxExempt: true });
  const c2 = storage.createCustomer({ name: "Apex Security Group", type: "commercial", email: "ops@apexsg.com", phone: "555-0200", address: "500 Commerce Blvd" });
  const c3 = storage.createCustomer({ name: "Summit County Sheriff", type: "government", email: "fleet@summitco.gov", phone: "555-0300", taxExempt: true });

  storage.createContact({ customerId: c1.id, name: "John Rivera", role: "Fleet Manager", email: "jrivera@metropd.gov", phone: "555-0101", isPrimary: true });
  storage.createContact({ customerId: c2.id, name: "Sarah Kim", role: "Operations Director", email: "skim@apexsg.com", phone: "555-0201", isPrimary: true });

  const d1 = storage.createDeal({ customerId: c1.id, salesRep: "Mike T.", stage: "po_received", vehicleMake: "Ford", vehicleModel: "F-150", vehicleYear: "2025", vin: "1FTFW1E50RFA12345" });
  const d2 = storage.createDeal({ customerId: c2.id, salesRep: "Lisa P.", stage: "quote_sent", vehicleMake: "Chevy", vehicleModel: "Silverado", vehicleYear: "2024", vin: "1GCUYDED5RZ234567" });
  const d3 = storage.createDeal({ customerId: c3.id, salesRep: "Mike T.", stage: "prospect", vehicleMake: "Ford", vehicleModel: "Explorer", vehicleYear: "2025" });

  const p1 = storage.createPart({ partNumber: "LS-LED-BAR-48", description: '48" LED Light Bar — Dual Row', category: "Lighting", manufacturer: "Whelen", supplier: "Emergency Equipment Supply", currentStock: 12, reorderPoint: 5, reorderQty: 10, costPrice: 285, sellPriceGovt: 380, sellPriceCommercial: 420, sellPriceRetail: 499, costingMethod: "average", costLayers: "[]" });
  const p2 = storage.createPart({ partNumber: "CAGE-INT-F150", description: "Interior Cage — Ford F-150 Crew Cab", category: "Containment", manufacturer: "Pro-Gard", supplier: "Fleet Upfit Supply", currentStock: 4, reorderPoint: 3, reorderQty: 6, costPrice: 890, sellPriceGovt: 1180, sellPriceCommercial: 1290, sellPriceRetail: 1450, costingMethod: "average", costLayers: "[]" });
  const p3 = storage.createPart({ partNumber: "CNS-MDT-MNT-UNV", description: "Console MDT Mount — Universal", category: "Consoles", manufacturer: "Havis", supplier: "Fleet Upfit Supply", currentStock: 8, reorderPoint: 4, reorderQty: 8, costPrice: 340, sellPriceGovt: 450, sellPriceCommercial: 490, sellPriceRetail: 559, costingMethod: "fifo", costLayers: JSON.stringify([{ qty: 8, unitCost: 340, date: "2026-03-01T00:00:00.000Z" }]) });
  const p4 = storage.createPart({ partNumber: "SIREN-SA-315P", description: "100W Siren / PA System", category: "Siren & PA", manufacturer: "Federal Signal", supplier: "Emergency Equipment Supply", currentStock: 2, reorderPoint: 4, reorderQty: 6, costPrice: 195, sellPriceGovt: 260, sellPriceCommercial: 285, sellPriceRetail: 319, costingMethod: "average", costLayers: "[]" });
  const p5 = storage.createPart({ partNumber: "WNCH-9500-LB", description: "9500 lb Winch — Electric", category: "Recovery", manufacturer: "Warn", supplier: "Off-Road Outfitters", currentStock: 3, reorderPoint: 2, reorderQty: 4, costPrice: 620, sellPriceGovt: 820, sellPriceCommercial: 880, sellPriceRetail: 999, costingMethod: "average", costLayers: "[]" });
  storage.createPart({ partNumber: "WRAP-BLK-VNL", description: "Matte Black Vinyl Wrap — Per Panel", category: "Wrap & Vinyl", manufacturer: "3M", supplier: "Vinyl Source Pro", currentStock: 25, reorderPoint: 10, reorderQty: 20, costPrice: 48, sellPriceGovt: 65, sellPriceCommercial: 70, sellPriceRetail: 85, costingMethod: "average", costLayers: "[]" });

  storage.createTemplate({ name: "Basic Patrol Package", vehicleType: "Sedan / SUV", description: "Standard patrol upfit: light bar, siren, cage, console", estimatedHours: 12, isActive: true, lineItems: JSON.stringify([{ partId: p1.id, quantity: 1 }, { partId: p4.id, quantity: 1 }, { partId: p2.id, quantity: 1 }, { partId: p3.id, quantity: 1 }]) });
  storage.createTemplate({ name: "Full Pursuit Package", vehicleType: "Sedan", description: "Complete patrol pursuit package with all enforcement equipment", estimatedHours: 18, isActive: true, lineItems: JSON.stringify([{ partId: p1.id, quantity: 1 }, { partId: p4.id, quantity: 1 }, { partId: p2.id, quantity: 1 }, { partId: p3.id, quantity: 1 }]) });
  storage.createTemplate({ name: "Tactical SUV Package", vehicleType: "SUV / Truck", description: "Tactical upfit with winch, lighting, cage", estimatedHours: 22, isActive: true, lineItems: JSON.stringify([{ partId: p1.id, quantity: 1 }, { partId: p5.id, quantity: 1 }, { partId: p2.id, quantity: 1 }]) });

  const q1 = storage.createQuote({ dealId: d1.id, quoteNumber: "Q-2026-0041", status: "pending_review", salesRep: "Mike T.", subtotal: 2370, totalDiscounts: 0, totalFees: 195.90, grandTotal: 2565.90, estimatedHours: 14, lineItems: JSON.stringify([{ partId: p1.id, description: '48" LED Light Bar', qty: 1, unitPrice: 380, discount: 0, lineTotal: 380, installHrs: 2 }, { partId: p4.id, description: "100W Siren / PA System", qty: 1, unitPrice: 260, discount: 0, lineTotal: 260, installHrs: 1.5 }, { partId: p2.id, description: "Interior Cage — F-150", qty: 1, unitPrice: 1180, discount: 0, lineTotal: 1180, installHrs: 8 }, { partId: p3.id, description: "MDT Mount — Universal", qty: 1, unitPrice: 450, discount: 0, lineTotal: 450, installHrs: 1.5 }]), fees: JSON.stringify([{ feeType: "Buy Board Fee", calculationType: "percent", value: 3, amount: 71.10 }, { feeType: "Shop Supplies", calculationType: "percent", value: 4, amount: 94.80 }]) });
  const q2 = storage.createQuote({ dealId: d2.id, quoteNumber: "Q-2026-0040", status: "sent", salesRep: "Lisa P.", subtotal: 1760, totalDiscounts: 0, totalFees: 105.60, grandTotal: 1865.60, estimatedHours: 10, lineItems: JSON.stringify([{ partId: p1.id, description: '48" LED Light Bar', qty: 1, unitPrice: 420, discount: 0, lineTotal: 420, installHrs: 2 }, { partId: p5.id, description: "9500 lb Winch", qty: 1, unitPrice: 880, discount: 50, lineTotal: 830, installHrs: 6 }, { partId: p4.id, description: "100W Siren / PA", qty: 1, unitPrice: 285, discount: 0, lineTotal: 285, installHrs: 1.5 }]), fees: JSON.stringify([{ feeType: "Shop Supplies", calculationType: "percent", value: 4, amount: 70.40 }, { feeType: "Shipping", calculationType: "flat", value: 35, amount: 35 }]) });

  // Work orders with cost/revenue data for reporting
  storage.createWorkOrder({ dealId: d1.id, quoteId: q1.id, woNumber: "WO-2026-0038", stage: "upfitting", assignedTech: "Carlos M.", estimatedHours: 14, actualHours: 9.5, vehicleInfo: "2025 Ford F-150 · VIN 1FTFW1E50RFA12345", notes: "Priority — promised delivery Friday", partsCost: 1710, laborCost: 665, totalCost: 2375, revenue: 2565.90 });
  storage.createWorkOrder({ dealId: d2.id, quoteId: q2.id, woNumber: "WO-2026-0037", stage: "qc_review", assignedTech: "Deon W.", estimatedHours: 10, actualHours: 10.5, vehicleInfo: "2024 Chevy Silverado · VIN 1GCUYDED5RZ234567", partsCost: 1100, laborCost: 735, totalCost: 1835, revenue: 1865.60 });
  storage.createWorkOrder({ dealId: d3.id, quoteId: undefined, woNumber: "WO-2026-0036", stage: "ready_for_pickup", assignedTech: "Carlos M.", estimatedHours: 18, actualHours: 17, vehicleInfo: "2024 Ford Explorer · VIN 1FMSK8DH4RGB99001", partsCost: 2100, laborCost: 1190, totalCost: 3290, revenue: 4250 });

  // Historical completed work orders for MoM reporting (last 12 months)
  const historicalMonths = [];
  const nowDate = new Date();
  for (let i = 11; i >= 1; i--) {
    const d = new Date(nowDate.getFullYear(), nowDate.getMonth() - i, 15);
    historicalMonths.push(d.toISOString());
  }
  const histData = [
    { woNum: "WO-2025-0501", hours: 16, partsCost: 1800, laborCost: 960, totalCost: 2760, revenue: 3650, month: historicalMonths[0] },
    { woNum: "WO-2025-0502", hours: 12, partsCost: 1450, laborCost: 720, totalCost: 2170, revenue: 2890, month: historicalMonths[0] },
    { woNum: "WO-2025-0601", hours: 20, partsCost: 2200, laborCost: 1200, totalCost: 3400, revenue: 4500, month: historicalMonths[1] },
    { woNum: "WO-2025-0701", hours: 14, partsCost: 1600, laborCost: 840, totalCost: 2440, revenue: 3200, month: historicalMonths[2] },
    { woNum: "WO-2025-0702", hours: 18, partsCost: 2100, laborCost: 1080, totalCost: 3180, revenue: 4100, month: historicalMonths[2] },
    { woNum: "WO-2025-0703", hours: 10, partsCost: 950, laborCost: 600, totalCost: 1550, revenue: 2100, month: historicalMonths[2] },
    { woNum: "WO-2025-0801", hours: 22, partsCost: 2500, laborCost: 1320, totalCost: 3820, revenue: 5100, month: historicalMonths[3] },
    { woNum: "WO-2025-0802", hours: 15, partsCost: 1700, laborCost: 900, totalCost: 2600, revenue: 3450, month: historicalMonths[3] },
    { woNum: "WO-2025-0901", hours: 12, partsCost: 1350, laborCost: 720, totalCost: 2070, revenue: 2750, month: historicalMonths[4] },
    { woNum: "WO-2025-0902", hours: 16, partsCost: 1900, laborCost: 960, totalCost: 2860, revenue: 3800, month: historicalMonths[4] },
    { woNum: "WO-2025-1001", hours: 14, partsCost: 1550, laborCost: 840, totalCost: 2390, revenue: 3150, month: historicalMonths[5] },
    { woNum: "WO-2025-1002", hours: 20, partsCost: 2300, laborCost: 1200, totalCost: 3500, revenue: 4650, month: historicalMonths[5] },
    { woNum: "WO-2025-1003", hours: 11, partsCost: 1100, laborCost: 660, totalCost: 1760, revenue: 2350, month: historicalMonths[5] },
    { woNum: "WO-2025-1101", hours: 18, partsCost: 2050, laborCost: 1080, totalCost: 3130, revenue: 4200, month: historicalMonths[6] },
    { woNum: "WO-2025-1102", hours: 13, partsCost: 1500, laborCost: 780, totalCost: 2280, revenue: 3000, month: historicalMonths[6] },
    { woNum: "WO-2025-1201", hours: 16, partsCost: 1850, laborCost: 960, totalCost: 2810, revenue: 3750, month: historicalMonths[7] },
    { woNum: "WO-2025-1202", hours: 22, partsCost: 2600, laborCost: 1320, totalCost: 3920, revenue: 5200, month: historicalMonths[7] },
    { woNum: "WO-2026-0101", hours: 15, partsCost: 1750, laborCost: 900, totalCost: 2650, revenue: 3500, month: historicalMonths[8] },
    { woNum: "WO-2026-0102", hours: 19, partsCost: 2200, laborCost: 1140, totalCost: 3340, revenue: 4450, month: historicalMonths[8] },
    { woNum: "WO-2026-0103", hours: 12, partsCost: 1400, laborCost: 720, totalCost: 2120, revenue: 2800, month: historicalMonths[8] },
    { woNum: "WO-2026-0201", hours: 17, partsCost: 1950, laborCost: 1020, totalCost: 2970, revenue: 3950, month: historicalMonths[9] },
    { woNum: "WO-2026-0202", hours: 14, partsCost: 1600, laborCost: 840, totalCost: 2440, revenue: 3250, month: historicalMonths[9] },
    { woNum: "WO-2026-0301", hours: 21, partsCost: 2400, laborCost: 1260, totalCost: 3660, revenue: 4850, month: historicalMonths[10] },
    { woNum: "WO-2026-0302", hours: 16, partsCost: 1800, laborCost: 960, totalCost: 2760, revenue: 3700, month: historicalMonths[10] },
    { woNum: "WO-2026-0303", hours: 11, partsCost: 1200, laborCost: 660, totalCost: 1860, revenue: 2500, month: historicalMonths[10] },
  ];

  for (const h of histData) {
    storage.createWorkOrder({
      dealId: d1.id, woNumber: h.woNum, stage: "delivered", assignedTech: "Carlos M.",
      estimatedHours: h.hours, actualHours: h.hours,
      vehicleInfo: "Historical Build", partsCost: h.partsCost, laborCost: h.laborCost,
      totalCost: h.totalCost, revenue: h.revenue, completedAt: h.month,
    });
  }

  // Purchase orders
  storage.createPurchaseOrder({
    poNumber: "PO-2026-0015", supplier: "Emergency Equipment Supply", status: "sent",
    subtotal: 1170, tax: 0, shipping: 45, grandTotal: 1215,
    lineItems: JSON.stringify([{ partId: p4.id, description: "100W Siren / PA System", qty: 6, unitCost: 195, lineTotal: 1170 }]),
    createdBy: "Admin",
  });
  storage.createPurchaseOrder({
    poNumber: "PO-2026-0016", supplier: "Fleet Upfit Supply", status: "draft",
    subtotal: 5340, tax: 0, shipping: 85, grandTotal: 5425,
    lineItems: JSON.stringify([
      { partId: p2.id, description: "Interior Cage — F-150", qty: 6, unitCost: 890, lineTotal: 5340 },
    ]),
    createdBy: "Admin",
  });

  // Agent logs
  storage.createAgentLog({ agentName: "Quote Agent", triggerEvent: "New quote Q-2026-0041 initiated", outputSummary: "Draft quote generated for Metro Police Dept F-150 patrol upfit. 4 line items, estimated 14 hrs, grand total $2,565.90 with Buy Board and shop supplies fees applied.", status: "pending", relatedId: q1.id, relatedType: "quote" });
  storage.createAgentLog({ agentName: "Inventory Agent", triggerEvent: "WO-2026-0038 parts check", outputSummary: "All 4 parts for WO-2026-0038 confirmed in stock. Light bar (12 units), cage (4 units), siren (2 units — at reorder threshold), MDT mount (8 units).", status: "approved", reviewedBy: "Admin", relatedId: 1, relatedType: "work_order" });
  storage.createAgentLog({ agentName: "Comms Agent", triggerEvent: "WO-2026-0037 QC passed", outputSummary: "Draft pickup scheduling email ready for Apex Security Group (Sarah Kim). Vehicle: 2024 Silverado. Estimated pickup window: Thursday 8am–5pm.", status: "pending", relatedId: 2, relatedType: "work_order" });
  storage.createAgentLog({ agentName: "Workflow Agent", triggerEvent: "SLA check — WO-2026-0037 in QC Review 26 hrs", outputSummary: "Work order WO-2026-0037 has been in QC Review stage for 26 hours, exceeding the 24-hour SLA threshold. Action required.", status: "pending", relatedId: 2, relatedType: "work_order" });
  storage.createAgentLog({ agentName: "Inventory Agent", triggerEvent: "Reorder threshold — SA-315P Siren", outputSummary: "100W Siren / PA (SA-315P) stock is at 2 units, at or below reorder point of 4. Draft PO for 6 units from Emergency Equipment Supply ($1,170 cost) ready for review.", status: "pending", relatedId: p4.id, relatedType: "part" });
}
