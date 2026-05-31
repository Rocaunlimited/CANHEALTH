/**
 * Shared Type Definitions for AI Transaction Fraud Analyzer
 */

export interface Transaction {
  id: string;
  date: string;
  amount: number;
  currency: string;
  cardholderName: string;
  email: string;
  ipAddress: string;
  billingCountry: string;
  transactionCountry: string;
  paymentGateway: "stripe" | "worldpay";
  paymentMethod: string;
  merchantCategory: string;
  deviceId?: string;
  cardId?: string; // Mapped from CSV for card tracking and advanced velocity
  riskScore?: number; // Pre-calculated or Sift/MaxMind score
  status: "authorized" | "rejected" | "pending" | "flagged";
}

export interface ComplianceCheckResult {
  pciDssCompliant: boolean;
  psd2ScaApplied: boolean;
  scotiabankProtocolMatch: {
    rulePassed: boolean;
    failedRules: string[];
  };
  stripeRadarVerdict: "ALLOW" | "MANUAL_REVIEW" | "BLOCK";
  worldpayRedundancyActive: boolean;
  siftScore: number; // 0 to 100 Sift science risk score
  maxMindRiskScore: number; // 0 to 100 MaxMind minFraud score
  maxMindCountryMatch: boolean; // IP country vs billing country
}

export interface RuleChecklistItem {
  label: string;
  triggered: boolean;
}

export interface RuleChecklistGroup {
  level: number;
  title: string;
  items: RuleChecklistItem[];
}

export interface FraudAnalysis {
  transactionId: string;
  riskScore: number; // Final weighted risk score 0 - 100
  isSuspicious: boolean;
  flagReasons: string[];
  complianceOutcome: ComplianceCheckResult;
  currencyConversion: {
    originalAmount: number;
    originalCurrency: string;
    usdAmount: number;
    exchangeRate: number;
    source: string; // Fixer.io or Mock fallback
  };
  reasoningDetails: string; // AI generated reasoning (or expert system fallback)
  remediationSuggestions: string[]; // Remediation tips to avoid false positives
  ruleChecklistGroups?: RuleChecklistGroup[];
  riskBreakdown?: { name: string; score: number }[];
}

export interface AlertLog {
  id: string;
  timestamp: string;
  transactionId: string;
  channel: "push" | "email" | "sms";
  destination: string;
  status: "sent" | "failed";
  message: string;
}

export interface AlertSettings {
  pushEnabled: boolean;
  pushEndpoint: string;
  emailEnabled: boolean;
  emailRecipient: string;
  smsEnabled: boolean;
  smsNumber: string;
}

export interface SummaryStats {
  totalAnalyzed: number;
  flaggedCount: number;
  totalVolumeUSD: number;
  fraudVolumeUSD: number;
  averageRiskScore: number;
  stripeGatewayShare: number; // percent
  worldpayGatewayShare: number; // percent
}
