import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// ── Users ─────────────────────────────────────────────────────────────────────
export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull(),
  password: text("password").notNull(),
  displayName: text("display_name").notNull(),
  role: text("role").notNull().default("sales"), // admin | sales | warehouse | tech
  email: text("email"),
  isActive: integer("is_active", { mode: "boolean" }).default(true),
  createdAt: text("created_at").notNull().default(""),
});
export const insertUserSchema = createInsertSchema(users).omit({ id: true, createdAt: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// ── Vendors ──────────────────────────────────────────────────────────────────
export const vendors = sqliteTable("vendors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  contactName: text("contact_name"),
  email: text("email"),
  phone: text("phone"),
  address: text("address"),
  accountNumber: text("account_number"),
  notes: text("notes"),
  isActive: integer("is_active", { mode: "boolean" }).default(true),
  createdAt: text("created_at").notNull().default(""),
});
export const insertVendorSchema = createInsertSchema(vendors).omit({ id: true, createdAt: true });
export type InsertVendor = z.infer<typeof insertVendorSchema>;
export type Vendor = typeof vendors.$inferSelect;

// ── Customers ────────────────────────────────────────────────────────────────
export const customers = sqliteTable("customers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  type: text("type").notNull().default("commercial"), // government | commercial | retail
  address: text("address"),
  billingAddress: text("billing_address"),
  taxExempt: integer("tax_exempt", { mode: "boolean" }).default(false),
  email: text("email"),
  phone: text("phone"),
  createdAt: text("created_at").notNull().default(""),
  archivedAt: text("archived_at"),
});
export const insertCustomerSchema = createInsertSchema(customers).omit({ id: true, createdAt: true });
export type InsertCustomer = z.infer<typeof insertCustomerSchema>;
export type Customer = typeof customers.$inferSelect;

// ── Contacts ─────────────────────────────────────────────────────────────────
export const contacts = sqliteTable("contacts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  customerId: integer("customer_id").notNull(),
  name: text("name").notNull(),
  role: text("role"),
  email: text("email"),
  phone: text("phone"),
  isPrimary: integer("is_primary", { mode: "boolean" }).default(false),
  createdAt: text("created_at").notNull().default(""),
});
export const insertContactSchema = createInsertSchema(contacts).omit({ id: true, createdAt: true });
export type InsertContact = z.infer<typeof insertContactSchema>;
export type Contact = typeof contacts.$inferSelect;

// ── Deals ─────────────────────────────────────────────────────────────────────
export const deals = sqliteTable("deals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  customerId: integer("customer_id").notNull(),
  contactId: integer("contact_id"),
  salesRep: text("sales_rep"),
  assignedTo: text("assigned_to"),
  stage: text("stage").notNull().default("prospect"), // prospect | quote_sent | po_received | in_production | delivered | lost
  vehicleMake: text("vehicle_make"),
  vehicleModel: text("vehicle_model"),
  vehicleYear: text("vehicle_year"),
  vin: text("vin"),
  notes: text("notes"),
  createdAt: text("created_at").notNull().default(""),
  archivedAt: text("archived_at"),
});
export const insertDealSchema = createInsertSchema(deals).omit({ id: true, createdAt: true });
export type InsertDeal = z.infer<typeof insertDealSchema>;
export type Deal = typeof deals.$inferSelect;

// ── Deal Communications ───────────────────────────────────────────────────────
export const dealCommunications = sqliteTable("deal_communications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  dealId: integer("deal_id").notNull(),
  agentName: text("agent_name").notNull(),
  type: text("type").notNull().default("note"), // call | email | in_person | note
  lastContactDate: text("last_contact_date").notNull().default(""),
  message: text("message").notNull(),
  createdAt: text("created_at").notNull().default(""),
});
export const insertDealCommSchema = createInsertSchema(dealCommunications).omit({ id: true, createdAt: true });
export type InsertDealComm = z.infer<typeof insertDealCommSchema>;
export type DealComm = typeof dealCommunications.$inferSelect;

// ── Parts ─────────────────────────────────────────────────────────────────────
export const parts = sqliteTable("parts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  partNumber: text("part_number").notNull(),
  description: text("description").notNull(),
  category: text("category"),
  manufacturer: text("manufacturer"),  // maps to vendor name
  supplier: text("supplier"),          // maps to vendor name
  unitOfMeasure: text("unit_of_measure").default("ea"),
  currentStock: real("current_stock").default(0),
  reorderPoint: real("reorder_point").default(0),
  reorderQty: real("reorder_qty").default(0),
  location: text("location"),
  costingMethod: text("costing_method").default("average"), // fifo | average
  // Renamed: costPrice → internalCost, sellPriceGovt/Commercial → price (single sell price)
  costPrice: real("cost_price").default(0),       // kept column name for DB compat, labeled "Internal Cost" in UI
  sellPriceGovt: real("sell_price_govt").default(0), // kept for compat, but primary "Price" in UI
  sellPriceCommercial: real("sell_price_commercial").default(0), // kept for compat, hidden in UI
  sellPriceRetail: real("sell_price_retail").default(0),
  // Margin / markup (stored as percentages, e.g. 30 = 30%)
  marginPct: real("margin_pct").default(0),
  markupPct: real("markup_pct").default(0),
  createdAt: text("created_at").notNull().default(""),
  // FIFO cost layer history stored as JSON: [{ qty, unitCost, date }]
  costLayers: text("cost_layers").notNull().default("[]"),
  archivedAt: text("archived_at"),
});
export const insertPartSchema = createInsertSchema(parts).omit({ id: true, createdAt: true });
export type InsertPart = z.infer<typeof insertPartSchema>;
export type Part = typeof parts.$inferSelect;

// ── Pre-Build Templates ───────────────────────────────────────────────────────
export const preBuildTemplates = sqliteTable("pre_build_templates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  vehicleType: text("vehicle_type"),
  description: text("description"),
  estimatedHours: real("estimated_hours").default(0),
  isActive: integer("is_active", { mode: "boolean" }).default(true),
  lineItems: text("line_items").notNull().default("[]"), // JSON array of { partId, quantity, installHours }
});
export const insertTemplateSchema = createInsertSchema(preBuildTemplates).omit({ id: true });
export type InsertTemplate = z.infer<typeof insertTemplateSchema>;
export type PreBuildTemplate = typeof preBuildTemplates.$inferSelect;

// ── Quotes ────────────────────────────────────────────────────────────────────
export const quotes = sqliteTable("quotes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  dealId: integer("deal_id").notNull(),
  quoteNumber: text("quote_number").notNull(),
  status: text("status").notNull().default("draft"), // draft | pending_review | approved | sent | po_received | rejected
  templateId: integer("template_id"),
  salesRep: text("sales_rep"),
  subtotal: real("subtotal").default(0),
  totalDiscounts: real("total_discounts").default(0),
  totalFees: real("total_fees").default(0),
  grandTotal: real("grand_total").default(0),
  estimatedHours: real("estimated_hours").default(0),
  approvedBy: text("approved_by"),
  notes: text("notes"),
  lineItems: text("line_items").notNull().default("[]"), // JSON: [{partId,partNumber,description,qty,unitPrice,discount,discountType,lineTotal,installHrs,techNotes}]
  fees: text("fees").notNull().default("[]"), // JSON: [{id,feeType,feeKind,calculationType,value,amount,isFixed,canRemove}]
  upfitConfig: text("upfit_config").default(""), // JSON: saved upfit builder diagram config
  customerId: integer("customer_id"),
  // Payment tracking
  downPayment: real("down_payment").default(0),
  downPaymentDate: text("down_payment_date"),
  downPaymentNote: text("down_payment_note"),
  payments: text("payments").notNull().default("[]"), // JSON: [{id,amount,date,method,note}]
  balanceDue: real("balance_due").default(0),
  createdAt: text("created_at").notNull().default(""),
  archivedAt: text("archived_at"),
});
export const insertQuoteSchema = createInsertSchema(quotes).omit({ id: true, createdAt: true });
export type InsertQuote = z.infer<typeof insertQuoteSchema>;
export type Quote = typeof quotes.$inferSelect;

// ── Work Orders ───────────────────────────────────────────────────────────────
export const workOrders = sqliteTable("work_orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  dealId: integer("deal_id").notNull(),
  quoteId: integer("quote_id"),
  woNumber: text("wo_number").notNull(),
  stage: text("stage").notNull().default("po_received"), // po_received | parts_sourcing | vehicle_in | upfitting | qc_review | ready_for_pickup | delivered
  assignedTech: text("assigned_tech"),
  estimatedHours: real("estimated_hours").default(0),
  actualHours: real("actual_hours").default(0),
  vehicleInfo: text("vehicle_info"),
  notes: text("notes"),
  partsManifest: text("parts_manifest").default("[]"), // JSON: [{partId, partNumber, description, qty, notes}]
  upfitConfig: text("upfit_config").default(""), // JSON: copied from quote upfit builder config
  attachedQuoteId: integer("attached_quote_id"), // quote linked to this WO (for PDF attachment)
  // Cost tracking for reporting
  partsCost: real("parts_cost").default(0),
  laborCost: real("labor_cost").default(0),
  totalCost: real("total_cost").default(0),
  revenue: real("revenue").default(0),
  completedAt: text("completed_at"),
  createdAt: text("created_at").notNull().default(""),
  updatedAt: text("updated_at").notNull().default(""),
  archivedAt: text("archived_at"),
});
export const insertWorkOrderSchema = createInsertSchema(workOrders).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertWorkOrder = z.infer<typeof insertWorkOrderSchema>;
export type WorkOrder = typeof workOrders.$inferSelect;

// ── Purchase Orders ───────────────────────────────────────────────────────────
export const purchaseOrders = sqliteTable("purchase_orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  poNumber: text("po_number").notNull(),
  supplier: text("supplier").notNull(),
  status: text("status").notNull().default("draft"), // draft | sent | partially_received | received | cancelled
  workOrderId: integer("work_order_id"),
  subtotal: real("subtotal").default(0),
  tax: real("tax").default(0),
  shipping: real("shipping").default(0),
  grandTotal: real("grand_total").default(0),
  notes: text("notes"),
  lineItems: text("line_items").notNull().default("[]"), // JSON: [{ partId, description, qty, unitCost, lineTotal, receivedQty }]
  createdBy: text("created_by"),
  receivedAt: text("received_at"),
  createdAt: text("created_at").notNull().default(""),
});
export const insertPurchaseOrderSchema = createInsertSchema(purchaseOrders).omit({ id: true, createdAt: true });
export type InsertPurchaseOrder = z.infer<typeof insertPurchaseOrderSchema>;
export type PurchaseOrder = typeof purchaseOrders.$inferSelect;

// ── Time Entries (Tech Time Clock) ────────────────────────────────────────────
export const timeEntries = sqliteTable("time_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  workOrderId: integer("work_order_id"),
  clockIn: text("clock_in").notNull(),
  clockOut: text("clock_out"),
  hoursWorked: real("hours_worked").default(0),
  notes: text("notes"),
  // Geofence
  clockInLat: real("clock_in_lat"),
  clockInLng: real("clock_in_lng"),
  clockOutLat: real("clock_out_lat"),
  clockOutLng: real("clock_out_lng"),
  geofenceStatus: text("geofence_status").default("unknown"), // inside | outside | unknown
  createdAt: text("created_at").notNull().default(""),
});
export const insertTimeEntrySchema = createInsertSchema(timeEntries).omit({ id: true, createdAt: true });
export type InsertTimeEntry = z.infer<typeof insertTimeEntrySchema>;
export type TimeEntry = typeof timeEntries.$inferSelect;

// ── Leads (Inbound from CarGurus, CarsForSale, etc.) ────────────────────────
export const leads = sqliteTable("leads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  source: text("source").notNull().default("manual"), // cargurus | carsforsale | manual | other
  status: text("status").notNull().default("new"), // new | contacted | converted | lost
  // Prospect info
  firstName: text("first_name"),
  lastName: text("last_name"),
  email: text("email"),
  phone: text("phone"),
  // Vehicle of interest
  vehicleYear: text("vehicle_year"),
  vehicleMake: text("vehicle_make"),
  vehicleModel: text("vehicle_model"),
  vehicleVin: text("vehicle_vin"),
  vehicleStock: text("vehicle_stock"),
  // Lead details
  comments: text("comments"),
  requestType: text("request_type"), // pricing | test_drive | finance | trade_in | general
  // Conversion tracking
  convertedCustomerId: integer("converted_customer_id"),
  convertedDealId: integer("converted_deal_id"),
  // Raw payload for audit
  rawPayload: text("raw_payload"),
  createdAt: text("created_at").notNull().default(""),
});
export const insertLeadSchema = createInsertSchema(leads).omit({ id: true, createdAt: true });
export type InsertLead = z.infer<typeof insertLeadSchema>;
export type Lead = typeof leads.$inferSelect;

// ── Vehicles (Lot Tracker) ───────────────────────────────────────────────────
export const vehicles = sqliteTable("vehicles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  vin: text("vin").notNull(),
  year: text("year"),
  make: text("make"),
  model: text("model"),
  trim: text("trim"),
  color: text("color"),
  mileage: real("mileage").default(0),
  stockNumber: text("stock_number"),
  zone: text("zone").notNull().default("dealership"), // dealership | upfitting | govdeals | sames
  status: text("status").notNull().default("intake"), // intake | available | in_upfitting | ready_pickup | delivered | sold
  condition: text("condition"),
  purchasePrice: real("purchase_price").default(0),
  listPrice: real("list_price").default(0),
  notes: text("notes"),
  customerId: integer("customer_id"),
  intakeChecklist: text("intake_checklist").notNull().default("[]"), // JSON
  intakePhotos: text("intake_photos").notNull().default("[]"), // JSON array of base64/urls
  createdAt: text("created_at").notNull().default(""),
  archivedAt: text("archived_at"),
});
export const insertVehicleSchema = createInsertSchema(vehicles).omit({ id: true, createdAt: true });
export type InsertVehicle = z.infer<typeof insertVehicleSchema>;
export type Vehicle = typeof vehicles.$inferSelect;

// ── Part Cost History ─────────────────────────────────────────────────────────
export const partCostHistory = sqliteTable("part_cost_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  partId: integer("part_id").notNull(),
  date: text("date").notNull(),
  vendor: text("vendor"),
  unitCost: real("unit_cost").notNull().default(0),
  quantity: real("quantity").default(1),
  poNumber: text("po_number"),
  notes: text("notes"),
  createdAt: text("created_at").notNull().default(""),
});
export const insertPartCostHistorySchema = createInsertSchema(partCostHistory).omit({ id: true, createdAt: true });
export type InsertPartCostHistory = z.infer<typeof insertPartCostHistorySchema>;
export type PartCostHistory = typeof partCostHistory.$inferSelect;

// ── Internal Notes ────────────────────────────────────────────────────────────
export const notes = sqliteTable("notes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  entityType: text("entity_type").notNull(), // customer | deal | quote | vehicle | work_order
  entityId: integer("entity_id").notNull(),
  content: text("content").notNull(),
  createdBy: text("created_by"),
  createdAt: text("created_at").notNull().default(""),
});
export const insertNoteSchema = createInsertSchema(notes).omit({ id: true, createdAt: true });
export type InsertNote = z.infer<typeof insertNoteSchema>;
export type Note = typeof notes.$inferSelect;

// ── QC Checklists ─────────────────────────────────────────────────────────────
export const qcChecklists = sqliteTable("qc_checklists", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workOrderId: integer("work_order_id").notNull(),
  items: text("items").notNull().default("[]"), // JSON array of {label, checked, checkedBy, checkedAt}
  completedAt: text("completed_at"),
  completedBy: text("completed_by"),
  createdAt: text("created_at").notNull().default(""),
});
export const insertQcChecklistSchema = createInsertSchema(qcChecklists).omit({ id: true, createdAt: true });
export type InsertQcChecklist = z.infer<typeof insertQcChecklistSchema>;
export type QcChecklist = typeof qcChecklists.$inferSelect;

// ── Agent Logs ────────────────────────────────────────────────────────────────
export const agentLogs = sqliteTable("agent_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  agentName: text("agent_name").notNull(),
  triggerEvent: text("trigger_event").notNull(),
  outputSummary: text("output_summary").notNull(),
  status: text("status").notNull().default("pending"), // pending | approved | dismissed | sent
  reviewedBy: text("reviewed_by"),
  relatedId: integer("related_id"),
  relatedType: text("related_type"),
  createdAt: text("created_at").notNull().default(""),
});
export const insertAgentLogSchema = createInsertSchema(agentLogs).omit({ id: true, createdAt: true });
export type InsertAgentLog = z.infer<typeof insertAgentLogSchema>;
export type AgentLog = typeof agentLogs.$inferSelect;
