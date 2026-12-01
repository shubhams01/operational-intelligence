export type ServiceSummary = {
  service: string;
  region: string;
  requests: number;
  errors: number;
  errorRate: number;
  avgP95: number | null;
  cost: number;
  days: number;
  costPer1k: number;
};
export type DailyPoint = {
  date: string;
  requests: number;
  errors: number;
  cost: number;
};
export type Insight = {
  level: "warning" | "info";
  title: string;
  message: string;
};
export type DashboardData = {
  meta: {
    records: number;
    services: number;
    from: string | null;
    to: string | null;
  };
  kpis: {
    requests: number;
    errors: number;
    errorRate: number;
    avgP95: number | null;
    cost: number;
    costPer1k: number;
  };
  services: ServiceSummary[];
  daily: DailyPoint[];
  insights: Insight[];
  dataQuality: {
    totalIssues: number;
    relevant: Array<Record<string, unknown>>;
  };
};
export type Anomaly = {
  id: string;
  date: string;
  service: string;
  type: string;
  severity: string;
  title: string;
  detail: string;
};
export type Incident = {
  id: string;
  title: string;
  service: string;
  severity: string;
  description: string;
  sourceAlertId: string | null;
  status: "open" | "acknowledged" | "resolved";
  createdAt: string;
  updatedAt: string;
  events: Array<{ status: string; at: string; note: string }>;
};
