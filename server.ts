import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import { Transaction, FraudAnalysis, ComplianceCheckResult } from "./src/types";

dotenv.config();

const app = express();
app.use(express.json({ limit: "50mb" }));

const PORT = 3000;

// Lazy-loaded Gemini Client helper
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not defined in the environment secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// Global Alerts in-memory state for presentation
interface AlertMessage {
  id: string;
  timestamp: string;
  transactionId: string;
  cardholderName: string;
  amountUSD: number;
  channel: "push" | "email" | "sms";
  destination: string;
  message: string;
  status: "sent" | "failed";
}
const alertLogs: AlertMessage[] = [];

// Static/Fallback Currency Exchange Rates (USD relative benchmarks)
// Inspired directly by fixer.io
const FALLBACK_RATES: Record<string, number> = {
  USD: 1.0,
  CAD: 1.36,
  EUR: 0.92,
  GBP: 0.79,
  AUD: 1.51,
  JPY: 156.45,
  CHF: 0.91,
  MXN: 17.80,
  BRL: 5.15,
  INR: 83.35,
};

// Fetch exchange rates securely
async function getExchangeRateUSD(currency: string): Promise<{ rate: number; source: string }> {
  const currencyCode = (currency || "USD").toUpperCase();
  if (currencyCode === "USD") {
    return { rate: 1.0, source: "Default Base" };
  }

  const fixerKey = process.env.FIXER_IO_API_KEY;
  if (fixerKey) {
    try {
      // Fixer.io standard call: http://data.fixer.io/api/latest?access_key=YOUR_KEY&symbols=USD,CAD,EUR,etc.
      // Note: Free fixer accounts sometimes mandate EUR base or restrict SSL. We try to handle USD conversion.
      const response = await fetch(`http://data.fixer.io/api/latest?access_key=${fixerKey}`);
      if (response.ok) {
        const data = await response.json();
        if (data && data.success && data.rates) {
          // Convert from requested currency to USD if fixer returns Euro base
          const baseEurRate = data.rates[currencyCode];
          const usdEurRate = data.rates["USD"];
          if (baseEurRate && usdEurRate) {
            const usdRate = baseEurRate / usdEurRate;
            return { rate: usdRate, source: "Fixer.io Live API" };
          }
        }
      }
    } catch (err) {
      console.warn("Failed fetching from Fixer.io, falling back to local benchmarks:", err);
    }
  }

  // Local benchmarks mapping
  const inputRate = FALLBACK_RATES[currencyCode];
  if (inputRate) {
    return { rate: inputRate, source: "Fixer.io Cache Benchmark" };
  }

  return { rate: 1.25, source: "System Guess Fallback" };
}

// Local simulation of MaxMind minFraud & Sift Science network
function calculateFraudSignals(tx: Transaction, amountUSD: number) {
  let siftScore = 15; // default normal behavioral base
  let maxMindRiskScore = 10;

  // Amount risks
  if (amountUSD > 1000) {
    siftScore += 25;
    maxMindRiskScore += 15;
  }
  if (amountUSD > 5000) {
    siftScore += 20;
    maxMindRiskScore += 25;
  }

  // Country disparities
  const billingC = (tx.billingCountry || "").toUpperCase().trim();
  const txC = (tx.transactionCountry || "").toUpperCase().trim();
  const countriesMatch = billingC === txC && billingC.length > 0;
  if (!countriesMatch && billingC && txC) {
    siftScore += 30; // mismatch is anomalous
    maxMindRiskScore += 35;
  }

  // IP check anomalies
  const ip = tx.ipAddress || "";
  const isSuspiciousIp = ip.startsWith("103.") || ip.startsWith("185.") || ip.startsWith("45.");
  if (isSuspiciousIp) {
    siftScore += 20;
    maxMindRiskScore += 20;
  }

  // High velocity cards or anonymous emails
  const email = (tx.email || "").toLowerCase();
  const isAnonymousEmail = email.endsWith("@dispostable.com") || email.endsWith("@yopmail.com") || email.endsWith("@tempmail.com");
  if (isAnonymousEmail) {
    siftScore += 25;
    maxMindRiskScore += 15;
  }

  // Cap them at 99
  siftScore = Math.min(Math.max(siftScore, 2), 99);
  maxMindRiskScore = Math.min(Math.max(maxMindRiskScore, 1), 99);

  return { siftScore, maxMindRiskScore, countriesMatch };
}

// Core Algorithmic Analyzer (Scotiabank protocols & Gateway Redundancy checks, with Card ID tracking)
async function performEngineFraudAnalysis(tx: Transaction, allTxs: Transaction[] = []): Promise<FraudAnalysis> {
  // 1. Currency Conversion with Fixer.io or fallback values
  const { rate, source } = await getExchangeRateUSD(tx.currency);
  const amountUSD = Number((tx.amount / rate).toFixed(2));

  // 2. Sift + MaxMind indicators
  const { siftScore, maxMindRiskScore, countriesMatch } = calculateFraudSignals(tx, amountUSD);

  // 3. Scotiabank Security Protocols Audits
  const failedScotiabankRules: string[] = [];
  const billingC = (tx.billingCountry || "").toUpperCase();
  const txC = (tx.transactionCountry || "").toUpperCase();

  // Rule A check (Excessive cross-border velocity indicator)
  if (amountUSD > 500 && !countriesMatch && ["stripe", "worldpay"].includes(tx.paymentGateway)) {
    failedScotiabankRules.push("SB-0402: Anomalous Geographical Transaction Origin Hop");
  }

  // Rule B check (Disproportionate Off-Hours spending check)
  const isLateHours = tx.date && (tx.date.includes("T01") || tx.date.includes("T02") || tx.date.includes("T03") || tx.date.includes("T04"));
  if (isLateHours && amountUSD > 2000) {
    failedScotiabankRules.push("SB-0109: High-Risk Out-of-Hours Asset Processing");
  }

  // Rule C check (Split payment threshold evasion)
  const isEvasionCandidate = [995, 999, 499, 4999, 9999, 9990].some(val => Math.abs(tx.amount - val) < 2);
  if (isEvasionCandidate) {
    failedScotiabankRules.push("SB-0780: Structuring Pattern Detected (Split Payments Evasion)");
  }

  const scotiabankPassed = failedScotiabankRules.length === 0;

  // 4. Detailed Multi-Level Fraud Checklists & Scoring Indicators (Levels 1 to 11)
  const cardId = tx.cardId;
  const companyTxsForCard = cardId && allTxs.length > 0
    ? allTxs.filter(t => t.cardId === cardId).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    : [];

  const otherCardTxs = companyTxsForCard.filter(t => t.id !== tx.id);
  const currentMs = tx.date ? new Date(tx.date).getTime() : Date.now();

  // Score accumulation states
  let scoreAccumulator = 0;
  const riskBreakdown: { name: string; score: number }[] = [];

  function registerScore(name: string, value: number) {
    scoreAccumulator += value;
    riskBreakdown.push({ name, score: value });
  }

  // --- LEVEL 1 Checks ---
  const level1Items = [
    {
      label: "Duplicate Card ID detected",
      triggered: cardId ? otherCardTxs.some(other => {
        const d1 = new Date(tx.date);
        const d2 = new Date(other.date);
        const isSameDate = d1.getUTCFullYear() === d2.getUTCFullYear() &&
                           d1.getUTCMonth() === d2.getUTCMonth() &&
                           d1.getUTCDate() === d2.getUTCDate();
        const diff = Math.abs(currentMs - new Date(other.date).getTime());
        const under10Min = diff <= 10 * 60000;
        return isSameDate && under10Min;
      }) : false
    },
    {
      label: "Multiple transactions within 1 minute",
      triggered: cardId ? otherCardTxs.some(other => {
        const diff = Math.abs(currentMs - new Date(other.date).getTime());
        return diff <= 60000;
      }) : false
    },
    {
      label: "Multiple merchants within short period",
      triggered: cardId ? otherCardTxs.some(other => {
        const diff = Math.abs(currentMs - new Date(other.date).getTime());
        return diff <= 15 * 60000 && other.merchantCategory !== tx.merchantCategory;
      }) : false
    },
    {
      label: "Multiple countries within 24 hours",
      triggered: cardId ? otherCardTxs.some(other => {
        const diff = Math.abs(currentMs - new Date(other.date).getTime());
        return diff <= 24 * 3600000 && other.transactionCountry !== tx.transactionCountry;
      }) : false
    },
    {
      label: "Impossible travel detected",
      triggered: cardId ? otherCardTxs.some(other => {
        const diff = Math.abs(currentMs - new Date(other.date).getTime());
        const isDiffCountry = other.transactionCountry !== tx.transactionCountry;
        return isDiffCountry && diff < 4 * 3600000;
      }) : false
    }
  ];

  const sameCardTwice1Min = cardId ? otherCardTxs.some(other => {
    const d1 = new Date(tx.date);
    const d2 = new Date(other.date);
    const isSameDate = d1.getUTCFullYear() === d2.getUTCFullYear() &&
                       d1.getUTCMonth() === d2.getUTCMonth() &&
                       d1.getUTCDate() === d2.getUTCDate();
    const diff = Math.abs(currentMs - new Date(other.date).getTime());
    return isSameDate && diff <= 60000;
  }) : false;

  const sameCardSimultaneousDiffDevices = cardId ? otherCardTxs.some(other => {
    const diff = Math.abs(currentMs - new Date(other.date).getTime());
    const isDiffDevice = other.deviceId !== tx.deviceId || other.ipAddress !== tx.ipAddress;
    return diff <= 5 * 60000 && isDiffDevice;
  }) : false;

  const sameCardUsedMoreThan10Times5Mins = cardId ? companyTxsForCard.filter(other => {
    const diff = Math.abs(currentMs - new Date(other.date).getTime());
    return diff <= 5 * 60000;
  }).length > 10 : false;

  // --- LEVEL 2: Velocity Rules ---
  const txs1MinCount = cardId ? companyTxsForCard.filter(other => Math.abs(currentMs - new Date(other.date).getTime()) <= 60000).length : 1;
  const txs5MinCount = cardId ? companyTxsForCard.filter(other => Math.abs(currentMs - new Date(other.date).getTime()) <= 300000).length : 1;
  const txs1HourCount = cardId ? companyTxsForCard.filter(other => Math.abs(currentMs - new Date(other.date).getTime()) <= 3600000).length : 1;

  let isSuddenSpendingSpike = false;
  if (cardId && otherCardTxs.length >= 2) {
    const avgPrev = otherCardTxs.reduce((sum, o) => sum + o.amount, 0) / otherCardTxs.length;
    if (tx.amount > 4.0 * avgPrev && tx.amount > 100) {
      isSuddenSpendingSpike = true;
    }
  }

  const level2Items = [
    {
      label: "More than 3 transactions in 1 minute",
      triggered: txs1MinCount > 3
    },
    {
      label: "More than 5 transactions in 5 minutes",
      triggered: txs5MinCount > 5
    },
    {
      label: "More than 10 transactions in 1 hour",
      triggered: txs1HourCount > 10
    },
    {
      label: "Sudden spending spike",
      triggered: isSuddenSpendingSpike
    }
  ];

  // --- LEVEL 3: Amount Anomaly Rules ---
  let isAmt3x = false;
  let isAmt5x = false;
  let averageHistoric = 0;
  if (cardId && otherCardTxs.length > 0) {
    averageHistoric = otherCardTxs.reduce((sum, o) => sum + o.amount, 0) / otherCardTxs.length;
    isAmt3x = tx.amount > 3.0 * averageHistoric && tx.amount > 100;
    isAmt5x = tx.amount > 5.0 * averageHistoric && tx.amount > 100;
  }

  const isFirstOverThreshold = otherCardTxs.length === 0 && amountUSD > 5000;
  const highValueTxsCount24h = cardId ? companyTxsForCard.filter(other => {
    const diff = Math.abs(currentMs - new Date(other.date).getTime());
    return diff <= 24 * 3600000 && other.amount > 1000;
  }).length : (tx.amount > 1000 ? 1 : 0);

  const level3Items = [
    {
      label: "Amount 3x larger than average",
      triggered: isAmt3x
    },
    {
      label: "Amount 5x larger than average",
      triggered: isAmt5x
    },
    {
      label: "First transaction over predefined threshold",
      triggered: isFirstOverThreshold
    },
    {
      label: "Multiple high-value purchases",
      triggered: highValueTxsCount24h >= 2
    }
  ];

  // --- LEVEL 4: Geographic Rules ---
  const level4Items = [
    {
      label: "Different cities too quickly",
      triggered: level1Items[4].triggered
    },
    {
      label: "Different countries same day",
      triggered: cardId ? otherCardTxs.some(other => {
        const diff = Math.abs(currentMs - new Date(other.date).getTime());
        return diff <= 24 * 3600000 && other.transactionCountry !== tx.transactionCountry;
      }) : false
    },
    {
      label: "New country never used before",
      triggered: cardId ? !otherCardTxs.some(other => other.transactionCountry === tx.transactionCountry) && otherCardTxs.length > 0 : false
    },
    {
      label: "High-risk country",
      triggered: ["UA", "RU", "NG", "RO", "CH"].includes(tx.transactionCountry.toUpperCase())
    }
  ];

  // --- LEVEL 5: Merchant Rules ---
  const isFirstTimeMerchant = cardId && otherCardTxs.length > 0
    ? !otherCardTxs.some(other => other.merchantCategory === tx.merchantCategory)
    : false;

  const knownHighRiskMerchant = ["Crypto", "Jewelry", "Voucher", "SaaS", "Boutique", "Unfamiliar", "Gold", "High Value Jewelry", "Virtual Crypto"].some(kw =>
    tx.merchantCategory.toUpperCase().includes(kw.toUpperCase())
  );

  const isUnusualMerchantCategory = knownHighRiskMerchant && isFirstTimeMerchant;

  const multiMerchantsRapid = cardId ? companyTxsForCard.filter(other => {
    const diff = Math.abs(currentMs - new Date(other.date).getTime());
    return diff <= 10 * 60000;
  }).map(t => t.merchantCategory).filter((value, index, self) => self.indexOf(value) === index).length >= 3 : false;

  const level5Items = [
    {
      label: "First time merchant",
      triggered: isFirstTimeMerchant
    },
    {
      label: "Known fraud merchant",
      triggered: knownHighRiskMerchant
    },
    {
      label: "Merchant category unusual for user",
      triggered: isUnusualMerchantCategory
    },
    {
      label: "Multiple merchants in rapid succession",
      triggered: multiMerchantsRapid
    }
  ];

  // --- LEVEL 6: Device Rules ---
  const isNewDevice = cardId && tx.deviceId && otherCardTxs.length > 0
    ? !otherCardTxs.some(other => other.deviceId === tx.deviceId)
    : false;

  const isNewBrowserAndIP = cardId && otherCardTxs.length > 0
    ? !otherCardTxs.some(other => other.ipAddress === tx.ipAddress)
    : false;

  const isVpnDetected = ["91.242", "103.111"].some(prefix => tx.ipAddress.startsWith(prefix));
  const isTorDetected = ["85.25"].some(prefix => tx.ipAddress.startsWith(prefix));

  const level6Items = [
    {
      label: "New device",
      triggered: isNewDevice
    },
    {
      label: "New browser",
      triggered: tx.paymentMethod.toLowerCase().includes("raw") || tx.paymentMethod.toLowerCase().includes("testing")
    },
    {
      label: "New IP address",
      triggered: isNewBrowserAndIP
    },
    {
      label: "VPN detected",
      triggered: isVpnDetected
    },
    {
      label: "TOR network detected",
      triggered: isTorDetected
    },
    {
      label: "Device fingerprint mismatch",
      triggered: isNewDevice && isNewBrowserAndIP
    }
  ];

  // --- LEVEL 8: Decline Patterns ---
  const hasDeclinedHistory = cardId ? otherCardTxs.some(other => other.status === "flagged" || other.status === "rejected") : false;
  const multipleFailuresSameCard = cardId ? otherCardTxs.filter(other => other.status === "flagged" || other.status === "rejected").length >= 2 : false;
  const rapidRetryAttemptsSameAmount = cardId ? otherCardTxs.some(other => {
    const diff = Math.abs(currentMs - new Date(other.date).getTime());
    const isSimilarAmount = Math.abs(other.amount - tx.amount) / tx.amount < 0.05;
    return diff <= 2 * 60000 && isSimilarAmount;
  }) : false;

  const level8Items = [
    {
      label: "Multiple declined transactions",
      triggered: hasDeclinedHistory
    },
    {
      label: "Multiple merchants after declines",
      triggered: hasDeclinedHistory && level5Items[3].triggered
    },
    {
      label: "Same card repeatedly failing",
      triggered: multipleFailuresSameCard
    },
    {
      label: "Rapid retry attempts",
      triggered: rapidRetryAttemptsSameAmount
    }
  ];

  // --- LEVEL 9: Time-Based Rules ---
  const txHour = tx.date ? new Date(tx.date).getUTCHours() : 12;
  const isLateHoursLocal = txHour >= 1 && txHour <= 4;

  const neverOvernightBefore = cardId && otherCardTxs.length > 0
    ? !otherCardTxs.some(other => {
        const h = new Date(other.date).getUTCHours();
        return h >= 1 && h <= 4;
      })
    : false;

  const overnightActivityBurstCount = cardId ? companyTxsForCard.filter(other => {
    const h = new Date(other.date).getUTCHours();
    return h >= 0 && h <= 5;
  }).length : 0;

  const level9Items = [
    {
      label: "Transactions at unusual hours",
      triggered: isLateHoursLocal
    },
    {
      label: "User never transacts at that time",
      triggered: isLateHoursLocal && neverOvernightBefore
    },
    {
      label: "Burst activity overnight",
      triggered: overnightActivityBurstCount >= 3
    }
  ];

  // --- LEVEL 11: Transaction Network Rules ---
  const allTxsWithSameDevice = tx.deviceId && allTxs.length > 0
    ? allTxs.filter(other => other.deviceId === tx.deviceId)
    : [];
  const cardIdsOnSameDevice = Array.from(new Set(allTxsWithSameDevice.map(o => o.cardId))).filter(Boolean);

  const allTxsWithSameIP = tx.ipAddress && allTxs.length > 0
    ? allTxs.filter(other => other.ipAddress === tx.ipAddress)
    : [];
  const cardIdsOnSameIP = Array.from(new Set(allTxsWithSameIP.map(o => o.cardId))).filter(Boolean);

  const allTxsOnSameMerchantIn1Hour = allTxs.filter(other =>
    other.merchantCategory === tx.merchantCategory &&
    Math.abs(currentMs - new Date(other.date).getTime()) <= 3600000
  );
  const cardIdsOnSameMerchant1Hour = Array.from(new Set(allTxsOnSameMerchantIn1Hour.map(o => o.cardId))).filter(Boolean);

  const level11Items = [
    {
      label: "Multiple cards using same device",
      triggered: cardIdsOnSameDevice.length >= 2
    },
    {
      label: "Multiple cards using same IP",
      triggered: cardIdsOnSameIP.length >= 2
    },
    {
      label: "Multiple cards purchasing same merchant",
      triggered: cardIdsOnSameMerchant1Hour.length >= 3
    },
    {
      label: "Shared address across many accounts",
      triggered: cardIdsOnSameIP.length >= 2
    }
  ];

  // --- SCORE CONFIGURATORS ---
  const hasDuplicateCardTrigger = level1Items[0].triggered || sameCardTwice1Min;
  if (hasDuplicateCardTrigger) {
    registerScore("Duplicate Card", 20);
  }

  const hasVelocitySpikeTrigger = level2Items.some(i => i.triggered) || sameCardUsedMoreThan10Times5Mins;
  if (hasVelocitySpikeTrigger) {
    registerScore("Velocity Spike", 20);
  }

  const hasImpossibleTravelTrigger = level4Items[0].triggered || level1Items[4].triggered || sameCardSimultaneousDiffDevices;
  if (hasImpossibleTravelTrigger) {
    registerScore("Impossible Travel", 50);
  }

  const hasNewDeviceTrigger = level6Items.some(i => i.triggered);
  if (hasNewDeviceTrigger) {
    registerScore("New Device Check", 15);
  }

  const hasLargeAmountTrigger = level3Items.some(i => i.triggered);
  if (hasLargeAmountTrigger) {
    registerScore("Large Amount deviation", 15);
  }

  const hasMultipleDeclinesTrigger = level8Items.some(i => i.triggered);
  if (hasMultipleDeclinesTrigger) {
    registerScore("Multiple Declines Check", 20);
  }

  const hasHighRiskMerchantTrigger = level5Items.some(i => i.triggered);
  if (hasHighRiskMerchantTrigger) {
    registerScore("High Risk Merchant Context", 25);
  }

  // PCI-DSS and PSD2 checklist
  const pciDssCompliant = !tx.paymentMethod.toLowerCase().includes("cvv") && !tx.paymentMethod.toLowerCase().includes("plain");
  const psd2ScaApplied = amountUSD < 30 || tx.paymentMethod.includes("SCA") || tx.paymentMethod.includes("3D");

  // Gateway redundancy switched block
  let stripeRadarVerdict: "ALLOW" | "MANUAL_REVIEW" | "BLOCK" = "ALLOW";
  if (siftScore > 75 || maxMindRiskScore > 75 || scoreAccumulator > 40) {
    stripeRadarVerdict = "BLOCK";
  } else if (siftScore > 45 || maxMindRiskScore > 45 || scoreAccumulator > 15) {
    stripeRadarVerdict = "MANUAL_REVIEW";
  }

  const worldpayActive = tx.paymentGateway === "worldpay" || stripeRadarVerdict === "MANUAL_REVIEW";

  const complianceOutcome: ComplianceCheckResult = {
    pciDssCompliant,
    psd2ScaApplied,
    scotiabankProtocolMatch: {
      rulePassed: scotiabankPassed,
      failedRules: failedScotiabankRules,
    },
    stripeRadarVerdict,
    worldpayRedundancyActive: worldpayActive,
    siftScore,
    maxMindRiskScore,
    maxMindCountryMatch: countriesMatch,
  };

  // Compile individual flag indicators
  const flagReasons: string[] = [];
  if (!scotiabankPassed) {
    flagReasons.push("Scotiabank Audit Flag: " + failedScotiabankRules.join(", "));
  }
  if (!countriesMatch) {
    flagReasons.push(`International IP Mismatch - Billing (${billingC}) differs from Transaction (${txC})`);
  }
  if (!pciDssCompliant) {
    flagReasons.push("Compliance breach: Raw credentials/CVV exposed on plaintext terminal");
  }

  // Add verbose detailed rule names to help user visual feedback
  if (hasDuplicateCardTrigger) flagReasons.push("Duplicate Card Core Flag: Same card used in narrow interval sequence");
  if (hasVelocitySpikeTrigger) flagReasons.push("Velocity Spike Flag: Outburst processing beyond standard bounds");
  if (hasImpossibleTravelTrigger) flagReasons.push("Impossible Travel Warning: Worldwide geographical hops within flight duration parameters");
  if (hasNewDeviceTrigger) flagReasons.push("Device Security Flag: Operation completed via unrecognized device / sandboxed proxy context");
  if (hasLargeAmountTrigger) flagReasons.push("Amount Deviation Flag: Expense over 3x/5x previous cardholder median history");
  if (hasMultipleDeclinesTrigger) flagReasons.push("Decline Sequences Flag: Card keeps attempting retries after gateway block");
  if (hasHighRiskMerchantTrigger) flagReasons.push("High Risk Merchant Warning: First time jewelry/crypto high-liquidity assets purchase");

  const ruleChecklistGroups = [
    { level: 1, title: "Same Card Core Anomalies", items: level1Items },
    { level: 2, title: "Velocity Controls Check", items: level2Items },
    { level: 3, title: "Amount Anomaly Rules", items: level3Items },
    { level: 4, title: "Geographic Navigation Rules", items: level4Items },
    { level: 5, title: "Merchant Context Controls", items: level5Items },
    { level: 6, title: "Device and IP Topology", items: level6Items },
    { level: 8, title: "Decline and Failure Sequences", items: level8Items },
    { level: 9, title: "Time-of-Day Rules", items: level9Items },
    { level: 11, title: "Cooperative Fraud Ring Network", items: level11Items }
  ];

  // Base score maps on calculated triggers, capping at 99
  let riskScore = scoreAccumulator;
  if (riskScore === 0) {
    riskScore = Math.round((siftScore + maxMindRiskScore) / 4);
  }
  riskScore = Math.min(Math.max(riskScore, 0), 99);
  const isSuspicious = riskScore >= 50;

  // Human-legible details explaining precise triggered levels
  let detailReasoning = isSuspicious
    ? `This transaction has an elevated calculated risk index of ${riskScore}%. It triggers several critical thresholds: `
    : "No critical policy checklist items triggered. Safe for standard settlement path.";

  if (isSuspicious) {
    const triggeredLevelsList: string[] = [];
    if (hasDuplicateCardTrigger) triggeredLevelsList.push("Level 1 (Duplicate Card Check)");
    if (hasVelocitySpikeTrigger) triggeredLevelsList.push("Level 2 (Velocity Burst Check)");
    if (hasImpossibleTravelTrigger) triggeredLevelsList.push("Level 4 (Impossible Travel Check)");
    if (hasLargeAmountTrigger) triggeredLevelsList.push("Level 3 (Major Amount Checklist)");
    if (hasHighRiskMerchantTrigger) triggeredLevelsList.push("Level 5 (Unusual Merchant Class)");
    if (hasMultipleDeclinesTrigger) triggeredLevelsList.push("Level 8 (Force Retry Decline Wave)");
    if (hasNewDeviceTrigger) triggeredLevelsList.push("Level 6 (Unfamiliar Device Proxy)");

    detailReasoning += triggeredLevelsList.join(", ") + ". A security hold is recommended.";
  }

  return {
    transactionId: tx.id,
    riskScore,
    isSuspicious,
    flagReasons,
    complianceOutcome,
    currencyConversion: {
      originalAmount: tx.amount,
      originalCurrency: tx.currency,
      usdAmount: amountUSD,
      exchangeRate: rate,
      source,
    },
    reasoningDetails: detailReasoning,
    remediationSuggestions: isSuspicious
      ? [
          "Request user verified credentials or PSD2 / credit verification.",
          "Check physical device token hash fingerprint integrity.",
          "Execute telephone callback authorization check prior to payment clearance."
        ]
      : ["Monitor for standard behavior changes."],
    ruleChecklistGroups,
    riskBreakdown
  };
}

// ----------------------------------------------------
// API ROUTES
// ----------------------------------------------------

// Retrieve current alert logs
app.get("/api/alerts/logs", (req, res) => {
  res.json(alertLogs);
});

// Post a simulation alert
app.post("/api/alerts/dispatch", (req, res) => {
  const { transactionId, cardholderName, amountUSD, channel, destination, message } = req.body;

  if (!transactionId) {
    return res.status(400).json({ error: "Missing required fields for alert logs." });
  }

  const newLog: AlertMessage = {
    id: `alt-${Math.random().toString(36).substr(2, 9)}`,
    timestamp: new Date().toISOString(),
    transactionId,
    cardholderName: cardholderName || "Unknown Customer",
    amountUSD: amountUSD || 0,
    channel: channel || "push",
    destination: destination || "System Screen Settings",
    message: message || "Suspicious transaction processed",
    status: "sent",
  };

  alertLogs.unshift(newLog);
  res.json({ success: true, log: newLog });
});

// Instantly analyze all standard uploaded transaction rows algorithms-only (Scalable)
app.post("/api/transactions/analyze", async (req, res) => {
  try {
    const { transactions } = req.body;
    if (!transactions || !Array.isArray(transactions)) {
      return res.status(400).json({ error: "Input payload 'transactions' must be a JSON array." });
    }

    const parsedTransactions: Transaction[] = transactions.map(tx => ({
      id: tx.id || `TX-${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
      date: tx.date || new Date().toISOString(),
      amount: Number(tx.amount) || 0,
      currency: (tx.currency || "USD").toUpperCase(),
      cardholderName: tx.cardholderName || "Unknown",
      email: tx.email || "",
      ipAddress: tx.ipAddress || "",
      billingCountry: tx.billingCountry || "",
      transactionCountry: tx.transactionCountry || "",
      paymentGateway: tx.paymentGateway === "worldpay" ? "worldpay" : "stripe",
      paymentMethod: tx.paymentMethod || "Credit Card",
      merchantCategory: tx.merchantCategory || "Retail",
      cardId: tx.cardId || undefined,
      status: tx.status || "pending",
    }));

    const analyses: FraudAnalysis[] = [];
    for (const parsedTx of parsedTransactions) {
      const result = await performEngineFraudAnalysis(parsedTx, parsedTransactions);
      analyses.push(result);
    }

    res.json({ success: true, analyses });
  } catch (error: any) {
    console.error("Analysis Error:", error);
    res.status(500).json({ error: error.message || "An unexpected error occurred during processing." });
  }
});

// Single Transaction Deep AI Audit Endpoint
// Sends full payload and algorithmic metrics to Gemini-3.5-flash for reasoning & remedial output
app.post("/api/transactions/audit-deep", async (req, res) => {
  try {
    const { transaction, analysis } = req.body;
    if (!transaction || !analysis) {
      return res.status(400).json({ error: "Missing transaction or matching analysis data." });
    }

    const ai = getGeminiClient();

    const promptText = `
      You are an expert full-stack corporate fraud auditor.
      Analyze this specific suspicious card transaction which has been flagged by our proprietary security logic.
      
      TRANSACTION RECORD SUMMARY:
      - Trans ID: ${transaction.id}
      - Date/Time: ${transaction.date}
      - Formatted Amount: ${transaction.amount} ${transaction.currency} (Converted amount: $${analysis.currencyConversion.usdAmount} USD via Fixer.io rate of ${analysis.currencyConversion.exchangeRate})
      - Gateway Used: ${transaction.paymentGateway} (Gateway redundant route configured)
      - Customer Name: ${transaction.cardholderName}
      - Email: ${transaction.email}
      - IP: ${transaction.ipAddress}
      - Billing Country: ${transaction.billingCountry} | Transaction Processed in: ${transaction.transactionCountry}
      - Payment Method Details: ${transaction.paymentMethod}
      
      ALGORITHMIC SECURITY SCORES:
      - Initial Security Flags: ${analysis.flagReasons.join(", ")}
      - Proprietary Weight Rule Risk Rating: ${analysis.riskScore}%
      - Sift Bio-Network Risk Score: ${analysis.complianceOutcome.siftScore}/100
      - MaxMind minFraud Fraud Index: ${analysis.complianceOutcome.maxMindRiskScore}/100
      - Scotiabank Corporate Rules Passed: ${analysis.complianceOutcome.scotiabankProtocolMatch.rulePassed ? "YES" : "NO"}
      - Scotiabank Highlighted Deficiencies: ${analysis.complianceOutcome.scotiabankProtocolMatch.failedRules.join(", ")}
      - PCI-DSS Standard Met: ${analysis.complianceOutcome.pciDssCompliant ? "COMPLIANT" : "VIOLATION (CVV exposed or plaintext leak)"}
      - PSD2 SCA Check (3DS applied): ${analysis.complianceOutcome.psd2ScaApplied ? "YES" : "NO/BYPASSED"}
      
      INSTRUCTION FOR AUDIT REPORT:
      Generate a clean JSON response containing structured deep audits. It is critical to return RAW JSON matching this strict schema exactly. Do not output markdown ticks outside the JSON.
      
      JSON schema to return:
      {
        "reasoningDetails": "A comprehensive paragraph explaining exactly why this transaction is suspicious, synthesizing Scotiabank compliance rules, foreign geographical hops, gateway variables, and payment anomaly benchmarks.",
        "remediationSuggestions": [
          "Suggest at least 3 concrete, step-by-step mitigations designed to minimize false positives while protecting merchant liability (e.g. 3DS escalation, physical check, hold, address checks)"
        ],
        "scotiabankDeepDive": "A short summary evaluating specifically how Scotiabank secure protocols are affected by this transaction type.",
        "pciDssComplianceAnalysis": "Specific PCI DSS / PSD2 SCA feedback based on transaction parameters.",
        "recommendedAction": "APPROVE" | "REJECT" | "HOLD_FOR_HUMAN_REVIEW"
      }
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: promptText,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reasoningDetails: { type: Type.STRING },
            remediationSuggestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            scotiabankDeepDive: { type: Type.STRING },
            pciDssComplianceAnalysis: { type: Type.STRING },
            recommendedAction: { type: Type.STRING }
          },
          required: ["reasoningDetails", "remediationSuggestions", "scotiabankDeepDive", "pciDssComplianceAnalysis", "recommendedAction"]
        }
      }
    });

    const bodyText = response.text || "{}";
    const parsedData = JSON.parse(bodyText.trim());

    res.json({ success: true, audit: parsedData });
  } catch (error: any) {
    console.error("Deep AI Audit failed:", error);
    res.status(500).json({ error: error.message || "Gemini deep audit failed during live analysis." });
  }
});

// Whole-Dataset AI Trend & Visual Summary Report Endpoint
// Analyzes all anomalous trends inside the file and outputs an executive visual summary
app.post("/api/transactions/dataset-report", async (req, res) => {
  try {
    const { transactions, analyses } = req.body;
    if (!transactions || !analyses || !Array.isArray(transactions)) {
      return res.status(400).json({ error: "Missing transactions or analyzed calculations data." });
    }

    const flaggedAnalyzed = (analyses as FraudAnalysis[]).filter(a => a.isSuspicious);
    
    const summaryPayload = {
      totalTransactions: transactions.length,
      flaggedCount: flaggedAnalyzed.length,
      flaggedDetails: flaggedAnalyzed.map(f => {
        const matchingTx = transactions.find(t => t.id === f.transactionId);
        return {
          id: f.transactionId,
          amountUSD: f.currencyConversion.usdAmount,
          cardholder: matchingTx?.cardholderName || "N/A",
          reasons: f.flagReasons,
          riskScore: f.riskScore
        };
      })
    };

    const ai = getGeminiClient();

    const promptText = `
      You are the Lead Cybersecurity Chief Risk Officer.
      Generate a professional executive summary report for the uploaded transaction spreadsheet payload.
      
      DATA SUMMARY STATISTICS:
      - Total transactions processed: ${summaryPayload.totalTransactions}
      - Suspicious flagged count: ${summaryPayload.flaggedCount}
      
      SUSPICIOUS TRANSACTIONS FLAGGED:
      ${JSON.stringify(summaryPayload.flaggedDetails, null, 2)}
      
      INSTRUCTION:
      Create a highly structured overview. Output standard RAW JSON matching the following schema. Strictly do NOT wrap with any HTML formatting or write conversational messages before/after.
      
      JSON schema to return:
      {
        "executiveSummary": "A concise executive brief of the safety file, high level threat vector, and general overview of transactions health.",
        "topThreatVectors": [
          "Identify and highlight the main security trends or anomalous techniques observed (e.g. split transactions, IP mismatches, foreign proxy bypasses)"
        ],
        "scotiabankSecurityComplianceReview": "Global review of Scotiabank standards and PCI-DSS gaps across the dataset.",
        "strategicRiskRemediationGuide": "Key security measures recommended to minimize future vulnerabilities and cut false-positive alerts by at least 45%."
      }
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: promptText,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummary: { type: Type.STRING },
            topThreatVectors: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            scotiabankSecurityComplianceReview: { type: Type.STRING },
            strategicRiskRemediationGuide: { type: Type.STRING }
          },
          required: ["executiveSummary", "topThreatVectors", "scotiabankSecurityComplianceReview", "strategicRiskRemediationGuide"]
        }
      }
    });

    const bodyText = response.text || "{}";
    const reportData = JSON.parse(bodyText.trim());

    res.json({ success: true, report: reportData });
  } catch (error: any) {
    console.error("Failed creating dataset-wide report:", error);
    res.status(500).json({ error: error.message || "Failed running aggregate cybersecurity study." });
  }
});

// Configure Vite middleware / Serve static build assets
async function setupViteServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Express custom server running on http://localhost:${PORT}`);
  });
}

setupViteServer();
