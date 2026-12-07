import {
  pgTable,
  pgEnum,
  uuid,
  text,
  varchar,
  boolean,
  timestamp,
  date,
  integer,
  numeric,
  jsonb,
  unique,
  uniqueIndex,
  index,
  check,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const userRoleEnum = pgEnum("user_role", [
  "admin",
  "service_manager",
  "technician",
  "client",
]);

export const approvalStatusEnum = pgEnum("approval_status", [
  "pending",
  "approved",
]);

export const ticketStatusEnum = pgEnum("ticket_status", [
  "open",
  "in_progress",
  "resolved",
  "closed",
]);

export const ticketEventTypeEnum = pgEnum("ticket_event_type", [
  "created",
  "comment",
  "status_change",
  "conversion",
]);

export const attachmentKindEnum = pgEnum("attachment_kind", [
  "ticket",
  "work_order",
  "device",
  "calibration_record",
]);

export const deviceStatusEnum = pgEnum("device_status", [
  "in_service",
  "under_repair",
  "decommissioned",
]);

export const deviceRiskClassEnum = pgEnum("device_risk_class", [
  "class_i",
  "class_iia",
  "class_iib",
  "class_iii",
]);

export const deviceOwnershipEnum = pgEnum("device_ownership", [
  "owned",
  "leased",
  "rented",
  "demo_loan",
]);

export const deviceCategoryEnum = pgEnum("device_category", [
  "phaco_machine",
  "surgical_microscope",
  "laser",
  "tonometer",
  "autorefractor",
  "oct",
  "biometer",
  "sterilizer",
  "other",
]);

export const auditSourceEnum = pgEnum("audit_source", [
  "web",
  "sync",
  "system",
]);

export const workOrderStatusEnum = pgEnum("work_order_status", [
  "open",
  "assigned",
  "in_progress",
  "awaiting_parts",
  "resolved",
  "closed",
  "invoiced",
]);

export const workOrderPriorityEnum = pgEnum("work_order_priority", [
  "low",
  "normal",
  "high",
  "urgent",
]);

export const workOrderEventTypeEnum = pgEnum("work_order_event_type", [
  "status_change",
  "note",
  "time_entry",
  "part_added",
  "assignment",
  "checklist",
]);

export const workOrderTypeEnum = pgEnum("work_order_type", [
  "corrective",
  "preventive",
]);

export const pmResultEnum = pgEnum("pm_result", ["pass", "fail", "na"]);

export const calibrationResultEnum = pgEnum("calibration_result", [
  "pass",
  "fail",
]);

export const stockLocationTypeEnum = pgEnum("stock_location_type", [
  "warehouse",
  "van",
]);

export const stockMovementTypeEnum = pgEnum("stock_movement_type", [
  "receipt",
  "consumption",
  "adjustment",
]);

// ---------------------------------------------------------------------------
// Users (internal roles; client portal users come in the portal phase)
// ---------------------------------------------------------------------------

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 40 }),
    passwordHash: text("password_hash").notNull(),
    role: userRoleEnum("role").notNull().default("technician"),
    active: boolean("active").notNull().default(true),
    // Client portal users: the organization they belong to. Null for staff.
    clientId: uuid("client_id").references(() => clients.id, {
      onDelete: "restrict",
    }),
    // Self-registered portal users wait here until an admin approves them.
    approvalStatus: approvalStatusEnum("approval_status")
      .notNull()
      .default("approved"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email)],
);

export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("password_reset_tokens_hash_unique").on(t.tokenHash),
    index("password_reset_tokens_user_idx").on(t.userId),
    index("password_reset_tokens_expires_idx").on(t.expiresAt),
  ],
);

// ---------------------------------------------------------------------------
// Clients and sites
// ---------------------------------------------------------------------------

export const clients = pgTable("clients", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  contactName: varchar("contact_name", { length: 120 }),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 40 }),
  address: text("address"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const sites = pgTable(
  "sites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 200 }).notNull(),
    address: text("address"),
    city: varchar("city", { length: 120 }),
    country: varchar("country", { length: 120 }),
    phone: varchar("phone", { length: 40 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("sites_client_idx").on(t.clientId)],
);

// ---------------------------------------------------------------------------
// Device models and devices
// ---------------------------------------------------------------------------

export const deviceModels = pgTable(
  "device_models",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    manufacturer: varchar("manufacturer", { length: 120 }).notNull(),
    model: varchar("model", { length: 120 }).notNull(),
    category: deviceCategoryEnum("category").notNull().default("other"),
    gmdnCode: varchar("gmdn_code", { length: 40 }),
    defaultRiskClass: deviceRiskClassEnum("default_risk_class"),
    recommendedPmIntervalDays: integer("recommended_pm_interval_days"),
    calibrationIntervalDays: integer("calibration_interval_days"),
    electricalSafetyStandard: varchar("electrical_safety_standard", { length: 80 }),
    expectedLifespanYears: integer("expected_lifespan_years"),
    operatorManualUrl: text("operator_manual_url"),
    serviceManualUrl: text("service_manual_url"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("device_models_unique").on(t.manufacturer, t.model)],
);

export const devices = pgTable(
  "devices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    modelId: uuid("model_id")
      .notNull()
      .references(() => deviceModels.id, { onDelete: "restrict" }),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "restrict" }),
    serialNumber: varchar("serial_number", { length: 120 }).notNull(),
    assetTag: varchar("asset_tag", { length: 80 }),
    udi: varchar("udi", { length: 120 }),
    softwareVersion: varchar("software_version", { length: 80 }),
    status: deviceStatusEnum("status").notNull().default("in_service"),
    department: varchar("department", { length: 120 }),
    roomLocation: varchar("room_location", { length: 120 }),
    riskClass: deviceRiskClassEnum("risk_class"),
    ownershipType: deviceOwnershipEnum("ownership_type"),
    supplierVendor: varchar("supplier_vendor", { length: 160 }),
    purchaseDate: date("purchase_date"),
    installationDate: date("installation_date"),
    warrantyUntil: date("warranty_until"),
    endOfSupportDate: date("end_of_support_date"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("devices_serial_unique").on(t.modelId, t.serialNumber),
    index("devices_site_idx").on(t.siteId),
  ],
);

// ---------------------------------------------------------------------------
// Work orders (corrective maintenance)
// ---------------------------------------------------------------------------

export const workOrders = pgTable(
  "work_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    number: varchar("number", { length: 20 }).notNull(), // human-readable, sequential
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "restrict" }),
    faultReport: text("fault_report").notNull(),
    type: workOrderTypeEnum("type").notNull().default("corrective"),
    priority: workOrderPriorityEnum("priority").notNull().default("normal"),
    status: workOrderStatusEnum("status").notNull().default("open"),
    assignedTechnicianId: uuid("assigned_technician_id").references(
      () => users.id,
      { onDelete: "set null" },
    ),
    resolutionNotes: text("resolution_notes"),
    failureCode: varchar("failure_code", { length: 60 }),
    actionCode: varchar("action_code", { length: 60 }),
    customerSignerName: varchar("customer_signer_name", { length: 120 }),
    customerSignatureData: text("customer_signature_data"),
    customerSignedAt: timestamp("customer_signed_at", { withTimezone: true }),
    estPerformed: boolean("est_performed").notNull().default(false),
    estResult: varchar("est_result", { length: 20 }),
    estEarthResistanceOhm: numeric("est_earth_resistance_ohm", {
      precision: 8,
      scale: 3,
    }),
    estLeakageCurrentUa: numeric("est_leakage_current_ua", {
      precision: 8,
      scale: 2,
    }),
    // Set when an invoice containing this work order's lines is issued;
    // cleared again if that invoice is voided.
    invoiceId: uuid("invoice_id").references(() => invoices.id, {
      onDelete: "set null",
    }),
    // Set when the work order was created from a client portal ticket;
    // kept for traceability in both directions. The explicit AnyPgColumn
    // annotation breaks the type-level cycle with the tickets table below.
    ticketId: uuid("ticket_id").references((): AnyPgColumn => tickets.id, {
      onDelete: "set null",
    }),
    openedAt: timestamp("opened_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("work_orders_number_unique").on(t.number),
    index("work_orders_device_idx").on(t.deviceId),
    index("work_orders_status_idx").on(t.status),
    index("work_orders_technician_idx").on(t.assignedTechnicianId),
  ],
);

export const workOrderEvents = pgTable(
  "work_order_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workOrderId: uuid("work_order_id")
      .notNull()
      .references(() => workOrders.id, { onDelete: "cascade" }),
    eventType: workOrderEventTypeEnum("event_type").notNull(),
    fromStatus: workOrderStatusEnum("from_status"),
    toStatus: workOrderStatusEnum("to_status"),
    note: text("note"),
    minutes: integer("minutes"),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("work_order_events_wo_idx").on(t.workOrderId)],
);

export const workOrderParts = pgTable(
  "work_order_parts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workOrderId: uuid("work_order_id")
      .notNull()
      .references(() => workOrders.id, { onDelete: "cascade" }),
    partName: varchar("part_name", { length: 200 }).notNull(),
    // Optional link to the parts catalog; free-text lines stay possible for
    // one-off consumables.
    partId: uuid("part_id").references(() => parts.id, { onDelete: "set null" }),
    quantity: integer("quantity").notNull(),
    unitCostUsd: numeric("unit_cost_usd", { precision: 12, scale: 2 }).notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("work_order_parts_wo_idx").on(t.workOrderId)],
);

// ---------------------------------------------------------------------------
// Preventive maintenance: versioned checklist templates, plans, schedules
// ---------------------------------------------------------------------------

export const pmTemplates = pgTable(
  "pm_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 200 }).notNull(),
    deviceCategory: deviceCategoryEnum("device_category").notNull(),
    description: text("description"),
    // Document control: every edit bumps the version; completed checklists
    // store the version they were executed against.
    version: integer("version").notNull().default(1),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("pm_templates_category_idx").on(t.deviceCategory)],
);

export const pmTemplateItems = pgTable(
  "pm_template_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    templateId: uuid("template_id")
      .notNull()
      .references(() => pmTemplates.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    itemText: varchar("item_text", { length: 500 }).notNull(),
    required: boolean("required").notNull().default(true),
  },
  (t) => [index("pm_template_items_template_idx").on(t.templateId)],
);

export const pmPlans = pgTable(
  "pm_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    deviceModelId: uuid("device_model_id")
      .notNull()
      .references(() => deviceModels.id, { onDelete: "restrict" }),
    templateId: uuid("template_id")
      .notNull()
      .references(() => pmTemplates.id, { onDelete: "restrict" }),
    intervalDays: integer("interval_days").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("pm_plans_model_template_unique").on(t.deviceModelId, t.templateId),
    index("pm_plans_model_idx").on(t.deviceModelId),
  ],
);

export const pmSchedules = pgTable(
  "pm_schedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "restrict" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => pmPlans.id, { onDelete: "restrict" }),
    dueDate: date("due_date").notNull(),
    workOrderId: uuid("work_order_id").references(() => workOrders.id, {
      onDelete: "set null",
    }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("pm_schedules_device_idx").on(t.deviceId),
    index("pm_schedules_due_idx").on(t.dueDate),
    uniqueIndex("pm_schedules_wo_unique").on(t.workOrderId),
  ],
);

export const pmChecklistResults = pgTable(
  "pm_checklist_results",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workOrderId: uuid("work_order_id")
      .notNull()
      .references(() => workOrders.id, { onDelete: "cascade" }),
    templateId: uuid("template_id")
      .notNull()
      .references(() => pmTemplates.id, { onDelete: "restrict" }),
    templateVersion: integer("template_version").notNull(),
    itemText: varchar("item_text", { length: 500 }).notNull(),
    required: boolean("required").notNull(),
    result: pmResultEnum("result").notNull(),
    note: text("note"),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("pm_checklist_results_wo_idx").on(t.workOrderId)],
);

// ---------------------------------------------------------------------------
// Calibration: reference standards and calibration records
// ---------------------------------------------------------------------------

export const referenceStandards = pgTable(
  "reference_standards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 200 }).notNull(),
    serialNumber: varchar("serial_number", { length: 120 }),
    certificateNumber: varchar("certificate_number", { length: 120 }).notNull(),
    certificateExpiry: date("certificate_expiry").notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("reference_standards_expiry_idx").on(t.certificateExpiry)],
);

export type CalibrationMeasuredValue = {
  parameter: string;
  measured: string;
  asFound?: string;
  asLeft?: string;
  expected: string;
  tolerance: string;
};

export const calibrationRecords = pgTable(
  "calibration_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "restrict" }),
    workOrderId: uuid("work_order_id").references(() => workOrders.id, {
      onDelete: "set null",
    }),
    referenceStandardId: uuid("reference_standard_id")
      .notNull()
      .references(() => referenceStandards.id, { onDelete: "restrict" }),
    measuredValues: jsonb("measured_values")
      .$type<CalibrationMeasuredValue[]>()
      .notNull(),
    result: calibrationResultEnum("result").notNull(),
    performedAt: date("performed_at").notNull(),
    performedByUserId: uuid("performed_by_user_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    // Traceability snapshot: the standard's certificate data as it stood when
    // the calibration was performed.
    standardCertificateNumber: varchar("standard_certificate_number", {
      length: 120,
    }).notNull(),
    standardCertificateExpiry: date("standard_certificate_expiry").notNull(),
    nextDueDate: date("next_due_date"),
    ambientTempC: numeric("ambient_temp_c", { precision: 5, scale: 2 }),
    relativeHumidityPct: numeric("relative_humidity_pct", {
      precision: 5,
      scale: 2,
    }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("calibration_records_device_idx").on(t.deviceId),
    index("calibration_records_next_due_idx").on(t.nextDueDate),
    index("calibration_records_wo_idx").on(t.workOrderId),
  ],
);

// ---------------------------------------------------------------------------
// Spare parts inventory: catalog, stock locations, levels, movement ledger
// ---------------------------------------------------------------------------

export const parts = pgTable(
  "parts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 200 }).notNull(),
    partNumber: varchar("part_number", { length: 120 }).notNull(),
    manufacturer: varchar("manufacturer", { length: 200 }),
    // Default unit cost used to prefill work-order part lines and receipts.
    unitCostUsd: numeric("unit_cost_usd", { precision: 12, scale: 2 }),
    // Reorder point: the daily digest flags parts at or below this total.
    minStock: integer("min_stock").notNull().default(0),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("parts_part_number_unique").on(t.partNumber)],
);

export const stockLocations = pgTable("stock_locations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  type: stockLocationTypeEnum("type").notNull().default("warehouse"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const stockLevels = pgTable(
  "stock_levels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    partId: uuid("part_id")
      .notNull()
      .references(() => parts.id, { onDelete: "restrict" }),
    locationId: uuid("location_id")
      .notNull()
      .references(() => stockLocations.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("stock_levels_part_location_unique").on(t.partId, t.locationId),
    check("stock_levels_quantity_non_negative", sql`${t.quantity} >= 0`),
  ],
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    partId: uuid("part_id")
      .notNull()
      .references(() => parts.id, { onDelete: "restrict" }),
    locationId: uuid("location_id")
      .notNull()
      .references(() => stockLocations.id, { onDelete: "restrict" }),
    type: stockMovementTypeEnum("type").notNull(),
    // Signed delta: receipt positive, consumption negative, adjustment either.
    quantityDelta: integer("quantity_delta").notNull(),
    // Resulting quantity after the movement, for the ledger's auditability.
    resultingQuantity: integer("resulting_quantity").notNull(),
    unitCostUsd: numeric("unit_cost_usd", { precision: 12, scale: 2 }),
    workOrderId: uuid("work_order_id").references(() => workOrders.id, {
      onDelete: "set null",
    }),
    lotNumber: varchar("lot_number", { length: 80 }),
    expiryDate: date("expiry_date"),
    note: text("note"),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("stock_movements_part_idx").on(t.partId),
    index("stock_movements_wo_idx").on(t.workOrderId),
  ],
);

// ---------------------------------------------------------------------------
// Offline sync: idempotency ledger for replayed client operations
// ---------------------------------------------------------------------------

// One row per operation a device has already applied, keyed by the
// client-generated operation id. A retried batch can therefore never apply
// the same offline edit twice.
export const syncLog = pgTable("sync_log", {
  clientOpId: uuid("client_op_id").primaryKey(),
  opType: varchar("op_type", { length: 40 }).notNull(),
  entityId: uuid("entity_id"),
  result: varchar("result", { length: 20 }).notNull(), // applied | rejected
  error: text("error"),
  actorUserId: uuid("actor_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  appliedAt: timestamp("applied_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ---------------------------------------------------------------------------
// Billing: labor rates, contracts, invoices
// ---------------------------------------------------------------------------

export const laborRates = pgTable("labor_rates", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 200 }).notNull().unique(),
  hourlyRateUsd: numeric("hourly_rate_usd", { precision: 10, scale: 2 }).notNull(),
  isDefault: boolean("is_default").notNull().default(false),
  active: boolean("active").notNull().default(true),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const contractStatusEnum = pgEnum("contract_status", [
  "draft",
  "active",
  "terminated",
]);

export const contracts = pgTable(
  "contracts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    number: varchar("number", { length: 30 }).notNull().unique(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 200 }).notNull(),
    status: contractStatusEnum("status").notNull().default("draft"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"),
    billingIntervalMonths: integer("billing_interval_months").notNull().default(12),
    defaultPeriodicFeeUsd: numeric("default_periodic_fee_usd", {
      precision: 12,
      scale: 2,
    })
      .notNull()
      .default("0"),
    // Optional per-contract labor rate override (USD/hour). When null, the
    // default labor rate applies.
    laborRateUsd: numeric("labor_rate_usd", { precision: 10, scale: 2 }),
    coverageTier: varchar("coverage_tier", { length: 40 })
      .notNull()
      .default("pm_only"),
    slaResponseHours: integer("sla_response_hours").notNull().default(24),
    slaResolutionHours: integer("sla_resolution_hours").notNull().default(72),
    notes: text("notes"),
    terminatedAt: timestamp("terminated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("contracts_client_idx").on(t.clientId),
    index("contracts_status_idx").on(t.status),
  ],
);

export const contractDevices = pgTable(
  "contract_devices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    contractId: uuid("contract_id")
      .notNull()
      .references(() => contracts.id, { onDelete: "cascade" }),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "restrict" }),
    // Per-device fee for one billing interval; defaults to the contract's
    // default fee when the device is added.
    periodicFeeUsd: numeric("periodic_fee_usd", { precision: 12, scale: 2 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [unique().on(table.contractId, table.deviceId)],
);

export const invoiceStatusEnum = pgEnum("invoice_status", [
  "draft",
  "issued",
  "paid",
  "void",
]);

export const invoiceLineKindEnum = pgEnum("invoice_line_kind", [
  "labor",
  "part",
  "contract_fee",
  "custom",
]);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // Assigned when the invoice is issued, never before: drafts carry no number.
    number: varchar("number", { length: 30 }).unique(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    contractId: uuid("contract_id").references(() => contracts.id, {
      onDelete: "set null",
    }),
    status: invoiceStatusEnum("status").notNull().default("draft"),
    issueDate: date("issue_date"),
    dueDate: date("due_date"),
    subtotalUsd: numeric("subtotal_usd", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    // Snapshot of the tax rate at issue time; later settings changes never
    // rewrite issued invoices.
    taxRatePercent: numeric("tax_rate_percent", { precision: 5, scale: 2 })
      .notNull()
      .default("0"),
    taxUsd: numeric("tax_usd", { precision: 12, scale: 2 }).notNull().default("0"),
    totalUsd: numeric("total_usd", { precision: 12, scale: 2 }).notNull().default("0"),
    notes: text("notes"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("invoices_client_idx").on(t.clientId),
    index("invoices_contract_idx").on(t.contractId),
    index("invoices_status_idx").on(t.status),
  ],
);

export const invoicePayments = pgTable(
  "invoice_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    amountUsd: numeric("amount_usd", { precision: 12, scale: 2 }).notNull(),
    method: varchar("method", { length: 40 }).notNull().default("bank_transfer"),
    reference: varchar("reference", { length: 120 }),
    paidOn: date("paid_on").notNull(),
    note: text("note"),
    recordedBy: uuid("recorded_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("invoice_payments_invoice_idx").on(t.invoiceId)],
);

export type RepairQuoteItem = {
  description: string;
  qty: number;
  unitPriceUsd: number;
};

export const repairQuotes = pgTable(
  "repair_quotes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    number: varchar("number", { length: 30 }).notNull().unique(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => devices.id, { onDelete: "restrict" }),
    workOrderId: uuid("work_order_id").references(() => workOrders.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 200 }).notNull(),
    items: jsonb("items").$type<RepairQuoteItem[]>().notNull(),
    subtotalUsd: numeric("subtotal_usd", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    taxRatePercent: numeric("tax_rate_percent", { precision: 5, scale: 2 })
      .notNull()
      .default("0"),
    taxUsd: numeric("tax_usd", { precision: 12, scale: 2 }).notNull().default("0"),
    totalUsd: numeric("total_usd", { precision: 12, scale: 2 }).notNull().default("0"),
    status: varchar("status", { length: 20 }).notNull().default("sent"),
    validUntil: date("valid_until"),
    notes: text("notes"),
    clientDecisionNote: text("client_decision_note"),
    decidedByUserId: uuid("decided_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("repair_quotes_client_idx").on(t.clientId),
    index("repair_quotes_status_idx").on(t.status),
  ],
);

export const deviceModelParts = pgTable(
  "device_model_parts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    modelId: uuid("model_id")
      .notNull()
      .references(() => deviceModels.id, { onDelete: "cascade" }),
    partId: uuid("part_id")
      .notNull()
      .references(() => parts.id, { onDelete: "cascade" }),
    note: varchar("note", { length: 200 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("device_model_parts_unique").on(t.modelId, t.partId),
    index("device_model_parts_model_idx").on(t.modelId),
  ],
);

export const invoiceLines = pgTable(
  "invoice_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    kind: invoiceLineKindEnum("kind").notNull(),
    description: varchar("description", { length: 500 }).notNull(),
    quantity: numeric("quantity", { precision: 10, scale: 2 }).notNull().default("1"),
    unitPriceUsd: numeric("unit_price_usd", { precision: 12, scale: 2 }).notNull(),
    amountUsd: numeric("amount_usd", { precision: 12, scale: 2 }).notNull(),
    // Traceability back to what the line bills.
    workOrderId: uuid("work_order_id").references(() => workOrders.id, {
      onDelete: "set null",
    }),
    timeEventId: uuid("time_event_id"),
    workOrderPartId: uuid("work_order_part_id"),
    deviceId: uuid("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
    // For contract-fee lines: the billing period the line covers.
    periodStart: date("period_start"),
    periodEnd: date("period_end"),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    index("invoice_lines_invoice_idx").on(t.invoiceId),
    index("invoice_lines_wo_idx").on(t.workOrderId),
    index("invoice_lines_device_idx").on(t.deviceId),
  ],
);

// ---------------------------------------------------------------------------
// Organization settings (single row; the company's own details for PDFs and invoices)
// ---------------------------------------------------------------------------

export const settings = pgTable("settings", {
  id: varchar("id", { length: 20 }).primaryKey().default("default"),
  companyName: varchar("company_name", { length: 200 }),
  companyAddress: text("company_address"),
  companyEmail: varchar("company_email", { length: 255 }),
  companyPhone: varchar("company_phone", { length: 40 }),
  workOrderCounter: integer("work_order_counter").notNull().default(0),
  contractCounter: integer("contract_counter").notNull().default(0),
  invoiceCounter: integer("invoice_counter").notNull().default(0),
  ticketCounter: integer("ticket_counter").notNull().default(0),
  taxRatePercent: numeric("tax_rate_percent", { precision: 5, scale: 2 })
    .notNull()
    .default("0"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});



export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    actorEmail: varchar("actor_email", { length: 255 }),
    action: varchar("action", { length: 40 }).notNull(), // create | update | delete | status_change | login | logout
    entity: varchar("entity", { length: 60 }).notNull(), // table name
    entityId: uuid("entity_id"),
    oldValues: jsonb("old_values"),
    newValues: jsonb("new_values"),
    source: auditSourceEnum("source").notNull().default("web"),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("audit_entity_idx").on(t.entity, t.entityId),
    index("audit_actor_idx").on(t.actorUserId),
    index("audit_created_idx").on(t.createdAt),
  ],
);

// ---------------------------------------------------------------------------
// Relations
// ---------------------------------------------------------------------------

export const clientsRelations = relations(clients, ({ many }) => ({
  sites: many(sites),
}));

export const sitesRelations = relations(sites, ({ one, many }) => ({
  client: one(clients, { fields: [sites.clientId], references: [clients.id] }),
  devices: many(devices),
}));

export const devicesRelations = relations(devices, ({ one }) => ({
  model: one(deviceModels, {
    fields: [devices.modelId],
    references: [deviceModels.id],
  }),
  site: one(sites, { fields: [devices.siteId], references: [sites.id] }),
}));

export const deviceModelsRelations = relations(deviceModels, ({ many }) => ({
  devices: many(devices),
}));

// ---------------------------------------------------------------------------
// Client portal: tickets, invites, attachments
// ---------------------------------------------------------------------------

export const tickets = pgTable(
  "tickets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    number: varchar("number", { length: 20 }).notNull(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    clientUserId: uuid("client_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    deviceId: uuid("device_id").references(() => devices.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description").notNull(),
    priority: workOrderPriorityEnum("priority").notNull().default("normal"),
    status: ticketStatusEnum("status").notNull().default("open"),
    // Set when the ticket is converted into a work order.
    workOrderId: uuid("work_order_id").references(
      (): AnyPgColumn => workOrders.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("tickets_number_unique").on(t.number),
    index("tickets_client_idx").on(t.clientId),
    index("tickets_status_idx").on(t.status),
  ],
);

export const ticketEvents = pgTable(
  "ticket_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    eventType: ticketEventTypeEnum("event_type").notNull(),
    body: text("body"),
    oldStatus: varchar("old_status", { length: 20 }),
    newStatus: varchar("new_status", { length: 20 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("ticket_events_ticket_idx").on(t.ticketId)],
);

export const portalInvites = pgTable(
  "portal_invites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    token: varchar("token", { length: 64 }).notNull(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 255 }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("portal_invites_token_unique").on(t.token)],
);

export const attachments = pgTable(
  "attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    kind: attachmentKindEnum("kind").notNull(),
    entityId: uuid("entity_id").notNull(),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    objectKey: varchar("object_key", { length: 500 }).notNull(),
    contentType: varchar("content_type", { length: 100 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedBy: uuid("uploaded_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("attachments_entity_idx").on(t.kind, t.entityId),
    uniqueIndex("attachments_object_key_unique").on(t.objectKey),
  ],
);

export const ticketsRelations = relations(tickets, ({ many, one }) => ({
  events: many(ticketEvents),
  client: one(clients, {
    fields: [tickets.clientId],
    references: [clients.id],
  }),
}));

export const ticketEventsRelations = relations(ticketEvents, ({ one }) => ({
  ticket: one(tickets, {
    fields: [ticketEvents.ticketId],
    references: [tickets.id],
  }),
}));

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type User = typeof users.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Site = typeof sites.$inferSelect;
export type DeviceModel = typeof deviceModels.$inferSelect;
export type Device = typeof devices.$inferSelect;
export type AuditEntry = typeof auditLog.$inferSelect;
export type UserRole = (typeof userRoleEnum.enumValues)[number];
export type DeviceCategory = (typeof deviceCategoryEnum.enumValues)[number];
export type WorkOrder = typeof workOrders.$inferSelect;
export type WorkOrderEvent = typeof workOrderEvents.$inferSelect;
export type WorkOrderPart = typeof workOrderParts.$inferSelect;
export type Settings = typeof settings.$inferSelect;
export type PmTemplate = typeof pmTemplates.$inferSelect;
export type PmTemplateItem = typeof pmTemplateItems.$inferSelect;
export type PmPlan = typeof pmPlans.$inferSelect;
export type PmSchedule = typeof pmSchedules.$inferSelect;
export type PmChecklistResult = typeof pmChecklistResults.$inferSelect;
export type ReferenceStandard = typeof referenceStandards.$inferSelect;
export type CalibrationRecord = typeof calibrationRecords.$inferSelect;
export type Part = typeof parts.$inferSelect;
export type StockLocation = typeof stockLocations.$inferSelect;
export type StockLevel = typeof stockLevels.$inferSelect;
export type StockMovement = typeof stockMovements.$inferSelect;
export type WorkOrderStatus = (typeof workOrderStatusEnum.enumValues)[number];
export type WorkOrderPriority = (typeof workOrderPriorityEnum.enumValues)[number];
export type WorkOrderType = (typeof workOrderTypeEnum.enumValues)[number];
export type PmResult = (typeof pmResultEnum.enumValues)[number];
export type CalibrationResult = (typeof calibrationResultEnum.enumValues)[number];
export type StockLocationType = (typeof stockLocationTypeEnum.enumValues)[number];
export type StockMovementType = (typeof stockMovementTypeEnum.enumValues)[number];
export type SyncLog = typeof syncLog.$inferSelect;
export type LaborRate = typeof laborRates.$inferSelect;
export type Contract = typeof contracts.$inferSelect;
export type ContractDevice = typeof contractDevices.$inferSelect;
export type ContractStatus = (typeof contractStatusEnum.enumValues)[number];
export type Invoice = typeof invoices.$inferSelect;
export type InvoiceLine = typeof invoiceLines.$inferSelect;
export type InvoiceStatus = (typeof invoiceStatusEnum.enumValues)[number];
export type InvoiceLineKind = (typeof invoiceLineKindEnum.enumValues)[number];
export type Ticket = typeof tickets.$inferSelect;
export type TicketEvent = typeof ticketEvents.$inferSelect;
export type PortalInvite = typeof portalInvites.$inferSelect;
export type Attachment = typeof attachments.$inferSelect;
export type TicketStatus = (typeof ticketStatusEnum.enumValues)[number];
export type TicketEventType = (typeof ticketEventTypeEnum.enumValues)[number];
export type ApprovalStatus = (typeof approvalStatusEnum.enumValues)[number];
