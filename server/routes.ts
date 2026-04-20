import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { insertCustomerSchema, insertDealSchema, insertPartSchema, insertQuoteSchema, insertWorkOrderSchema, insertAgentLogSchema, insertContactSchema, insertTemplateSchema, insertPurchaseOrderSchema, insertTimeEntrySchema, insertUserSchema, insertLeadSchema, insertVehicleSchema, insertPartCostHistorySchema, insertNoteSchema, insertQcChecklistSchema, insertDealCommSchema, insertVendorSchema } from "@shared/schema";
import { XMLParser } from "fast-xml-parser";

// ── ADF/XML Lead Parser ───────────────────────────────────────────────────────
const xmlParser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", parseTagValue: true });

function parseAdfXml(xml: string): Partial<{
  firstName: string; lastName: string; email: string; phone: string;
  vehicleYear: string; vehicleMake: string; vehicleModel: string;
  vehicleVin: string; vehicleStock: string; comments: string; requestType: string;
}> {
  try {
    const parsed = xmlParser.parse(xml);
    const adf = parsed?.adf ?? parsed?.ADF ?? {};
    const prospect = adf?.prospect ?? {};
    const customer = prospect?.customer ?? {};
    const contact = customer?.contact ?? {};
    const vehicle = prospect?.vehicle ?? {};
    const request = prospect?.requestdate ?? prospect?.request ?? {};

    // Name — can be nested under name.part or direct string
    let firstName = "";
    let lastName = "";
    if (typeof contact?.name === "string") {
      const parts = contact.name.trim().split(" ");
      firstName = parts[0] ?? "";
      lastName = parts.slice(1).join(" ");
    } else if (contact?.name) {
      const nameParts = Array.isArray(contact.name.part) ? contact.name.part : [contact.name.part];
      for (const part of nameParts) {
        if (!part) continue;
        const partType = part["@_type"] || "";
        if (partType === "first") firstName = String(part["#text"] ?? part ?? "");
        else if (partType === "last") lastName = String(part["#text"] ?? part ?? "");
      }
    }

    // Email
    let email = "";
    if (contact?.email) {
      email = typeof contact.email === "string" ? contact.email : String(contact.email["#text"] ?? contact.email ?? "");
    }

    // Phone
    let phone = "";
    if (contact?.phone) {
      const phoneRaw = Array.isArray(contact.phone) ? contact.phone[0] : contact.phone;
      phone = typeof phoneRaw === "string" ? phoneRaw : String(phoneRaw["#text"] ?? phoneRaw ?? "");
    }

    // Vehicle
    let vehicleYear = "", vehicleMake = "", vehicleModel = "", vehicleVin = "", vehicleStock = "";
    if (vehicle) {
      vehicleYear = String(vehicle.year ?? vehicle["@_year"] ?? "");
      vehicleMake = String(vehicle.make ?? "");
      vehicleModel = String(vehicle.model ?? "");
      vehicleVin = String(vehicle.vin ?? "");
      vehicleStock = String(vehicle.stock ?? "");
    }

    // Comments
    let commentsRaw = prospect?.comments ?? prospect?.comment ?? "";
    const comments = typeof commentsRaw === "object" ? (commentsRaw?.["#text"] ?? JSON.stringify(commentsRaw)) : String(commentsRaw);
    let rtRaw = request?.type ?? "";
    const requestType = typeof rtRaw === "object" ? (rtRaw?.["#text"] ?? "") : String(rtRaw);

    return { firstName, lastName, email, phone, vehicleYear, vehicleMake, vehicleModel, vehicleVin, vehicleStock, comments, requestType };
  } catch {
    return {};
  }
}

// Detect lead source from email sender / subject
function detectSource(fromEmail: string = "", subject: string = "", body: string = ""): string {
  const combined = (fromEmail + subject + body).toLowerCase();
  if (combined.includes("cargurus")) return "cargurus";
  if (combined.includes("carsforsale")) return "carsforsale";
  if (combined.includes("cars.com")) return "carscom";
  if (combined.includes("autotrader")) return "autotrader";
  return "other";
}

interface VinResult {
  make: string;
  model: string;
  year: string;
  trim: string;
  bodyClass: string;
  driveType: string;
  fuelType: string;
  engineCylinders: string;
  engineDisplacement: string;
  transmissionStyle: string;
  doors: string;
  gvwr: string;
  plantCountry: string;
  plantCity: string;
  vehicleType: string;
  errorCode: string;
  errorText: string;
}

export function registerRoutes(httpServer: Server, app: Express) {
  // ── Auth ──────────────────────────────────────────────────────────────
  app.post("/api/auth/login", (req, res) => {
    const { username, password } = req.body;
    const user = storage.getUserByUsername(username);
    if (!user || user.password !== password) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    // Return user without password
    const { password: _, ...safeUser } = user;
    res.json(safeUser);
  });

  // ── Users ─────────────────────────────────────────────────────────────
  app.get("/api/users", (_req, res) => {
    const allUsers = storage.getUsers().map(u => {
      const { password: _, ...safe } = u;
      return safe;
    });
    res.json(allUsers);
  });
  app.post("/api/users", (req, res) => {
    const parsed = insertUserSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const user = storage.createUser(parsed.data);
    const { password: _, ...safe } = user;
    res.status(201).json(safe);
  });

  // Dashboard
  app.get("/api/dashboard/stats", (_req, res) => {
    res.json(storage.getDashboardStats());
  });

  // Reporting
  app.get("/api/reporting", (_req, res) => {
    res.json(storage.getReportingData());
  });

  // Customers
  app.get("/api/customers", (_req, res) => res.json(storage.getCustomers()));
  app.get("/api/customers/:id", (req, res) => {
    const c = storage.getCustomer(Number(req.params.id));
    if (!c) return res.status(404).json({ message: "Not found" });
    res.json(c);
  });
  app.post("/api/customers", (req, res) => {
    const parsed = insertCustomerSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createCustomer(parsed.data));
  });
  app.patch("/api/customers/:id", (req, res) => {
    const updated = storage.updateCustomer(Number(req.params.id), req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });
  app.delete("/api/customers/:id", (req, res) => {
    storage.deleteCustomer(Number(req.params.id));
    res.status(204).send();
  });

  // Contacts
  app.get("/api/contacts", (req, res) => {
    const customerId = req.query.customerId ? Number(req.query.customerId) : undefined;
    res.json(storage.getContacts(customerId));
  });
  app.post("/api/contacts", (req, res) => {
    const parsed = insertContactSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createContact(parsed.data));
  });

  // Deals
  app.get("/api/deals", (_req, res) => res.json(storage.getDeals()));
  app.get("/api/deals/:id", (req, res) => {
    const d = storage.getDeal(Number(req.params.id));
    if (!d) return res.status(404).json({ message: "Not found" });
    res.json(d);
  });
  app.post("/api/deals", (req, res) => {
    const parsed = insertDealSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createDeal(parsed.data));
  });
  app.patch("/api/deals/:id", (req, res) => {
    const updated = storage.updateDeal(Number(req.params.id), req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });

  // Vendors
  app.get("/api/vendors", (_req, res) => res.json(storage.getVendors()));
  app.post("/api/vendors", (req, res) => {
    const parsed = insertVendorSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createVendor(parsed.data));
  });
  app.patch("/api/vendors/:id", (req, res) => {
    const updated = storage.updateVendor(Number(req.params.id), req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });
  app.delete("/api/vendors/:id", (req, res) => {
    storage.deleteVendor(Number(req.params.id));
    res.json({ success: true });
  });

  // Deal Communications
  app.get("/api/deals/:id/comms", (req, res) => {
    res.json(storage.getDealComms(Number(req.params.id)));
  });
  app.post("/api/deals/:id/comms", (req, res) => {
    const body = { ...req.body, dealId: Number(req.params.id) };
    const parsed = insertDealCommSchema.safeParse(body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createDealComm(parsed.data));
  });
  app.delete("/api/deals/comms/:commId", (req, res) => {
    storage.deleteDealComm(Number(req.params.commId));
    res.json({ success: true });
  });

  // Parts
  app.get("/api/parts", (_req, res) => res.json(storage.getParts()));
  app.post("/api/parts", (req, res) => {
    const parsed = insertPartSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createPart(parsed.data));
  });
  app.patch("/api/parts/:id", (req, res) => {
    const updated = storage.updatePart(Number(req.params.id), req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });
  app.delete("/api/parts/:id", (req, res) => {
    storage.deletePart(Number(req.params.id));
    res.status(204).send();
  });

  // Templates
  app.get("/api/templates", (_req, res) => res.json(storage.getTemplates()));
  app.post("/api/templates", (req, res) => {
    const parsed = insertTemplateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createTemplate(parsed.data));
  });

  // Quotes
  app.get("/api/quotes", (_req, res) => res.json(storage.getQuotes()));
  app.get("/api/quotes/:id", (req, res) => {
    const q = storage.getQuote(Number(req.params.id));
    if (!q) return res.status(404).json({ message: "Not found" });
    res.json(q);
  });
  app.post("/api/quotes", (req, res) => {
    const parsed = insertQuoteSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createQuote(parsed.data));
  });
  app.patch("/api/quotes/:id", (req, res) => {
    const updated = storage.updateQuote(Number(req.params.id), req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });

  // Convert quote to work order
  app.post("/api/quotes/:id/convert-to-wo", (req, res) => {
    const quote = storage.getQuote(Number(req.params.id));
    if (!quote) return res.status(404).json({ message: "Quote not found" });
    const deal = storage.getDeal(quote.dealId);
    if (!deal) return res.status(404).json({ message: "Deal not found" });
    // Build parts manifest from quote line items (no pricing — just part info + qty + notes)
    const lineItems = JSON.parse(quote.lineItems || "[]");
    const partsManifest = lineItems.map((item: any) => ({
      partId: item.partId || null,
      partNumber: item.partNumber || "",
      description: item.description || "",
      qty: item.qty || 1,
      notes: item.techNotes || item.notes || "",
    }));
    const woNumber = `WO-${Date.now().toString().slice(-6)}`;
    const vehicleInfo = [deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ") || "";
    const newWO = storage.createWorkOrder({
      dealId: deal.id,
      quoteId: quote.id,
      woNumber,
      stage: "po_received",
      assignedTech: null,
      estimatedHours: quote.estimatedHours || 0,
      actualHours: 0,
      vehicleInfo,
      notes: quote.notes || "",
      partsManifest: JSON.stringify(partsManifest),
      upfitConfig: quote.upfitConfig || "",
      partsCost: 0, laborCost: 0, totalCost: 0, revenue: quote.grandTotal || 0,
    } as any);
    // Mark quote as po_received
    storage.updateQuote(quote.id, { status: "po_received" });
    res.status(201).json(newWO);
  });

  // Parts on-order status: given a part description, check active POs
  app.get("/api/parts/on-order-status", (req, res) => {
    const pos = storage.getPurchaseOrders();
    const openPos = pos.filter(p => !["received", "cancelled"].includes(p.status));
    // Return map of partId -> { poNumber, status }
    const onOrder: Record<number, { poNumber: string; status: string }[]> = {};
    for (const po of openPos) {
      const items = JSON.parse(po.lineItems || "[]");
      for (const item of items) {
        if (item.partId) {
          if (!onOrder[item.partId]) onOrder[item.partId] = [];
          onOrder[item.partId].push({ poNumber: po.poNumber, status: po.status });
        }
      }
    }
    res.json(onOrder);
  });

  // Work Orders
  app.get("/api/work-orders", (_req, res) => res.json(storage.getWorkOrders()));
  app.post("/api/work-orders", (req, res) => {
    const parsed = insertWorkOrderSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createWorkOrder(parsed.data));
  });
  app.patch("/api/work-orders/:id", (req, res) => {
    const updated = storage.updateWorkOrder(Number(req.params.id), req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });

  // Purchase Orders
  app.get("/api/purchase-orders", (_req, res) => res.json(storage.getPurchaseOrders()));
  app.get("/api/purchase-orders/:id", (req, res) => {
    const po = storage.getPurchaseOrder(Number(req.params.id));
    if (!po) return res.status(404).json({ message: "Not found" });
    res.json(po);
  });
  app.post("/api/purchase-orders", (req, res) => {
    const parsed = insertPurchaseOrderSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createPurchaseOrder(parsed.data));
  });
  app.patch("/api/purchase-orders/:id", (req, res) => {
    const updated = storage.updatePurchaseOrder(Number(req.params.id), req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });
  app.post("/api/purchase-orders/:id/receive", (req, res) => {
    const received = storage.receivePurchaseOrder(Number(req.params.id));
    if (!received) return res.status(404).json({ message: "Not found" });
    res.json(received);
  });

  // Time Entries
  app.get("/api/time-entries", (req, res) => {
    const userId = req.query.userId ? Number(req.query.userId) : undefined;
    res.json(storage.getTimeEntries(userId));
  });
  app.get("/api/time-entries/active/:userId", (req, res) => {
    const entry = storage.getActiveTimeEntry(Number(req.params.userId));
    res.json(entry || null);
  });
  app.post("/api/time-entries", (req, res) => {
    const parsed = insertTimeEntrySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createTimeEntry(parsed.data));
  });
  app.patch("/api/time-entries/:id", (req, res) => {
    const updated = storage.updateTimeEntry(Number(req.params.id), req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });
  // Clock out convenience endpoint
  app.post("/api/time-entries/:id/clock-out", (req, res) => {
    const entry = storage.getTimeEntries().find(e => e.id === Number(req.params.id));
    if (!entry) return res.status(404).json({ message: "Not found" });
    const clockOut = new Date().toISOString();
    const clockIn = new Date(entry.clockIn);
    const hoursWorked = (new Date(clockOut).getTime() - clockIn.getTime()) / (1000 * 60 * 60);
    const updated = storage.updateTimeEntry(Number(req.params.id), {
      clockOut,
      hoursWorked: Math.round(hoursWorked * 100) / 100,
      clockOutLat: req.body.lat ?? null,
      clockOutLng: req.body.lng ?? null,
    });
    res.json(updated);
  });

  // Geofence config (static for now — admin view)
  app.get("/api/geofence-config", (_req, res) => {
    res.json({ lat: 32.7767, lng: -96.7970, radiusMiles: 0.25, locationLabel: "Dallas, TX" });
  });

  // ── VIN Decoder ──────────────────────────────────────────────────────
  app.get("/api/vin/decode/:vin", async (req, res) => {
    const vin = req.params.vin.toUpperCase().trim();
    if (!/^[A-HJ-NPR-Z0-9]{17}$/i.test(vin)) {
      return res.status(400).json({ message: "Invalid VIN. Must be 17 alphanumeric characters (no I, O, or Q)." });
    }
    try {
      const response = await fetch(
        `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${vin}?format=json`
      );
      if (!response.ok) {
        return res.status(502).json({ message: "NHTSA API unavailable" });
      }
      const data = await response.json();
      const r = data.Results?.[0];
      if (!r) {
        return res.status(404).json({ message: "No results found for this VIN" });
      }
      const result: VinResult = {
        make: r.Make || "",
        model: r.Model || "",
        year: r.ModelYear || "",
        trim: r.Trim || "",
        bodyClass: r.BodyClass || "",
        driveType: r.DriveType || "",
        fuelType: r.FuelTypePrimary || "",
        engineCylinders: r.EngineCylinders || "",
        engineDisplacement: r.DisplacementL ? `${r.DisplacementL}L` : "",
        transmissionStyle: r.TransmissionStyle || "",
        doors: r.Doors || "",
        gvwr: r.GVWR || "",
        plantCountry: r.PlantCountry || "",
        plantCity: r.PlantCity || "",
        vehicleType: r.VehicleType || "",
        errorCode: r.ErrorCode || "0",
        errorText: r.ErrorText || "",
      };
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ message: "Failed to decode VIN: " + (err.message || "Unknown error") });
    }
  });

  // ── Leads (inbound from CarGurus, CarsForSale, manual entry) ────────────
  app.get("/api/leads", (_req, res) => res.json(storage.getLeads()));
  app.get("/api/leads/:id", (req, res) => {
    const lead = storage.getLead(Number(req.params.id));
    if (!lead) return res.status(404).json({ message: "Not found" });
    res.json(lead);
  });
  app.post("/api/leads", (req, res) => {
    const parsed = insertLeadSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createLead(parsed.data));
  });
  app.patch("/api/leads/:id", (req, res) => {
    const updated = storage.updateLead(Number(req.params.id), req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });
  app.post("/api/leads/:id/convert", (req, res) => {
    try {
      const result = storage.convertLead(Number(req.params.id));
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ message: err.message || "Failed to convert lead" });
    }
  });

  // ── Mailgun Inbound Webhook — POST /api/leads/ingest ───────────────────
  // Mailgun sends inbound email as application/x-www-form-urlencoded (default)
  // Fields: From, subject, body-plain, body-html, attachment-count, stripped-text
  app.post("/api/leads/ingest", (req, res) => {
    try {
      const fromEmail = String(req.body.From || req.body.from || req.body.sender || "");
      const subject = String(req.body.subject || req.body.Subject || "");
      const bodyPlain = String(req.body["body-plain"] || req.body["stripped-text"] || "");
      const bodyHtml = String(req.body["body-html"] || "");

      // Detect source from email metadata
      const source = detectSource(fromEmail, subject, bodyPlain + bodyHtml);

      // Try to find ADF XML in body-plain first, then body-html
      let adfData: ReturnType<typeof parseAdfXml> = {};
      const adfRegex = /<\?adf[\s\S]*?<\/adf>/i;
      const adfAltRegex = /<adf[\s\S]*?<\/adf>/i;
      const prospectRegex = /<\?xml[\s\S]*?<\/prospect>/i;

      const fullText = bodyPlain + "\n" + bodyHtml;
      const adfMatch = fullText.match(adfRegex) || fullText.match(adfAltRegex) || fullText.match(prospectRegex);

      if (adfMatch) {
        adfData = parseAdfXml(adfMatch[0]);
      }

      // Also check attachment-1 (CarsForSale sometimes sends ADF as attachment)
      const attachment1 = req.body["attachment-1"];
      if (attachment1 && typeof attachment1 === "string" && !adfMatch) {
        adfData = parseAdfXml(attachment1);
      }

      // Fallback: try to extract name/email/phone from plain text if no ADF
      if (!adfData.firstName && !adfData.email) {
        // Extract email from body
        const emailMatch = bodyPlain.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
        if (emailMatch) adfData.email = emailMatch[0];
        // Extract phone
        const phoneMatch = bodyPlain.match(/(\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4})/);
        if (phoneMatch) adfData.phone = phoneMatch[1];
        // Use subject as a name hint
        if (subject) adfData.comments = subject;
      }

      const lead = storage.createLead({
        source,
        status: "new",
        firstName: adfData.firstName || null,
        lastName: adfData.lastName || null,
        email: adfData.email || null,
        phone: adfData.phone || null,
        vehicleYear: adfData.vehicleYear || null,
        vehicleMake: adfData.vehicleMake || null,
        vehicleModel: adfData.vehicleModel || null,
        vehicleVin: adfData.vehicleVin || null,
        vehicleStock: adfData.vehicleStock || null,
        comments: adfData.comments || null,
        requestType: adfData.requestType || null,
        convertedCustomerId: null,
        convertedDealId: null,
        rawPayload: JSON.stringify({ from: fromEmail, subject, bodyPlain: bodyPlain.substring(0, 5000), bodyHtml: bodyHtml.substring(0, 5000) }),
      });

      console.log(`[Lead Ingest] Created lead #${lead.id} from ${source} — ${adfData.firstName || "Unknown"} ${adfData.lastName || ""}`);
      // Always return 200 so Mailgun doesn't retry
      res.status(200).json({ ok: true, leadId: lead.id });
    } catch (err: any) {
      console.error("[Lead Ingest] Error:", err);
      // Still return 200 so Mailgun stops retrying — we log the error
      res.status(200).json({ ok: false, error: err.message });
    }
  });

  // Agent Logs
  app.get("/api/agent-logs", (_req, res) => res.json(storage.getAgentLogs()));
  app.post("/api/agent-logs", (req, res) => {
    const parsed = insertAgentLogSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createAgentLog(parsed.data));
  });
  app.patch("/api/agent-logs/:id", (req, res) => {
    const updated = storage.updateAgentLog(Number(req.params.id), req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });

  // ── Vehicles ──────────────────────────────────────────────────────────
  app.get("/api/vehicles", (req, res) => res.json(storage.getVehicles(req.query.includeArchived === "true")));
  app.get("/api/vehicles/:id", (req, res) => {
    const v = storage.getVehicle(Number(req.params.id));
    if (!v) return res.status(404).json({ message: "Not found" });
    res.json(v);
  });
  app.post("/api/vehicles", (req, res) => {
    const parsed = insertVehicleSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createVehicle(parsed.data));
  });
  app.patch("/api/vehicles/:id", (req, res) => {
    const updated = storage.updateVehicle(Number(req.params.id), req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });
  app.delete("/api/vehicles/:id", (req, res) => {
    storage.deleteVehicle(Number(req.params.id));
    res.status(204).send();
  });

  // ── Part Cost History ─────────────────────────────────────────────────
  app.get("/api/parts/:id/cost-history", (req, res) => {
    res.json(storage.getPartCostHistory(Number(req.params.id)));
  });
  app.post("/api/parts/:id/cost-history", (req, res) => {
    const data = { ...req.body, partId: Number(req.params.id) };
    const parsed = insertPartCostHistorySchema.safeParse(data);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.addPartCostHistory(parsed.data));
  });

  // ── Bulk Parts Import ─────────────────────────────────────────────────
  app.post("/api/parts/bulk-import", (req, res) => {
    const rows: any[] = Array.isArray(req.body) ? req.body : [];
    let created = 0;
    const errors: string[] = [];
    for (const row of rows) {
      const parsed = insertPartSchema.safeParse(row);
      if (!parsed.success) {
        errors.push(`Row ${created + errors.length + 1}: ${parsed.error.message}`);
        continue;
      }
      try {
        storage.createPart(parsed.data);
        created++;
      } catch (e: any) {
        errors.push(e.message || "Unknown error");
      }
    }
    res.json({ created, errors });
  });

  // ── Notes ─────────────────────────────────────────────────────────────
  app.get("/api/notes/:entityType/:entityId", (req, res) => {
    res.json(storage.getNotes(req.params.entityType, Number(req.params.entityId)));
  });
  app.post("/api/notes", (req, res) => {
    const parsed = insertNoteSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createNote(parsed.data));
  });
  app.delete("/api/notes/:id", (req, res) => {
    storage.deleteNote(Number(req.params.id));
    res.status(204).send();
  });

  // ── QC Checklists ─────────────────────────────────────────────────────
  app.get("/api/qc-checklists/:workOrderId", (req, res) => {
    const qc = storage.getQcChecklist(Number(req.params.workOrderId));
    res.json(qc || null);
  });
  app.post("/api/qc-checklists", (req, res) => {
    const parsed = insertQcChecklistSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    res.status(201).json(storage.createQcChecklist(parsed.data));
  });
  app.patch("/api/qc-checklists/:id", (req, res) => {
    const updated = storage.updateQcChecklist(Number(req.params.id), req.body);
    if (!updated) return res.status(404).json({ message: "Not found" });
    res.json(updated);
  });

  // ── Accounting / Finance ────────────────────────────────────────────
  app.get("/api/accounting/summary", (_req, res) => {
    const allQuotes = storage.getQuotes();
    const allPOs = storage.getPurchaseOrders();
    const allWOs = storage.getWorkOrders();

    // AR: quotes where status = 'po_received' or 'sent'
    const arQuotes = allQuotes.filter(q => q.status === "po_received" || q.status === "sent");
    const arTotal = arQuotes.reduce((s, q) => s + (q.grandTotal || 0), 0);
    // overdue: sent quotes older than 30 days
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const overdueCount = arQuotes.filter(q => q.status === "sent" && q.createdAt < thirtyDaysAgo).length;

    // AP: POs where status IN ('draft','sent','partially_received')
    const apPOs = allPOs.filter(p => ["draft", "sent", "partially_received"].includes(p.status));
    const apTotal = apPOs.reduce((s, p) => s + (p.grandTotal || 0), 0);

    // Weekly revenue: last 8 weeks
    const weeklyRevenue: { week: string; revenue: number; cost: number }[] = [];
    for (let i = 7; i >= 0; i--) {
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - i * 7);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 7);
      const weekWOs = allWOs.filter(w => w.completedAt && w.completedAt >= weekStart.toISOString() && w.completedAt < weekEnd.toISOString());
      const mon = weekStart.toLocaleString("en-US", { month: "short", day: "numeric" });
      weeklyRevenue.push({
        week: mon,
        revenue: weekWOs.reduce((s, w) => s + (w.revenue || 0), 0),
        cost: weekWOs.reduce((s, w) => s + (w.totalCost || 0), 0),
      });
    }

    // Monthly revenue: last 12 months
    const monthlyRevenue: { month: string; revenue: number; cost: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const monthWOs = allWOs.filter(w => w.completedAt && w.completedAt.startsWith(key));
      const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      monthlyRevenue.push({
        month: months[d.getMonth()],
        revenue: monthWOs.reduce((s, w) => s + (w.revenue || 0), 0),
        cost: monthWOs.reduce((s, w) => s + (w.totalCost || 0), 0),
      });
    }

    // Open deals value
    const allDeals = storage.getDeals();
    const openDeals = allDeals.filter(d => !["delivered", "lost"].includes(d.stage));
    const openDealsValue = openDeals.reduce((s, d) => {
      const q = allQuotes.filter(q => q.dealId === d.id).sort((a, b) => b.id - a.id)[0];
      return s + (q?.grandTotal || 0);
    }, 0);

    // Delivered this month
    const thisMonth = new Date();
    const thisMonthKey = `${thisMonth.getFullYear()}-${String(thisMonth.getMonth() + 1).padStart(2, "0")}`;
    const deliveredThisMonth = allWOs.filter(w => w.stage === "delivered" && w.completedAt && w.completedAt.startsWith(thisMonthKey)).length;

    res.json({
      accountsReceivable: { total: arTotal, count: arQuotes.length, overdue: overdueCount },
      accountsPayable: { total: apTotal, count: apPOs.length },
      weeklyRevenue,
      monthlyRevenue,
      openDealsValue,
      deliveredThisMonth,
    });
  });

  app.post("/api/accounting/generate-report", (req, res) => {
    const { type } = req.body as { type: "weekly" | "monthly" | "ar" | "ap" };
    const allQuotes = storage.getQuotes();
    const allPOs = storage.getPurchaseOrders();
    const allWOs = storage.getWorkOrders();
    const allDeals = storage.getDeals();
    const allCustomers = storage.getCustomers();
    let summary = "";

    if (type === "weekly") {
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - 7);
      const weekWOs = allWOs.filter(w => w.completedAt && w.completedAt >= weekStart.toISOString());
      const revenue = weekWOs.reduce((s, w) => s + (w.revenue || 0), 0);
      const cost = weekWOs.reduce((s, w) => s + (w.totalCost || 0), 0);
      summary = `Weekly Financial Report — ${new Date().toLocaleDateString()}\n\nCompleted Builds: ${weekWOs.length}\nRevenue: $${revenue.toLocaleString("en-US", { minimumFractionDigits: 2 })}\nCost: $${cost.toLocaleString("en-US", { minimumFractionDigits: 2 })}\nGross Profit: $${(revenue - cost).toLocaleString("en-US", { minimumFractionDigits: 2 })}\nMargin: ${revenue > 0 ? ((revenue - cost) / revenue * 100).toFixed(1) : 0}%`;
    } else if (type === "monthly") {
      const thisMonthKey = new Date().toISOString().slice(0, 7);
      const monthWOs = allWOs.filter(w => w.completedAt && w.completedAt.startsWith(thisMonthKey));
      const revenue = monthWOs.reduce((s, w) => s + (w.revenue || 0), 0);
      const cost = monthWOs.reduce((s, w) => s + (w.totalCost || 0), 0);
      summary = `Monthly Financial Report — ${new Date().toLocaleString("en-US", { month: "long", year: "numeric" })}\n\nCompleted Builds: ${monthWOs.length}\nRevenue: $${revenue.toLocaleString("en-US", { minimumFractionDigits: 2 })}\nCost: $${cost.toLocaleString("en-US", { minimumFractionDigits: 2 })}\nGross Profit: $${(revenue - cost).toLocaleString("en-US", { minimumFractionDigits: 2 })}\nMargin: ${revenue > 0 ? ((revenue - cost) / revenue * 100).toFixed(1) : 0}%`;
    } else if (type === "ar") {
      const arQuotes = allQuotes.filter(q => q.status === "po_received" || q.status === "sent");
      const arTotal = arQuotes.reduce((s, q) => s + (q.grandTotal || 0), 0);
      const lines = arQuotes.map(q => {
        const deal = allDeals.find(d => d.id === q.dealId);
        const customer = deal ? allCustomers.find(c => c.id === deal.customerId) : null;
        return `  ${q.quoteNumber} — ${customer?.name || "Unknown"} — $${(q.grandTotal || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} (${q.status})`;
      });
      summary = `Accounts Receivable Report — ${new Date().toLocaleDateString()}\n\nTotal AR: $${arTotal.toLocaleString("en-US", { minimumFractionDigits: 2 })}\nOpen Invoices: ${arQuotes.length}\n\nDetail:\n${lines.join("\n")}`;
    } else if (type === "ap") {
      const apPOs = allPOs.filter(p => ["draft", "sent", "partially_received"].includes(p.status));
      const apTotal = apPOs.reduce((s, p) => s + (p.grandTotal || 0), 0);
      const lines = apPOs.map(p => `  ${p.poNumber} — ${p.supplier} — $${(p.grandTotal || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} (${p.status})`);
      summary = `Accounts Payable Report — ${new Date().toLocaleDateString()}\n\nTotal AP: $${apTotal.toLocaleString("en-US", { minimumFractionDigits: 2 })}\nOpen POs: ${apPOs.length}\n\nDetail:\n${lines.join("\n")}`;
    }

    const log = storage.createAgentLog({
      agentName: "Accounting Agent",
      triggerEvent: `Manual ${type} report generated`,
      outputSummary: summary,
      status: "approved",
      reviewedBy: "System",
    });
    res.json({ log, summary });
  });

  // ── Vehicle Units Reporting ───────────────────────────────────────────
  app.get("/api/reporting/vehicle-units", (_req, res) => {
    const allDeals = storage.getDeals();
    const allCustomers = storage.getCustomers();
    const allQuotes = storage.getQuotes();
    const allWOs = storage.getWorkOrders();

    // Group deals by customer
    const customerMap = new Map<number, {
      customerId: number; customerName: string;
      totalUnits: number; totalValue: number; amountPaid: number; amountOwed: number;
      unitsNeedingPickup: number;
      deals: { id: number; stage: string; vehicleInfo: string; vin: string }[];
    }>();

    for (const deal of allDeals) {
      const customer = allCustomers.find(c => c.id === deal.customerId);
      if (!customer) continue;

      const quote = allQuotes.filter(q => q.dealId === deal.id).sort((a, b) => b.id - a.id)[0];
      const wo = allWOs.filter(w => w.dealId === deal.id).sort((a, b) => b.id - a.id)[0];

      const value = quote?.grandTotal || 0;
      const isPaid = ["delivered"].includes(deal.stage);
      const amountPaid = isPaid ? value : 0;
      const amountOwed = isPaid ? 0 : value;
      const needsPickup = wo?.stage === "ready_for_pickup" ? 1 : 0;

      const vehicleInfo = [deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ") || wo?.vehicleInfo || "Unknown";

      if (!customerMap.has(deal.customerId)) {
        customerMap.set(deal.customerId, {
          customerId: deal.customerId,
          customerName: customer.name,
          totalUnits: 0,
          totalValue: 0,
          amountPaid: 0,
          amountOwed: 0,
          unitsNeedingPickup: 0,
          deals: [],
        });
      }
      const entry = customerMap.get(deal.customerId)!;
      entry.totalUnits++;
      entry.totalValue += value;
      entry.amountPaid += amountPaid;
      entry.amountOwed += amountOwed;
      entry.unitsNeedingPickup += needsPickup;
      entry.deals.push({ id: deal.id, stage: deal.stage, vehicleInfo, vin: deal.vin || "" });
    }

    res.json(Array.from(customerMap.values()));
  });

  // ── Work Order Part Time Logging ──────────────────────────────────────
  app.post("/api/work-orders/:id/log-part-time", (req, res) => {
    const wo = storage.getWorkOrder(Number(req.params.id));
    if (!wo) return res.status(404).json({ message: "Work order not found" });
    const { partId, installHours, partName } = req.body as { partId?: number; installHours: number; partName?: string };
    if (!installHours || installHours <= 0) return res.status(400).json({ message: "installHours must be > 0" });

    const newActualHours = (wo.actualHours || 0) + installHours;
    storage.updateWorkOrder(wo.id, { actualHours: newActualHours });

    const log = storage.createAgentLog({
      agentName: "Workflow Agent",
      triggerEvent: `Part install logged on ${wo.woNumber}`,
      outputSummary: `Auto-logged ${installHours.toFixed(1)} hours for ${partName ? `part "${partName}"` : `part ID ${partId || "unknown"}`} install on ${wo.woNumber}. New total: ${newActualHours.toFixed(1)} hrs.`,
      status: "approved",
      reviewedBy: "System",
      relatedId: wo.id,
      relatedType: "work_order",
    });

    res.json({ workOrder: { ...wo, actualHours: newActualHours }, log });
  });

  // ── Archive / Restore routes ──────────────────────────────────────────
  const archivableEntities: { route: string; getter: (id: number) => any; updater: (id: number, data: any) => any }[] = [
    { route: "customers", getter: (id) => storage.getCustomer(id), updater: (id, data) => storage.updateCustomer(id, data) },
    { route: "deals", getter: (id) => storage.getDeal(id), updater: (id, data) => storage.updateDeal(id, data) },
    { route: "quotes", getter: (id) => storage.getQuote(id), updater: (id, data) => storage.updateQuote(id, data) },
    { route: "work-orders", getter: (id) => storage.getWorkOrder(id), updater: (id, data) => storage.updateWorkOrder(id, data) },
    { route: "parts", getter: (id) => storage.getPart(id), updater: (id, data) => storage.updatePart(id, data) },
    { route: "vehicles", getter: (id) => storage.getVehicle(id), updater: (id, data) => storage.updateVehicle(id, data) },
  ];
  for (const { route, getter, updater } of archivableEntities) {
    app.post(`/api/${route}/:id/archive`, (req, res) => {
      const entity = getter(Number(req.params.id));
      if (!entity) return res.status(404).json({ message: "Not found" });
      const updated = updater(Number(req.params.id), { archivedAt: new Date().toISOString() } as any);
      res.json(updated);
    });
    app.post(`/api/${route}/:id/restore`, (req, res) => {
      const entity = getter(Number(req.params.id));
      if (!entity) return res.status(404).json({ message: "Not found" });
      const updated = updater(Number(req.params.id), { archivedAt: null } as any);
      res.json(updated);
    });
  }

  // ── VIN Work Order History ────────────────────────────────────────────
  app.get("/api/vin/:vin/history", (req, res) => {
    const vin = req.params.vin.toUpperCase().trim();
    const allDeals = storage.getDeals().filter(d => d.vin && d.vin.toUpperCase() === vin);
    const allWOs = storage.getWorkOrders();
    const allCustomers = storage.getCustomers();
    const results = [];
    for (const deal of allDeals) {
      const dealWOs = allWOs.filter(wo => wo.dealId === deal.id);
      const customer = allCustomers.find(c => c.id === deal.customerId);
      for (const wo of dealWOs) {
        results.push({ workOrder: wo, deal, customer: customer || null });
      }
      if (dealWOs.length === 0) {
        results.push({ workOrder: null, deal, customer: customer || null });
      }
    }
    res.json(results);
  });
}
