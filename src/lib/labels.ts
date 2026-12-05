import type { deviceCategoryEnum, deviceStatusEnum } from "@/db/schema";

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

export type DeviceCategory = (typeof deviceCategoryEnum.enumValues)[number];
export type DeviceStatus = (typeof deviceStatusEnum.enumValues)[number];
