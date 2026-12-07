import type {
  deviceCategoryEnum,
  deviceOwnershipEnum,
  deviceRiskClassEnum,
  deviceStatusEnum,
} from "@/db/schema";

export const DEVICE_CATEGORY_LABELS: Record<
  (typeof deviceCategoryEnum.enumValues)[number],
  string
> = {
  phaco_machine: "Phaco machine",
  surgical_microscope: "Surgical microscope",
  laser: "Laser",
  tonometer: "Tonometer",
  autorefractor: "Autorefractor",
  oct: "OCT",
  biometer: "Biometer",
  sterilizer: "Sterilizer",
  other: "Other",
};

export const DEVICE_STATUS_LABELS: Record<
  (typeof deviceStatusEnum.enumValues)[number],
  string
> = {
  in_service: "In service",
  under_repair: "Under repair",
  decommissioned: "Decommissioned",
};

export const DEVICE_RISK_CLASS_LABELS: Record<
  (typeof deviceRiskClassEnum.enumValues)[number],
  string
> = {
  class_i: "Class I (Low risk)",
  class_iia: "Class IIa (Low–Moderate)",
  class_iib: "Class IIb (Moderate–High)",
  class_iii: "Class III (High / Surgical)",
};

export const DEVICE_OWNERSHIP_LABELS: Record<
  (typeof deviceOwnershipEnum.enumValues)[number],
  string
> = {
  owned: "Owned",
  leased: "Leased",
  rented: "Rented",
  demo_loan: "Demo / Loaner",
};

export type DeviceCategory = (typeof deviceCategoryEnum.enumValues)[number];
export type DeviceStatus = (typeof deviceStatusEnum.enumValues)[number];
export type DeviceRiskClass = (typeof deviceRiskClassEnum.enumValues)[number];
export type DeviceOwnership = (typeof deviceOwnershipEnum.enumValues)[number];
