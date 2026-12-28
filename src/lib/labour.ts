export interface LabourEntry {
  id: string;
  worker_id: string;
  worker_username: string;
  worker_name: string | null;
  job_no: string;
  customer_name: string | null;
  area_sqft: number;
  rate: number;
  amount: number;
  shutters: any;
  created_at: string;
}

export interface LabourPayment {
  id: string;
  worker_id: string;
  worker_username: string;
  amount: number;
  note: string | null;
  paid_at: string;
  created_by: string;
}

export interface ExtraWorkRequest {
  id: string;
  worker_id: string;
  worker_username: string;
  worker_name: string | null;
  description: string;
  amount: number;
  status: "pending" | "approved" | "declined";
  final_amount: number | null;
  decided_at: string | null;
  decided_by: string | null;
  created_at: string;
}

export interface WorkerLedger {
  workerId: string;
  username: string;
  name: string;
  earned: number;     // labour entries total
  extra: number;      // approved extra work total
  paid: number;       // payments total
  balance: number;    // earned + extra - paid
}

export function computeBalance(
  entries: LabourEntry[], payments: LabourPayment[], extras: ExtraWorkRequest[],
) {
  const earned = entries.reduce((s, e) => s + Number(e.amount || 0), 0);
  const paid = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const extra = extras
    .filter((e) => e.status === "approved")
    .reduce((s, e) => s + Number(e.final_amount ?? e.amount ?? 0), 0);
  return { earned, paid, extra, balance: earned + extra - paid };
}
