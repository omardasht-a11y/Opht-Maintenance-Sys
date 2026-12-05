export type ImportEntity =
  | "clients"
  | "sites"
  | "device_models"
  | "devices";

export const IMPORT_TEMPLATES: Record<ImportEntity, string> = {
  clients: "name,contact_name,email,phone,address,notes",
  sites: "client_name,site_name,address,city,country,phone",
  device_models: "manufacturer,model,category,notes",
  devices:
    "manufacturer,model,category,serial_number,client_name,site_name,installation_date,warranty_until,notes",
};

export const IMPORT_LABELS: Record<ImportEntity, string> = {
  clients: "Clients",
  sites: "Sites",
  device_models: "Device models",
  devices: "Devices",
};
