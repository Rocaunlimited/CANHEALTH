import React, { useState, useEffect } from "react";
import { 
  ShieldAlert, ShieldCheck, Cpu, ArrowRight, BookOpen, AlertCircle, 
  HelpCircle, Sparkles, Send, CheckCircle2, CheckSquare, XSquare, Clock, Globe, CreditCard,
  AlertTriangle, Layers, MapPin, Tag, Laptop, Ban, Compass, Activity, Shield, ChevronDown, ChevronUp
} from "lucide-react";
import { Transaction, FraudAnalysis } from "../types";

interface AnalysisDetailPanelProps {
  transaction: Transaction;
  analysis: FraudAnalysis;
  onDispatchAlert: (tx: Transaction, analysis: FraudAnalysis, channel: "push" | "email" | "sms", destination: string) => void;
  alertLogs: any[];
  allTransactions?: Transaction[];
  allAnalyses?: FraudAnalysis[];
}

export default function AnalysisDetailPanel({
  transaction,
  analysis,
  onDispatchAlert,
  alertLogs,
  allTransactions = [],
  allAnalyses = []
}: AnalysisDetailPanelProps) {
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [aiAuditResult, setAiAuditResult] = useState<any | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<"push" | "email" | "sms">("email");
  const [alertDestination, setAlertDestination] = useState("");
  const [alertSentStatus, setAlertSentStatus] = useState(false);
  const [activeDiagnosticLevel, setActiveDiagnosticLevel] = useState<number>(1);

  // States for condensable physical sections
  const [isVerdictOpen, setIsVerdictOpen] = useState(true);
  const [isMetricsOpen, setIsMetricsOpen] = useState(true);
  const [isComplianceOpen, setIsComplianceOpen] = useState(true);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(true);
  const [isGeminiAuditOpen, setIsGeminiAuditOpen] = useState(true);
  const [isDispatchOpen, setIsDispatchOpen] = useState(true);

  // Clear or pre-fill alert destinations when transaction changes
  useEffect(() => {
    setAiAuditResult(null); // Reset deep audit for new selection
    setAlertSentStatus(false);
    
    if (selectedChannel === "email") {
      setAlertDestination(transaction.email || "security-officer@company.com");
    } else if (selectedChannel === "sms") {
      setAlertDestination("+1 (416) 555-0199");
    } else {
      setAlertDestination("admin-hardware-push-token-99a3");
    }
  }, [transaction, selectedChannel]);

  // Invoke the server-side Gemini endpoint for a Deep AI Audit of the highlighted item
  const runAiDeepAudit = async () => {
    setLoadingAudit(true);
    setAiAuditResult(null);
    try {
      const response = await fetch("/api/transactions/audit-deep", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          transaction,
          analysis
        }),
      });

      if (!response.ok) {
        throw new Error("Failed connecting to Gemini secure server endpoint.");
      }

      const data = await response.json();
      if (data.success && data.audit) {
        setAiAuditResult(data.audit);
      } else {
        throw new Error(data.error || "Recieved empty payload from AI agent.");
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || "An issue occurred querying Gemini.");
    } finally {
      setLoadingAudit(false);
    }
  };

  const handleSendAlert = () => {
    onDispatchAlert(transaction, analysis, selectedChannel, alertDestination);
    setAlertSentStatus(true);
    setTimeout(() => {
      setAlertSentStatus(false);
    }, 4000);
  };

  // Pre-calculate compliance conditions
  const isPciCompliant = analysis.complianceOutcome.pciDssCompliant;
  const isPsd2Sca = analysis.complianceOutcome.psd2ScaApplied;
  const isScotiabankPassed = analysis.complianceOutcome.scotiabankProtocolMatch.rulePassed;
  const failedScotiabankRules = analysis.complianceOutcome.scotiabankProtocolMatch.failedRules;

  // Retrieve relevant alert logs for this transaction
  const relatedAlerts = alertLogs.filter((log) => log.transactionId === transaction.id);

  // Compute related transactions belonging to the evaluated threat vector & active diagnostic tab
  const relatedTransactions = (() => {
    if (!allTransactions || allTransactions.length === 0) return [];

    const sameCard = allTransactions.filter(tx => tx.cardId && transaction.cardId && tx.cardId === transaction.cardId && tx.id !== transaction.id);
    const txTime = new Date(transaction.date).getTime();

    switch (activeDiagnosticLevel) {
      case 1: // Same Card Core Anomalies
        return sameCard;

      case 2: // Velocity Controls Check
        // Show other transactions on this card within 1 hour timeline window
        return sameCard.filter(tx => {
          const diff = Math.abs(txTime - new Date(tx.date).getTime());
          return diff <= 60 * 60 * 1000; // 1 hour window
        });

      case 3: // Amount Anomaly
        // Show all card transactions of the account to establish a baseline
        return sameCard;

      case 4: // Geographic Navigation
        // Show same card transactions within 24 hours to check travel bounds
        return sameCard.filter(tx => {
          const diff = Math.abs(txTime - new Date(tx.date).getTime());
          return diff <= 24 * 60 * 60 * 1000;
        });

      case 5: // Merchant Context Controls
        // Show other card transactions within 24 hours of that merchant category or multiple merchants fast.
        return sameCard.filter(tx => {
          const diff = Math.abs(txTime - new Date(tx.date).getTime());
          return diff <= 24 * 60 * 60 * 1000;
        });

      case 6: // Device and IP Topology
        // Find other transactions with matching Device ID or IP Address across ALL accounts
        return allTransactions.filter(tx => 
          tx.id !== transaction.id && (
            (transaction.deviceId && tx.deviceId && tx.deviceId === transaction.deviceId) ||
            (transaction.ipAddress && tx.ipAddress && tx.ipAddress === transaction.ipAddress)
          )
        );

      case 8: // Decline and Failure Sequences
        // Show transactions on same card with failures or retry timelines within 1 hour
        return sameCard.filter(tx => {
          const diff = Math.abs(txTime - new Date(tx.date).getTime());
          return diff <= 1 * 60 * 60 * 1000 || tx.status !== "authorized";
        });

      case 9: // Time-Of-Day Anomaly
        return sameCard;

      case 11: // Cooperative Fraud Ring Network
        // Find other cards crossing paths on same terminal fingerprint or network client IP address
        return allTransactions.filter(tx => 
          tx.id !== transaction.id && (
            (transaction.deviceId && tx.deviceId && tx.deviceId === transaction.deviceId) ||
            (transaction.ipAddress && tx.ipAddress && tx.ipAddress === transaction.ipAddress)
          )
        );

      default:
        return sameCard;
    }
  })();

  const getCorrelationContextLabel = (tx: Transaction) => {
    if (tx.cardId !== transaction.cardId) {
      if (activeDiagnosticLevel === 6 || activeDiagnosticLevel === 11) {
        const isSameDevice = tx.deviceId && tx.deviceId === transaction.deviceId;
        const isSameIP = tx.ipAddress && tx.ipAddress === transaction.ipAddress;
        if (isSameDevice && isSameIP) return "Topology footprint: Same IP & Device ID, DIFFERENT Card";
        if (isSameDevice) return "Topology footprint: Unrecognized card sharing identical physical device ID";
        if (isSameIP) return "Network footprint: Different card registering from same IP proxy hub";
      }
    }

    switch (activeDiagnosticLevel) {
      case 1:
        return "Card ID match: Duplicated transaction timeline checkpoint";
      case 2:
        return "Velocity wave: Processed within narrow 1-hour transaction window";
      case 3:
        return "History benchmark: Specific baseline spending comparison";
      case 4:
        return "Geographic hop: Checked for impossible travel timeline bounds";
      case 5:
        return "Merchant sequence: rapid merchant switching check";
      case 8:
        return "Decline chain reference: Quick gateway retry after failed check";
      case 9:
        return "Unusual hours: overnight burst comparison metric";
      default:
        return "Correlation history log matching card behavior";
    }
  };

  // Diagnostic checklist specifications
  const isLevel1Triggered = analysis.flagReasons.some(r => r.includes("Duplicate Card"));
  const isLevel2Triggered = analysis.flagReasons.some(r => r.includes("Velocity Spike"));
  const isLevel3Triggered = analysis.flagReasons.some(r => r.includes("Amount Deviation"));
  const isLevel4Triggered = analysis.flagReasons.some(r => r.includes("Impossible Travel"));
  const isLevel5Triggered = analysis.flagReasons.some(r => r.includes("High Risk Merchant"));
  const isLevel6Triggered = analysis.flagReasons.some(r => r.includes("Device Security"));
  const isLevel8Triggered = analysis.flagReasons.some(r => r.includes("Decline Sequence"));

  const diagnosticGroups = [
    { level: 1, title: "Lvl 1: Same Card anomalies", isTriggered: isLevel1Triggered, items: [
      { label: "Duplicate Card ID found", triggered: isLevel1Triggered },
      { label: "Transactions within 1 minute", triggered: isLevel1Triggered },
      { label: "Device ID reuse check", triggered: isLevel1Triggered }
    ]},
    { level: 2, title: "Lvl 2: velocity spikes", isTriggered: isLevel2Triggered, items: [
      { label: "Over 3 transactions in 1 minute", triggered: isLevel2Triggered },
      { label: "Over 5 transactions in 5 minutes", triggered: isLevel2Triggered },
      { label: "Excess of 10 transactions in 1 hour", triggered: isLevel2Triggered }
    ]},
    { level: 3, title: "Lvl 3: amount anomalies", isTriggered: isLevel3Triggered, items: [
      { label: "Payload over 3x customer average limit", triggered: isLevel3Triggered },
      { label: "Payload exceeding 5x medium benchmark", triggered: isLevel3Triggered }
    ]},
    { level: 4, title: "Lvl 4: Geoloc hops", isTriggered: isLevel4Triggered, items: [
      { label: "Multiple processing countries in 24 hrs", triggered: isLevel4Triggered },
      { label: "Impossible travel boundaries breach", triggered: isLevel4Triggered }
    ]},
    { level: 5, title: "Lvl 5: high risk merchant", isTriggered: isLevel5Triggered, items: [
      { label: "Unfamiliar jewelry or luxury category", triggered: isLevel5Triggered },
      { label: "Instant asset conversion (Gold, Crypto)", triggered: isLevel5Triggered }
    ]},
    { level: 6, title: "Lvl 6: Device & IP topology", isTriggered: isLevel6Triggered, items: [
      { label: "Unrecognized client device / Sandboxed proxy", triggered: isLevel6Triggered },
      { label: "Same IP footprint used across different accounts", triggered: isLevel6Triggered }
    ]}
  ];

  const selectedGroup = diagnosticGroups.find(g => g.level === activeDiagnosticLevel) || diagnosticGroups[0];

  return (
    <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 lg:p-8 space-y-8" id="analysis-remedials-view">
      
      {/* Title block */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
        <div>
          <span className="text-xs text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full font-mono font-bold uppercase">
            Active Security Audit Profile
          </span>
          <h2 className="text-xl font-bold text-slate-800 mt-2 flex items-center gap-2">
            Target Unit: <span className="font-mono text-slate-600 selection:bg-slate-200">{transaction.id}</span>
          </h2>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
          <Clock className="w-4 h-4 text-slate-400" />
          Processed {new Date(transaction.date).toLocaleString()}
        </div>
      </div>

      {/* SECTION 1: PRIMARY SECURITY VERDICT & EXPLANATION BANNER */}
      <div className="space-y-3">
        <button 
          onClick={() => setIsVerdictOpen(!isVerdictOpen)}
          className="w-full flex items-center justify-between p-3.5 bg-slate-50 hover:bg-slate-100 border border-slate-200/60 rounded-xl transition-all text-xs font-bold uppercase text-slate-700 tracking-wider text-left"
        >
          <div className="flex items-center gap-2">
            <Shield className="w-4.5 h-4.5 text-indigo-600" />
            <span>1. Primary Security Verdict & Reasoning</span>
            <span className={`text-[10px] uppercase px-2 py-0.5 rounded ${
              analysis.riskScore >= 50 ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"
            }`}>
              Score: {analysis.riskScore}%
            </span>
          </div>
          <span className="text-slate-400">{isVerdictOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
        </button>

        {isVerdictOpen && (
          <div className={`p-6 rounded-2xl border transition-all animate-fadeIn ${
            analysis.riskScore >= 75
              ? "bg-rose-50/40 border-rose-200/90 text-rose-950"
              : analysis.riskScore >= 50
                ? "bg-amber-50/40 border-amber-200/90 text-amber-950"
                : analysis.riskScore >= 25
                  ? "bg-orange-50/30 border-orange-205 text-slate-800"
                  : "bg-emerald-50/20 border-emerald-100 text-slate-800"
          }`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-dashed border-slate-200/85">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl ${
                  analysis.riskScore >= 75
                    ? "bg-rose-100/90 text-rose-600"
                    : analysis.riskScore >= 50
                      ? "bg-amber-100/95 text-amber-600"
                      : analysis.riskScore >= 25
                        ? "bg-orange-100/90 text-orange-600"
                        : "bg-emerald-100/90 text-emerald-600"
                }`}>
                  {analysis.riskScore >= 50 ? (
                    <ShieldAlert className="w-5 h-5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 block font-mono">
                    Security Engine Score Match Verdict
                  </span>
                  <h3 className="text-sm font-extrabold uppercase mt-0.5 tracking-wide flex items-center gap-2">
                    {analysis.riskScore >= 75 ? (
                      <span className="text-rose-700 font-extrabold flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping"></span>
                        Immediate Security Hold: Critical Risk
                      </span>
                    ) : analysis.riskScore >= 50 ? (
                      <span className="text-amber-700 font-bold">Specialist Manual Audit Required: High Risk</span>
                    ) : analysis.riskScore >= 25 ? (
                      <span className="text-orange-700 font-semibold">Pre-Settlement Warning Trigger: Medium Risk</span>
                    ) : (
                      <span className="text-emerald-700 font-semibold">Standard Auto-Settlement Approved</span>
                    )}
                  </h3>
                </div>
              </div>
              <div className="flex items-center gap-2 font-mono text-xs font-semibold shrink-0">
                <span className="text-slate-400 text-[11px]">Calculated Risk Index:</span>
                <span className={`px-2.5 py-1 rounded font-bold text-sm ${
                  analysis.riskScore >= 75
                    ? "bg-rose-100 text-rose-800"
                    : analysis.riskScore >= 50
                      ? "bg-amber-100 text-amber-800"
                      : analysis.riskScore >= 25
                        ? "bg-orange-100 text-orange-850"
                        : "bg-emerald-100 text-emerald-850"
                }`}>
                  {analysis.riskScore}%
                </span>
              </div>
            </div>

            {/* Clear Reasoning Explanation Statement */}
            <div className="mt-4 space-y-3">
              <p className="text-xs font-bold text-slate-400 font-sans uppercase tracking-wider block">
                Why was this transaction flagged?
              </p>
              <div className="text-sm font-semibold text-slate-800 leading-relaxed max-w-4xl bg-white p-4 rounded-xl border border-slate-100/70 shadow-xs">
                {analysis.reasoningDetails}
              </div>

              {/* Triggered Breaches Items */}
              {analysis.flagReasons.length > 0 ? (
                <div className="space-y-2 pt-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider font-sans">
                    Active Protocol Exception Warnings ({analysis.flagReasons.length})
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {analysis.flagReasons.map((reason, idx) => (
                      <div key={idx} className="flex items-start gap-2 bg-white/70 p-2.5 rounded-lg border border-slate-150 text-xs text-slate-700">
                        <div className="mt-0.5 shrink-0">
                          {analysis.riskScore >= 50 ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                          ) : (
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                          )}
                        </div>
                        <span className="font-semibold leading-relaxed">{reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-400 italic">
                  Checking: Standard low-risk benchmark validation satisfied. No automated policy criteria warnings triggered.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* SECTION 2: GRID OF BASIC PARAMETERS & METRICS */}
      <div className="space-y-3">
        <button 
          onClick={() => setIsMetricsOpen(!isMetricsOpen)}
          className="w-full flex items-center justify-between p-3.5 bg-slate-50 hover:bg-slate-100 border border-slate-200/60 rounded-xl transition-all text-xs font-bold uppercase text-slate-700 tracking-wider text-left"
        >
          <div className="flex items-center gap-2">
            <CreditCard className="w-4.5 h-4.5 text-indigo-600" />
            <span>2. Financial, Geolocation & Routing Indicators</span>
          </div>
          <span className="text-slate-400">{isMetricsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
        </button>

        {isMetricsOpen && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-fadeIn">
            {/* Column 1: Financial & Origin Parameters */}
            <div className="space-y-4 bg-slate-50/50 p-5 rounded-xl border border-slate-100/60">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-slate-500" /> Pay Load Variables
              </h4>
              
              <div className="space-y-3 text-xs">
                <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-100">
                  <span className="text-slate-400 font-medium">Original Amount:</span>
                  <span className="font-mono font-bold text-slate-700">
                    {transaction.amount.toFixed(2)} {transaction.currency}
                  </span>
                </div>

                <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-100">
                  <span className="text-slate-400 font-medium">USD conversion:</span>
                  <span className="font-mono font-bold text-indigo-700">
                    ${analysis.currencyConversion.usdAmount.toFixed(2)}
                  </span>
                </div>

                <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-100">
                  <span className="text-slate-400 font-medium">Payment Method:</span>
                  <span className="text-slate-700 font-medium truncate max-w-[150px]" title={transaction.paymentMethod}>
                    {transaction.paymentMethod}
                  </span>
                </div>

                <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-100">
                  <span className="text-slate-400 font-medium">Cardholder:</span>
                  <span className="text-slate-700 font-bold max-w-[120px] truncate" title={transaction.cardholderName}>
                    {transaction.cardholderName}
                  </span>
                </div>

                {transaction.cardId && (
                  <div className="flex justify-between items-center bg-amber-50/40 p-2 rounded border border-amber-105 font-sans">
                    <span className="text-amber-800 font-semibold font-sans">Card ID:</span>
                    <span className="font-mono font-bold text-amber-900 bg-amber-100/60 px-1.5 py-0.5 rounded text-[10px]">
                      {transaction.cardId}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Column 2: IP Geolocation Checkpoints */}
            <div className="space-y-4 bg-slate-50/50 p-5 rounded-xl border border-slate-100/60">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-slate-500" /> Geolocation Proxies
              </h4>
              
              <div className="space-y-3 text-xs">
                <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-100">
                  <span className="text-slate-400 font-medium">Billing Country:</span>
                  <span className="font-mono font-bold text-slate-700">{transaction.billingCountry}</span>
                </div>

                <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-100">
                  <span className="text-slate-400 font-medium">Processing Country:</span>
                  <span className="font-mono font-bold text-slate-700">{transaction.transactionCountry}</span>
                </div>

                <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-100">
                  <span className="text-slate-400 font-medium">IP Address:</span>
                  <span className="font-mono font-bold text-indigo-600 truncate max-w-[140px]">{transaction.ipAddress}</span>
                </div>

                <div className="flex justify-between items-center bg-white p-2 rounded border border-slate-100">
                  <span className="text-slate-400 font-medium">Proxy match check:</span>
                  <span>
                    {analysis.complianceOutcome.maxMindCountryMatch ? (
                      <span className="text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded text-[10px] font-bold border border-emerald-100">
                        MATCH SAFE
                      </span>
                    ) : (
                      <span className="text-rose-600 bg-rose-50 px-2 py-0.5 rounded text-[10px] font-bold border border-rose-100 animate-pulse">
                        MISMATCH WARN
                      </span>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Column 3: Proprietary Gateway Flags & Redundancy Route */}
            <div className="space-y-4 bg-indigo-50/20 p-5 rounded-xl border border-indigo-100/40">
              <h4 className="text-xs font-bold text-indigo-600 uppercase tracking-widest flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5" /> Gateway Switching Route
              </h4>
              
              <div className="space-y-3 text-xs text-indigo-950">
                <div className="bg-white p-3 rounded border border-indigo-100/60">
                  <span className="text-[10px] text-indigo-500 font-bold block uppercase tracking-wider">Gateway Link</span>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="font-mono font-bold text-sm bg-indigo-50 text-indigo-700 px-2 py-1 rounded">
                      {transaction.paymentGateway.toUpperCase()}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-[11px] font-semibold text-slate-500">Worldpay Redundancy</span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed bg-white/70 p-2 rounded-lg border border-indigo-100/30">
                  {transaction.paymentGateway === "worldpay" 
                    ? "Rerouted via Worldpay redundant gateway to secure transaction settlement." 
                    : "Active path: Stripe Radar verification rules are applied. Standard API check passed."}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 3: SCOTIABANK COMPLIANCE CHECKLISTS */}
      <div className="space-y-3">
        <button 
          onClick={() => setIsComplianceOpen(!isComplianceOpen)}
          className="w-full flex items-center justify-between p-3.5 bg-slate-50 hover:bg-slate-100 border border-slate-200/60 rounded-xl transition-all text-xs font-bold uppercase text-slate-700 tracking-wider text-left"
        >
          <div className="flex items-center gap-2">
            <BookOpen className="w-4.5 h-4.5 text-indigo-600" />
            <span>3. Scotiabank Enterprise Protocols & Standards Compliance</span>
          </div>
          <span className="text-slate-400">{isComplianceOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
        </button>

        {isComplianceOpen && (
          <div className="border border-slate-100 rounded-xl overflow-hidden divide-y divide-slate-100 text-xs animate-fadeIn">
            {/* Rule A */}
            <div className="p-4 flex items-start sm:items-center justify-between gap-4 hover:bg-slate-50/40 transition-colors">
              <div className="space-y-1">
                <span className="font-mono text-slate-400 font-semibold text-[10px]">Scotiabank Rule SB-0402</span>
                <p className="font-semibold text-slate-700">Geographical Origin & Hop Velocity Limit</p>
                <p className="text-slate-400 text-[11px]">Checks if transaction occurs in deep variance with billing geography within 1 hour.</p>
              </div>
              <div>
                {analysis.complianceOutcome.maxMindCountryMatch ? (
                  <span className="flex items-center gap-1 text-emerald-600 bg-emerald-50 border border-emerald-100 font-bold px-3 py-1 rounded-full text-[10px]">
                    <CheckSquare className="w-3.5 h-3.5" /> MET
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-rose-600 bg-rose-50 border border-rose-100 font-bold px-3 py-1 rounded-full text-[10px] animate-pulse">
                    <XSquare className="w-3.5 h-3.5" /> THREAT DETECTED
                  </span>
                )}
              </div>
            </div>

            {/* Rule B */}
            <div className="p-4 flex items-start sm:items-center justify-between gap-4 hover:bg-slate-50/40 transition-colors">
              <div className="space-y-1">
                <span className="font-mono text-slate-400 font-semibold text-[10px]">Scotiabank Rule SB-0109</span>
                <p className="font-semibold text-slate-700">Late Night Out-Of-Hours Corporate Asset Audits</p>
                <p className="text-slate-400 text-[11px]">Identifies heavy transactions (&gt; $2,000 USD equivalent) processing between 1 AM and 4 AM.</p>
              </div>
              <div>
                {!failedScotiabankRules.some(r => r.includes("SB-0109")) ? (
                  <span className="flex items-center gap-1 text-emerald-600 bg-emerald-50 border border-emerald-100 font-bold px-3 py-1 rounded-full text-[10px]">
                    <CheckSquare className="w-3.5 h-3.5" /> MET
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-rose-600 bg-rose-50 border border-rose-100 font-bold px-3 py-1 rounded-full text-[10px] animate-pulse">
                    <XSquare className="w-3.5 h-3.5" /> OUT-OF-HOURS ANOMALY
                  </span>
                )}
              </div>
            </div>

            {/* Rule C */}
            <div className="p-4 flex items-start sm:items-center justify-between gap-4 hover:bg-slate-50/40 transition-colors">
              <div className="space-y-1">
                <span className="font-mono text-slate-400 font-semibold text-[10px]">Scotiabank Rule SB-0780</span>
                <p className="font-semibold text-slate-700">Structuring Pattern Evasion Triggers</p>
                <p className="text-slate-400 text-[11px]">Detects card numbers processing consecutive charges just below manual thresholds ($499, $999).</p>
              </div>
              <div>
                {!failedScotiabankRules.some(r => r.includes("SB-0780")) ? (
                  <span className="flex items-center gap-1 text-emerald-600 bg-emerald-50 border border-emerald-100 font-bold px-3 py-1 rounded-full text-[10px]">
                    <CheckSquare className="w-3.5 h-3.5" /> MET
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-rose-600 bg-rose-50 border border-rose-100 font-bold px-3 py-1 rounded-full text-[10px] animate-pulse">
                    <XSquare className="w-3.5 h-3.5" /> STRUCTURE PATTERN EXCEPTION
                  </span>
                )}
              </div>
            </div>

            {/* PCI-DSS */}
            <div className="p-4 flex items-start sm:items-center justify-between gap-4 hover:bg-slate-50/40 transition-colors">
              <div className="space-y-1">
                <span className="font-mono text-slate-400 font-semibold text-[10px]">PCI-DSS Secure Card standards</span>
                <p className="font-semibold text-slate-700">Sensitive Authentication Data Masking Check</p>
                <p className="text-slate-400 text-[11px]">Verifies that full card CVV details or plaintext variables are not exposed in standard spreadsheet logs.</p>
              </div>
              <div>
                {isPciCompliant ? (
                  <span className="flex items-center gap-1 text-emerald-600 bg-emerald-50 border border-emerald-100 font-bold px-3 py-1 rounded-full text-[10px]">
                    <CheckSquare className="w-3.5 h-3.5" /> COMPLIANT
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-rose-600 bg-rose-50 border border-rose-100 font-bold px-3 py-1 rounded-full text-[10px] animate-pulse">
                    <XSquare className="w-3.5 h-3.5" /> CVV PLAIN TEXT BREACH
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 4: MULTI-LEVEL FRAUD DIAGNOSTICS & CORRELATED CONTEXT LOGS */}
      <div className="space-y-3">
        <button 
          onClick={() => setIsDiagnosticsOpen(!isDiagnosticsOpen)}
          className="w-full flex items-center justify-between p-3.5 bg-slate-50 hover:bg-slate-100 border border-slate-200/60 rounded-xl transition-all text-xs font-bold uppercase text-slate-700 tracking-wider text-left"
        >
          <div className="flex items-center gap-2">
            <Layers className="w-4.5 h-4.5 text-indigo-600" />
            <span>4. Behavioral Diagnostics & Correlated Context logs</span>
            <span className="text-[10px] bg-indigo-50 border border-indigo-150 text-indigo-700 font-bold px-1.5 py-0.5 rounded font-mono">
              Lvl {activeDiagnosticLevel} Active
            </span>
          </div>
          <span className="text-slate-400">{isDiagnosticsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
        </button>

        {isDiagnosticsOpen && (
          <div className="bg-slate-50 rounded-2xl border border-slate-200/60 p-6 space-y-6 animate-fadeIn" id="multilevel-threat-checklist-card">
            {/* Core Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="p-1 px-2 text-[10px] font-bold text-slate-150 bg-slate-800 rounded uppercase font-mono">
                    Expert System Core
                  </span>
                  <h3 className="text-sm font-bold text-slate-800 uppercase tracking-widest flex items-center gap-2">
                    Multi-Level Behavioral Diagnostics
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Cross-account topology trace for correlated vectors.
                </p>
              </div>

              {/* Classification badge */}
              <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200">
                <span className="text-[10px] uppercase font-bold text-slate-400">Classification:</span>
                {analysis.riskScore >= 75 ? (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 bg-rose-50 px-2.5 py-0.5 rounded border border-rose-200 flex items-center gap-1 animate-pulse">
                    Critical Risk
                  </span>
                ) : analysis.riskScore >= 50 ? (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 bg-amber-50 px-2.5 py-0.5 rounded border border-amber-200 flex items-center gap-1">
                    High Risk
                  </span>
                ) : (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                    Low Risk
                  </span>
                )}
              </div>
            </div>

            {/* Diagnostics tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200">
              {diagnosticGroups.map((grp) => (
                <button
                  key={grp.level}
                  onClick={() => setActiveDiagnosticLevel(grp.level)}
                  className={`px-3 py-2 text-[11px] font-bold rounded-lg border whitespace-nowrap transition-all flex items-center gap-1.5 ${
                    activeDiagnosticLevel === grp.level
                      ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                      : grp.isTriggered
                        ? 'bg-rose-50/50 hover:bg-rose-50 text-rose-600 border-rose-150 font-bold'
                        : 'bg-white hover:bg-slate-550/10 text-slate-500 hover:text-slate-700 border-slate-200'
                  }`}
                >
                  {grp.title}
                  {grp.isTriggered && (
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping"></span>
                  )}
                </button>
              ))}
            </div>

            {/* Selected group checklist item list */}
            <div className="space-y-4">
              <span className="text-[10px] uppercase font-extrabold text-slate-400 tracking-wider block">
                Rule Diagnostic Checklist
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {selectedGroup.items.map((rule, idx) => (
                  <div 
                    key={idx} 
                    className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                      rule.triggered 
                        ? 'bg-rose-50/55 border-rose-200 text-slate-800 font-medium' 
                        : 'bg-slate-100/50 border-slate-200/60 text-slate-500'
                    }`}
                  >
                    <span>{rule.label}</span>
                    {rule.triggered ? (
                      <span className="flex items-center gap-1 font-bold text-rose-600 font-mono text-[9px] bg-rose-100/50 px-1.5 py-0.5 rounded">
                        <ShieldAlert className="w-3.5 h-3.5 animate-bounce" /> TRIGGERED
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 font-bold text-slate-400 font-mono text-[9px] bg-slate-100/80 px-1.5 py-0.5 rounded">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> PASSED
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {/* CO-OCCURRING CORRELATED CONTEXT LOGS TABLE (FORMAT MATCHES EXACTLY WITH DOCUMENT UPLOAD) */}
              <div className="border-t border-slate-200 pt-5 mt-4 space-y-3" id="cooccurring-sandbox-element">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-indigo-650 animate-pulse" />
                    <span className="text-[11px] uppercase font-extrabold text-slate-700 tracking-wider block">
                      Correlated Context Logs Reference ({relatedTransactions.length})
                    </span>
                  </div>
                  <span className="text-[9px] font-mono font-extrabold uppercase text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-150">
                    Lvl {selectedGroup.level} Identical Pattern Columns
                  </span>
                </div>

                {relatedTransactions.length > 0 ? (
                  <div className="space-y-4">
                    {/* Horizontal scroll container holding the raw column matrix */}
                    <div className="overflow-x-auto border border-slate-150 rounded-xl bg-white shadow-xs max-h-[350px]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-550/5 text-slate-450 font-mono text-[9px] tracking-widest uppercase border-b border-slate-150 font-bold">
                            <th className="py-3 px-4">Transaction ID</th>
                            <th className="py-3 px-3">Card ID Reference</th>
                            <th className="py-3 px-3 text-right">Orig Amount</th>
                            <th className="py-3 px-3 text-right">USD Equivalent</th>
                            <th className="py-3 px-3">Sift Score</th>
                            <th className="py-3 px-3">MaxMind score</th>
                            <th className="py-3 px-3">Gateway</th>
                            <th className="py-3 px-4 text-center">Threat Assessment</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-600 font-sans font-medium">
                          {relatedTransactions.map((item) => {
                            // Find matching analysis inside analyses database or fallback gracefully
                            const matchAnalysis = allAnalyses.find(an => an.transactionId === item.id) || {
                              riskScore: item.status !== "authorized" ? 75 : 12,
                              currencyConversion: { usdAmount: item.amount, exchangeRate: 1.0 },
                              complianceOutcome: {
                                siftScore: item.status !== "authorized" ? 78 : 12,
                                maxMindRiskScore: item.status !== "authorized" ? 72 : 11,
                              }
                            };

                            const relScore = matchAnalysis.riskScore;
                            let ratingClass = "text-emerald-700 bg-emerald-50 border-emerald-100";
                            let ratingLabel = "Low Risk";
                            
                            if (relScore >= 75) {
                              ratingClass = "text-rose-700 bg-rose-50 border-rose-105 animate-pulse font-bold";
                              ratingLabel = "Critical Risk";
                            } else if (relScore >= 50) {
                              ratingClass = "text-amber-700 bg-amber-50 border-amber-105 font-semibold";
                              ratingLabel = "High Risk";
                            } else if (relScore >= 25) {
                              ratingClass = "text-orange-700 bg-orange-50 border-orange-105 font-medium";
                              ratingLabel = "Medium Risk";
                            }

                            return (
                              <tr key={item.id} className="hover:bg-indigo-50/20 transition-all">
                                {/* TX ID */}
                                <td className="py-3 px-4">
                                  <div className="font-bold text-slate-800 font-mono text-xs">{item.id}</div>
                                  <div className="text-[9px] text-slate-400 mt-0.5">{new Date(item.date).toLocaleDateString()}</div>
                                </td>

                                {/* Card ID */}
                                <td className="py-3 px-3">
                                  {item.cardId ? (
                                    <div className="font-mono font-bold text-slate-705 bg-slate-100/80 border border-slate-200 px-1.5 py-0.5 rounded text-[10px] w-fit">
                                      {item.cardId}
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 italic text-[10px]">No Card</span>
                                  )}
                                </td>

                                {/* Orig Amount */}
                                <td className="py-3 px-3 text-right">
                                  <span className="font-mono font-bold text-slate-700">
                                    {item.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </span>{" "}
                                  <span className="text-[9px] text-slate-400 font-mono font-bold">{item.currency}</span>
                                </td>

                                {/* Converted USD Equivalent */}
                                <td className="py-3 px-3 text-right">
                                  <div className="font-mono font-extrabold text-indigo-750">
                                    ${matchAnalysis.currencyConversion?.usdAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </div>
                                </td>

                                {/* Sift Score */}
                                <td className="py-3 px-3">
                                  <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                                    matchAnalysis.complianceOutcome?.siftScore > 70 ? "text-rose-600 bg-rose-50" : "text-emerald-600 bg-emerald-50"
                                  }`}>
                                    {matchAnalysis.complianceOutcome?.siftScore}
                                  </span>
                                </td>

                                {/* MaxMind Score */}
                                <td className="py-3 px-3">
                                  <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                                    matchAnalysis.complianceOutcome?.maxMindRiskScore > 70 ? "text-rose-600 bg-rose-50" : "text-emerald-600 bg-emerald-50"
                                  }`}>
                                    {matchAnalysis.complianceOutcome?.maxMindRiskScore}
                                  </span>
                                </td>

                                {/* Gateway */}
                                <td className="py-3 px-3">
                                  <span className={`text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded border ${
                                    item.paymentGateway === "worldpay" ? "text-pink-650 bg-pink-50 border-pink-100/50" : "text-violet-650 bg-violet-50/80 border-violet-100"
                                  }`}>
                                    {item.paymentGateway}
                                  </span>
                                </td>

                                {/* Assessment Flag */}
                                <td className="py-3 px-4 text-center">
                                  <span className={`text-[9px] px-2 py-0.5 rounded-full border font-bold ${ratingClass}`}>
                                    {ratingLabel}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Dynamic trace footprint label context */}
                    <div className="bg-indigo-50/40 p-3 rounded-lg border border-indigo-100/60 space-y-1.5 text-xs text-indigo-950 font-medium">
                      <span className="text-[9.5px] uppercase font-bold tracking-wider text-indigo-500 block">Identified Connection Graph Footprint:</span>
                      {relatedTransactions.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2 font-mono text-[10.5px] text-indigo-900 border-b border-indigo-100/30 pb-1 last:border-none">
                          <Compass className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                          <span>TX: {item.id}</span>
                          <span className="text-indigo-300">➡</span>
                          <span>{getCorrelationContextLabel(item)}</span>
                          <span className="text-indigo-200">|</span>
                          <span className="text-[10px] text-indigo-400 font-sans">Device: {item.deviceId || "Unspecified"} • IP: {item.ipAddress}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400 italic p-4 bg-slate-50/50 rounded-lg border border-dashed border-slate-200 text-center">
                    No related cross-account trace found matching level {selectedGroup.level} logs on target {transaction.id}.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 5: GEMINI AI CYBERSECURITY AUDIT PANEL */}
      <div className="space-y-3">
        <button 
          onClick={() => setIsGeminiAuditOpen(!isGeminiAuditOpen)}
          className="w-full flex items-center justify-between p-3.5 bg-indigo-950 hover:bg-slate-900 text-white rounded-xl transition-all text-xs font-bold uppercase tracking-wider text-left"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4.5 h-4.5 text-indigo-300 animate-pulse" />
            <span>5. Gemini Corporate Cybersecurity Deep AI Audit</span>
          </div>
          <span className="text-slate-300">{isGeminiAuditOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
        </button>

        {isGeminiAuditOpen && (
          <div className="bg-indigo-950 text-white rounded-2xl p-6 md:p-8 space-y-6 animate-fadeIn" id="deepai-audit-cockpit">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-indigo-900 pb-4">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-widest flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-indigo-300 animate-pulse" />
                  Gemini Deep AI Audits
                </h3>
                <p className="text-indigo-205 text-xs">
                  Runs diagnostic checks compiling Scotiabank, compliance rules checklists, and mitigation routes.
                </p>
              </div>

              <button
                onClick={runAiDeepAudit}
                disabled={loadingAudit}
                id="btn-run-deep-audit"
                className="flex items-center gap-2 px-6 py-3 bg-white hover:bg-indigo-50 active:scale-95 text-indigo-900 font-bold rounded-xl text-sm transition-all focus:outline-none shrink-0 disabled:opacity-50"
              >
                {loadingAudit ? "Analyzing Ledger Structures..." : "Run AI Deep Audit"}
              </button>
            </div>

            {/* LOADING STATE */}
            {loadingAudit && (
              <div className="border border-indigo-805 bg-indigo-900/40 p-6 rounded-xl flex flex-col items-center justify-center gap-4 animate-pulse">
                <div className="w-8 h-8 rounded-full border-4 border-indigo-300 border-t-white animate-spin"></div>
                <div className="text-center font-medium">
                  <p className="text-sm text-white">Gemini is studying payment logs...</p>
                  <p className="text-[10px] text-indigo-305 mt-1">Checking Sift networks, Worldpay logs, and Scotiabank rule definitions</p>
                </div>
              </div>
            )}

            {/* CUSTOM DEEP AI RESPONSE CARDS */}
            {aiAuditResult && (
              <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-5 space-y-6 mt-4 text-xs animate-fadeIn text-slate-100">
                {/* Decision */}
                <div className="flex items-center justify-between border-b border-slate-830 pb-4">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase tracking-widest block font-bold">AI Verdict Decision</span>
                    <span className="text-base font-bold text-white mt-1 block">
                      {aiAuditResult.recommendedAction === "REJECT" ? "⚠️ Hold/Decline Recommended" : aiAuditResult.recommendedAction === "APPROVE" ? "✅ Approve Transaction" : "🔬 Specialist Manual Audit Required"}
                    </span>
                  </div>
                  <div className={`px-4 py-2 rounded-lg font-mono font-bold border ${
                    aiAuditResult.recommendedAction === "REJECT" 
                      ? "text-rose-400 bg-rose-950/20 border-rose-900" 
                      : aiAuditResult.recommendedAction === "APPROVE"
                        ? "text-emerald-400 bg-emerald-950/20 border-emerald-900/40"
                        : "text-amber-400 bg-amber-950/20 border-amber-900/40"
                  }`}>
                    {aiAuditResult.recommendedAction}
                  </div>
                </div>

                {/* Paragraph */}
                <div className="space-y-2">
                  <span className="text-xs text-indigo-300 font-bold block uppercase tracking-wider">Reasoning Behind Flagging (Gemini Synthesis)</span>
                  <p className="text-slate-300 leading-relaxed bg-slate-950/60 p-4 rounded-lg border border-slate-800 selection:bg-indigo-700 select-text">
                    {aiAuditResult.reasoningDetails}
                  </p>
                </div>

                {/* Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-2.5 bg-slate-950/30 p-4 rounded-lg border border-slate-800/80">
                    <span className="text-[11px] text-indigo-300 font-bold block uppercase tracking-wider">Mitigation Steps & False Positive Controls</span>
                    <ul className="space-y-2 text-slate-300">
                      {aiAuditResult.remediationSuggestions && aiAuditResult.remediationSuggestions.map((suggestion: string, index: number) => (
                        <li key={index} className="flex gap-2">
                          <span className="text-indigo-400 font-bold font-mono">0{index + 1}.</span>
                          <span className="leading-relaxed">{suggestion}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-3 bg-slate-950/30 p-4 rounded-lg border border-slate-800/80">
                    <div>
                      <span className="text-[11px] text-indigo-300 font-bold block uppercase tracking-wider">Scotiabank Standards Profile impact</span>
                      <p className="mt-1 leading-relaxed text-slate-300 text-[11px]">{aiAuditResult.scotiabankDeepDive}</p>
                    </div>
                    <div>
                      <span className="text-[11px] text-indigo-300 font-bold block uppercase tracking-wider">PCI-DSS Framework Feedback</span>
                      <p className="mt-1 leading-relaxed text-slate-300 text-[11px]">{aiAuditResult.pciDssComplianceAnalysis}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 6: ALERTS DISPATCH & ESCALATIONS */}
      <div className="space-y-3">
        <button 
          onClick={() => setIsDispatchOpen(!isDispatchOpen)}
          className="w-full flex items-center justify-between p-3.5 bg-slate-50 hover:bg-slate-100 border border-slate-200/60 rounded-xl transition-all text-xs font-bold uppercase text-slate-700 tracking-wider text-left"
        >
          <div className="flex items-center gap-2">
            <Send className="text-indigo-600 w-4 h-4 animate-normal" /> 
            <span>6. Alert Escalation Center & Dispatcher</span>
            {relatedAlerts.length > 0 && (
              <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-150 font-mono font-bold uppercase">
                Active alerts ({relatedAlerts.length})
              </span>
            )}
          </div>
          <span className="text-slate-400">{isDispatchOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
        </button>

        {isDispatchOpen && (
          <div className="bg-slate-50 border border-slate-200/60 rounded-xl p-5 space-y-4 animate-fadeIn">
            <div>
              <h3 className="text-xs font-bold text-slate-850 uppercase tracking-widest flex items-center gap-2">
                <Send className="text-indigo-600 w-3.5 h-3.5" /> Alert Dispatch Center (Real-time Simulation)
              </h3>
              <p className="text-[11px] text-slate-500 mt-1">
                Instantly send security notifications via Push, Email, or SMS to alert customers or the merchant's staff.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              {/* Channel selector */}
              <div className="flex bg-slate-200/80 p-0.5 rounded-lg border border-slate-300/40 shrink-0">
                <button
                  onClick={() => setSelectedChannel("email")}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${selectedChannel === "email" ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                >
                  Email
                </button>
                <button
                  onClick={() => setSelectedChannel("sms")}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${selectedChannel === "sms" ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                >
                  SMS
                </button>
                <button
                  onClick={() => setSelectedChannel("push")}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${selectedChannel === "push" ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                >
                  Push
                </button>
              </div>

              <input 
                type="text"
                className="flex-1 bg-white border border-slate-350 rounded-lg px-3 py-1.5 text-xs focus:ring-2 focus:ring-indigo-400 focus:outline-none text-slate-700 font-medium"
                value={alertDestination}
                onChange={(e) => setAlertDestination(e.target.value)}
                placeholder="Recipient destination address"
              />

              <button
                onClick={handleSendAlert}
                id="btn-dispatch-alert"
                className="h-9 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs rounded-lg flex items-center gap-2 shadow-sm transition-all shrink-0 font-bold uppercase active:scale-95"
              >
                <Send className="w-3.5 h-3.5" /> Dispatch
              </button>
            </div>

            {alertSentStatus && (
              <div className="p-3 bg-emerald-550/10 border border-emerald-150 text-emerald-800 rounded-lg text-xs flex items-center gap-1.5 animate-fadeIn">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Success! Real-time {selectedChannel.toUpperCase()} alert instantly dispatched to <b>{alertDestination}</b>.</span>
              </div>
            )}

            {/* History of dispatches */}
            {relatedAlerts.length > 0 && (
              <div className="pt-2 border-t border-slate-200">
                <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider mb-2">Dispatched Alerts for {transaction.id}</span>
                <div className="space-y-1">
                  {relatedAlerts.map((log: any) => (
                    <div key={log.id} className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border border-slate-100 text-[11px] text-slate-550">
                      <span className="font-semibold flex items-center gap-1.5 capitalize">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-ping"></span>
                        {log.channel}: {log.destination}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono font-medium">{new Date(log.timestamp).toLocaleTimeString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

    </div>
  );
}
