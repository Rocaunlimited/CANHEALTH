import React, { useState } from "react";
import { Sparkles, Terminal, FileText, CheckCircle2, AlertTriangle, HelpCircle, Activity } from "lucide-react";
import { Transaction, FraudAnalysis } from "../types";

interface DatasetReportPanelProps {
  transactions: Transaction[];
  analyses: FraudAnalysis[];
}

export default function DatasetReportPanel({ transactions, analyses }: DatasetReportPanelProps) {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<any | null>(null);

  const handleGenerateReport = async () => {
    setLoading(true);
    setReport(null);
    try {
      const response = await fetch("/api/transactions/dataset-report", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          transactions,
          analyses
        }),
      });

      if (!response.ok) {
        throw new Error("Failed reaching Gemini server Study Compiler.");
      }

      const data = await response.json();
      if (data.success && data.report) {
        setReport(data.report);
      } else {
        throw new Error(data.error || "Failed loading summary report.");
      }
    } catch (err: any) {
      alert(err.message || "An issue occurred querying the database.");
    } finally {
      setLoading(false);
    }
  };

  const flaggedCount = analyses.filter(a => a.isSuspicious).length;

  return (
    <div className="bg-gradient-to-br from-indigo-900 to-slate-900 text-white rounded-2xl border border-slate-900 shadow-lg p-6 lg:p-8 space-y-6">
      
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-indigo-950/60">
        <div>
          <span className="text-xs text-indigo-300 bg-indigo-950/80 px-2.5 py-1 rounded-full font-mono font-bold uppercase tracking-wider">
            Risk & Threat Matrix Assessment
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-white mt-2 flex items-center gap-2">
            <FileText className="w-6 h-6 text-indigo-400" />
            Executive Dataset Summary Study
          </h2>
          <p className="text-indigo-200 text-xs mt-1">
            Analyze {transactions.length} transactions in aggregate using Gemini to identify high-level systematic threat vectors.
          </p>
        </div>

        <button
          onClick={handleGenerateReport}
          disabled={loading || transactions.length === 0}
          id="btn-run-study"
          className="flex items-center gap-2 px-6 py-3 bg-white hover:bg-slate-100 active:scale-95 text-indigo-950 font-bold rounded-xl text-sm transition-all focus:outline-none focus:ring-2 focus:ring-indigo-300 shrink-0 disabled:opacity-40"
        >
          <Sparkles className="w-4 h-4 text-indigo-700 animate-pulse" />
          {loading ? "Compiling Safety Study..." : "Compile Executive AI Report"}
        </button>
      </div>

      {transactions.length === 0 && (
        <div className="text-center py-8 text-indigo-200 text-xs bg-indigo-950/30 rounded-xl border border-indigo-900/40">
          Please ingest transaction records or load samples to run dataset-wide executive analytics.
        </div>
      )}

      {loading && (
        <div className="flex flex-col items-center justify-center py-12 gap-4 animate-pulse">
          <div className="w-10 h-10 rounded-full border-4 border-indigo-300 border-t-white animate-spin"></div>
          <div className="text-center text-sm space-y-1">
            <p className="font-semibold text-white">Gemini is studying cumulative files...</p>
            <p className="text-xs text-indigo-300">Checking Scotiabank compliance rates, Stripe/Worldpay gateway ratios, and global Sift indices</p>
          </div>
        </div>
      )}

      {report && (
        <div className="space-y-6 animate-fadeIn">
          
          {/* Executive Summary Paragraph */}
          <div className="p-5 bg-indigo-950/50 rounded-xl border border-indigo-900/50 space-y-2">
            <span className="text-[10px] text-indigo-300 font-bold uppercase tracking-widest block font-mono">Executive brief overview</span>
            <p className="text-sm text-slate-200 leading-relaxed font-medium selection:bg-indigo-700 select-text">
              {report.executiveSummary}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 leading-relaxed">
            
            {/* Top Threat Vectors list */}
            <div className="p-5 bg-indigo-950/30 rounded-xl border border-indigo-900/40 space-y-3">
              <span className="text-[10px] text-indigo-300 font-bold uppercase tracking-widest block font-mono flex items-center gap-1.5 matches-alert">
                <AlertTriangle className="w-4 h-4 text-amber-400" /> Discovered Systematic Risks
              </span>
              <ul className="text-xs text-slate-300/90 space-y-3 pl-3">
                {report.topThreatVectors && report.topThreatVectors.map((vector: string, index: number) => (
                  <li key={index} className="list-decimal leading-relaxed select-text">
                    {vector}
                  </li>
                ))}
              </ul>
            </div>

            {/* Strategic Roadmap for Remediation */}
            <div className="p-5 bg-indigo-950/30 rounded-xl border border-indigo-900/40 space-y-3">
              <span className="text-[10px] text-indigo-300 font-bold uppercase tracking-widest block font-mono flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Strategic Anti-Fraud Roadmap
              </span>
              <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/50 p-4 rounded-lg border border-indigo-950 selection:bg-indigo-700 select-text">
                {report.strategicRiskRemediationGuide}
              </p>
            </div>

          </div>

          {/* Scotiabank Standards Review */}
          <div className="p-5 bg-slate-900/40 border border-slate-800 rounded-xl space-y-2">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest block font-mono">Scotiabank Standards Compliance feedback</span>
            <p className="text-xs text-slate-300 leading-relaxed font-mono select-text">
              {report.scotiabankSecurityComplianceReview}
            </p>
          </div>

        </div>
      )}

      {/* Decorative footer metrics */}
      {transactions.length > 0 && !report && !loading && (
        <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-indigo-300 bg-indigo-950/30 rounded-xl p-4 border border-indigo-900/30 gap-2">
          <span className="font-medium flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" /> Unresolved anomalous items in dataset: <b>{flaggedCount} lines</b>
          </span>
          <span className="text-[10px] font-mono text-indigo-400">Press the Compile button to run study</span>
        </div>
      )}

    </div>
  );
}
