export type AccountStatus =
  | 'pending_email_verification'
  | 'pending_approval'
  | 'active'
  | 'rejected'
  | 'suspended'
  | 'deletion_requested'
  | 'closed';

export type AppRole = 'user' | 'admin';
export type CustomerType = 'prabayar' | 'pascabayar';
export type ReadingSource = 'manual' | 'ocr' | 'rollover';
export type CalculationType =
  | 'meter_kwh'
  | 'appliance_watt'
  | 'multi_appliance'
  | 'token_pln';

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  email: string;
  status: AccountStatus;
  statusReason?: string | null;
  role: AppRole;
  mfaEnabled: boolean;
  emailVerified: boolean;
  approvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  userId: string;
  theme: 'dark' | 'light';
  timezone: string;
  anomalyThresholdPct: number;
  inAppReminders: boolean;
  webPushEnabled: boolean;
}

export interface PowerGroup {
  id: string;
  code: string;
  name: string;
  vaCapacity: number;
  description?: string;
  isActive: boolean;
}

export interface TariffComponent {
  id: string;
  name: string;
  componentType: 'percentage' | 'fixed';
  value: number;
  appliesTo: 'energy' | 'total' | 'token';
  region?: string;
  sourceReference: string;
  isActive: boolean;
}

export interface TariffVersion {
  id: string;
  tariffId: string;
  versionNumber: number;
  ratePerKwh: number;
  effectiveFrom: string;
  effectiveTo?: string | null;
  sourceReference: string;
  verifiedAt?: string | null;
  notes?: string;
  components: TariffComponent[];
  createdAt: string;
}

export interface Tariff {
  id: string;
  powerGroupId: string;
  customerType: CustomerType;
  name: string;
  isCustom: boolean;
  ownerUserId?: string | null;
  status: 'active' | 'inactive' | 'archived';
  versions: TariffVersion[];
}

export interface House {
  id: string;
  userId: string;
  name: string;
  address?: string;
  notes?: string;
  isDefault: boolean;
  deletedAt?: string | null;
  deletedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ElectricityMeter {
  id: string;
  houseId: string;
  userId: string;
  meterIdentifier: string;
  label: string;
  customerType: CustomerType;
  powerGroupId: string;
  maxDigits: number;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApplianceCatalogItem {
  id: string;
  name: string;
  category: string;
  defaultWattage: number;
  defaultHoursPerDay: number;
  notes?: string;
}

export interface Appliance {
  id: string;
  userId: string;
  houseId: string;
  catalogId?: string | null;
  name: string;
  category: string;
  wattage: number;
  quantity: number;
  hoursPerDay: number;
  daysPerMonth: number;
  isActive: boolean;
  notes?: string;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MeterReadingCorrection {
  previousValue: number;
  newValue: number;
  reason: string;
  correctedAt: string;
}

export interface MeterReading {
  id: string;
  userId: string;
  meterId: string;
  readingValue: number;
  readingAt: string;
  source: ReadingSource;
  ocrConfidence?: number | null;
  confirmedByUser: boolean;
  isRollover?: boolean;
  notes?: string;
  correctionHistory: MeterReadingCorrection[];
  deletedAt?: string | null;
  createdAt: string;
}

export interface TariffSnapshot {
  tariffId: string;
  tariffName: string;
  versionId: string;
  versionNumber: number;
  ratePerKwh: number;
  sourceReference: string;
  effectiveFrom: string;
  isCustom: boolean;
  components: Array<{
    name: string;
    componentType: 'percentage' | 'fixed';
    value: number;
    appliesTo: 'energy' | 'total' | 'token';
    calculatedAmount: number;
  }>;
}

export interface CalculationItem {
  id: string;
  applianceId?: string | null;
  name: string;
  wattage: number;
  quantity: number;
  hoursPerDay: number;
  daysPerMonth: number;
  energyKwh: number;
  estimatedCost: number;
}

export interface Calculation {
  id: string;
  userId: string;
  houseId: string;
  meterId?: string | null;
  calculationType: CalculationType;
  title: string;
  isEstimate: boolean;
  inputSnapshot: Record<string, unknown>;
  resultSnapshot: {
    energyKwh: number;
    energyCost: number;
    componentsTotal: number;
    totalCost: number;
    nominalInput?: number;
    notes?: string;
  };
  tariffSnapshot: TariffSnapshot;
  items?: CalculationItem[];
  formulaVersion: string;
  calculatedAt: string;
  deletedAt?: string | null;
  createdAt: string;
}

export interface Reminder {
  id: string;
  userId: string;
  houseId?: string | null;
  title: string;
  frequency: 'monthly' | 'weekly';
  dayOfMonth?: number;
  dayOfWeek?: number;
  timeOfDay: string;
  enabled: boolean;
  lastTriggeredAt?: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'reminder' | 'anomaly' | 'account' | 'system';
  title: string;
  message: string;
  readAt?: string | null;
  createdAt: string;
}

export interface TrashRecord {
  id: string;
  userId: string;
  entityType: 'house' | 'meter' | 'meter_reading' | 'appliance' | 'calculation';
  entityId: string;
  entityLabel: string;
  deletedAt: string;
  expiresAt: string;
  restoredAt?: string | null;
}

export interface AuditLog {
  id: string;
  actorId?: string | null;
  actorUsername?: string;
  actorRole: AppRole | 'system' | 'anonymous';
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface DeletionRequest {
  id: string;
  userId: string;
  username: string;
  email: string;
  status: 'pending' | 'in_review' | 'completed' | 'rejected';
  reason?: string;
  processedBy?: string | null;
  processedNotes?: string | null;
  processedAt?: string | null;
  createdAt: string;
}

export interface UserSessionInfo {
  id: string;
  deviceLabel: string;
  browser: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export interface AdminAggregateStats {
  totalAccounts: number;
  activeAccounts: number;
  pendingApproval: number;
  pendingEmailVerification: number;
  suspendedAccounts: number;
  deletionRequestsPending: number;
  totalHouses: number;
  totalCalculations: number;
  dailyCalculationsLast14d: Array<{ date: string; count: number }>;
}

export interface AppConfigItem {
  key: string;
  value: string | number | boolean;
  description: string;
  updatedAt: string;
}

export interface BackupPayload {
  schemaVersion: '1.0.0';
  appName: 'Kalkulasi Listrik';
  exportedAt: string;
  ownerUserId: string;
  ownerUsername: string;
  data: {
    houses: House[];
    meters: ElectricityMeter[];
    appliances: Appliance[];
    meterReadings: MeterReading[];
    calculations: Calculation[];
    reminders: Reminder[];
    customTariffs: Tariff[];
  };
}
