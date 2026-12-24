export type StudioPlan = "trial" | "starter" | "boutique" | "pro";

export interface PlanEntitlements {
  id: StudioPlan;
  label: string;
  priceInrMonthly: number;
  priceUsdMonthly: number;
  eventLimit: number;
  storageLimitBytes: number;
  customDomain: boolean;
  hideMementaBranding: boolean;
  guestDownloads: boolean;
  qrTableCards: boolean;
}

const GB = 1024 * 1024 * 1024;

export const PLANS: Record<StudioPlan, PlanEntitlements> = {
  trial: {
    id: "trial",
    label: "Starter (Free Pilot)",
    priceInrMonthly: 0,
    priceUsdMonthly: 0,
    eventLimit: 3,
    storageLimitBytes: 5 * GB,
    customDomain: false,
    hideMementaBranding: false,
    guestDownloads: false,
    qrTableCards: true,
  },
  starter: {
    id: "starter",
    label: "Starter (Free Pilot)",
    priceInrMonthly: 0,
    priceUsdMonthly: 0,
    eventLimit: 3,
    storageLimitBytes: 5 * GB,
    customDomain: false,
    hideMementaBranding: false,
    guestDownloads: false,
    qrTableCards: true,
  },
  boutique: {
    id: "boutique",
    label: "Boutique",
    priceInrMonthly: 999,
    priceUsdMonthly: 12,
    eventLimit: 9999,
    storageLimitBytes: 100 * GB,
    customDomain: false,
    hideMementaBranding: false,
    guestDownloads: true,
    qrTableCards: true,
  },
  pro: {
    id: "pro",
    label: "Pro Studio",
    priceInrMonthly: 2499,
    priceUsdMonthly: 29,
    eventLimit: 9999,
    storageLimitBytes: 500 * GB,
    customDomain: true,
    hideMementaBranding: true,
    guestDownloads: true,
    qrTableCards: true,
  },
};

export function getPlanEntitlements(plan: string | null | undefined): PlanEntitlements {
  if (plan === "boutique") return PLANS.boutique;
  if (plan === "pro") return PLANS.pro;
  if (plan === "starter") return PLANS.starter;
  return PLANS.trial;
}
