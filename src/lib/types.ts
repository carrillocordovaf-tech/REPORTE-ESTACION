/** Tipos compartidos entre servidor y cliente. */

export const CONGESTION_LEVELS = ["green", "yellow", "orange", "red", "gray"] as const;
export type CongestionLevel = (typeof CONGESTION_LEVELS)[number];

export const WAIT_BUCKETS = ["lt5", "5-15", "15-30", "30-60", "gt60"] as const;
export type WaitBucket = (typeof WAIT_BUCKETS)[number];

export const DIRECTIONS = ["north", "south"] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const USER_ROLES = ["user", "moderator", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export type Station = {
  id: string;
  slug: string;
  name: string;
  order_index: number;
  district: string;
  address: string;
  latitude: number;
  longitude: number;
  line: string;
  is_active: boolean;
};

export type Report = {
  id: string;
  station_id: string;
  user_id: string;
  congestion_level: Exclude<CongestionLevel, "gray">;
  people_count: number;
  queue_length_m: number;
  wait_minutes: WaitBucket;
  direction: Direction;
  incident_type: string | null;
  comment: string | null;
  created_at: string;
  confirmations_count: number;
  contradictions_count: number;
  reliability_score: number;
  is_hidden: boolean;
};

export type StationStatus = {
  stationId: string;
  level: CongestionLevel;
  waitMinutes: WaitBucket | null;
  peopleCount: number | null;
  queueLengthM: number | null;
  lastReportAt: string | null;
  reportCount: number;
  score: number | null;
  hasIncident: boolean;
};

export type Message = {
  id: string;
  conversation_id: string | null;
  station_chat_id: string | null;
  user_id: string;
  parent_id: string | null;
  body: string | null;
  image_path: string | null;
  created_at: string;
  is_deleted: boolean;
};

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
};
