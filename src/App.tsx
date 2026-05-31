import React, { useState, useEffect } from "react";
import { 
  ShieldCheck, ShieldAlert, Cpu, Sparkles, RefreshCw, 
  Layers, BellRing, Settings, HelpCircle, FileText, AlertTriangle 
} from "lucide-react";
import SpreadsheetLoader from "./components/SpreadsheetLoader";
import TransactionDashboard from "./components/TransactionDashboard";
import AnalysisDetailPanel from "./components/AnalysisDetailPanel";
import DatasetReportPanel from "./components/DatasetReportPanel";
import CanhealthVault from "./components/CanhealthVault";
import { Transaction, FraudAnalysis } from "./types";

export default function App() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [analyses, setAnalyses] = useState<FraudAnalysis[]>([]);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [selectedAnalysis, setSelectedAnalysis] = useState<FraudAnalysis | null>(null);
  const [alertLogs, setAlertLogs] = useState<any[]>([]);
  const [analyzingLoader, setAnalyzingLoader] = useState(false);

  // Sync default alert logs from server on mount
  useEffect(() => {
    fetchAlertLogs();
  }, []);

  const fetchAlertLogs = async () => {
    try {
      const response = await fetch("/api/alerts/logs");
      if (response.ok) {
        const data = await response.json();
        setAlertLogs(data);
      }
    } catch (err) {
      console.warn("Failed syncing in-memory alert logs:", err);
    }
  };

  // Process selected spreadsheets on ingest
  const handleDataLoaded = async (loadedTransactions: Transaction[]) => {
    setAnalyzingLoader(true);
    try {
      const response = await fetch("/api/transactions/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ transactions: loadedTransactions })
      });

      if (!response.ok) {
        throw new Error("Failed running standard fraud verification logic.");
      }

      const data = await response.json();
      if (data.success && data.analyses) {
        setTransactions(loadedTransactions);
        setAnalyses(data.analyses);
        
        // Auto-select the highest risk suspicious transaction for immediate visual inspect
        const sorted = [...data.analyses].sort((a, b) => b.riskScore - a.riskScore);
        const topThreat = sorted[0];
        const matchingTx = loadedTransactions.find(t => t.id === topThreat.transactionId);
        
        if (matchingTx && topThreat) {
          setSelectedTx(matchingTx);
          setSelectedAnalysis(topThreat);
        }
      } else {
        throw new Error(data.error || "No response received from analyzers.");
      }
    } catch (err: any) {
      alert(err.message || "Spreadsheet processing failed.");
    } finally {
      setAnalyzingLoader(false);
    }
  };

  // Manual transaction inspection
  const handleSelectTransaction = (tx: Transaction, analysis: FraudAnalysis) => {
    setSelectedTx(tx);
    setSelectedAnalysis(analysis);
    
    // Smooth scroll down to detailed remediation panel for touch/mobile devices
    document.getElementById("analysis-remedials-view")?.scrollIntoView({ behavior: "smooth" });
  };

  // Dispatch real-time alert via Push/Email/SMS from the analysis board
  const handleDispatchAlert = async (
    tx: Transaction, 
    analysis: FraudAnalysis, 
    channel: "push" | "email" | "sms",
    destination: string
  ) => {
    try {
      const response = await fetch("/api/alerts/dispatch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          transactionId: tx.id,
          cardholderName: tx.cardholderName,
          amountUSD: analysis.currencyConversion.usdAmount,
          channel,
          destination,
          message: `Suspicious transaction alert of $${analysis.currencyConversion.usdAmount} USD processed under name ${tx.cardholderName}. Risk Index is heavy: ${analysis.riskScore}%.`
        })
      });

      if (response.ok) {
        fetchAlertLogs(); // refresh local records matching server dispatches
      }
    } catch (err) {
      console.error("Alert dispatch failed:", err);
    }
  };

  const resetProjectFile = () => {
    setTransactions([]);
    setAnalyses([]);
    setSelectedTx(null);
    setSelectedAnalysis(null);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 font-sans selection:bg-indigo-100 flex flex-col">
      
      {/* Top Professional Header */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-100 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-md shadow-indigo-600/10">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-md font-bold tracking-tight text-slate-800 flex items-center gap-1.5 font-sans">
                CANHEALTH
                <span className="text-[10px] bg-indigo-50 border border-indigo-100 text-indigo-700 font-semibold px-2 py-0.5 rounded-full font-mono">
                  Full-Stack Express + Gemini
                </span>
              </h1>
              <p className="text-[11px] text-slate-400 font-medium font-sans">Enterprise Transaction Multi-Month Fraud & Risk Analyzer</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {transactions.length > 0 && (
              <button
                onClick={resetProjectFile}
                className="flex items-center gap-1.5 px-3.5 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-500 hover:text-slate-700 rounded-xl text-xs font-semibold transition-all focus:outline-none"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Clear File
              </button>
            )}
            
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 font-medium border-l border-slate-200 pl-3">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              Secure Socket Guard Active
            </div>
          </div>
        </div>
      </header>

      {/* Main Workspace container */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-8 space-y-8">

        {/* Informative introductory panel */}
        <div className="bg-white border border-slate-100 p-6 rounded-2xl shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-slate-800 select-all">Auditing Framework Setup</h2>
            <p className="text-slate-400 text-xs">
              Simulate enterprise-grade transaction verification using <b>Stripe Radar algorithms</b>, <b>Worldpay failover gateway redundant logic</b>, <b>Sift Scientific indices</b>, and <b>MaxMind minFraud geo analytics</b>, verified live by <b>Gemini 3.5 Flash</b>.
            </p>
          </div>
          <div className="text-[11px] text-indigo-600 bg-indigo-50 px-3.5 py-2 rounded-xl font-medium max-w-sm">
            <b>Live Currency conversions:</b> Automatically converts foreign transaction amounts relative to standard base USD using historical cached benchmarks or live custom fixer.io lookups.
          </div>
        </div>

        {/* Loading Spinner during analysis */}
        {analyzingLoader && (
          <div className="bg-white border border-slate-100 rounded-2xl p-16 flex flex-col items-center justify-center gap-4 text-center">
            <div className="w-10 h-10 rounded-full border-4 border-indigo-400 border-t-white animate-spin"></div>
            <p className="text-slate-600 font-medium text-sm">Dissecting transaction arrays with compliance scripts...</p>
            <p className="text-xs text-slate-400 max-w-sm">Running Scotiabank check protocols, Sift risk thresholds, and checking matching country geolocation parameters.</p>
          </div>
        )}

        {/* First Ingest state (Spreadsheet Loader) */}
        {!analyzingLoader && transactions.length === 0 && (
          <div className="space-y-8 animate-fadeIn">
            <SpreadsheetLoader onDataLoaded={handleDataLoaded} />
            <CanhealthVault 
              activeTransactions={transactions}
              activeAnalyses={analyses}
              onLoadDataset={(loadedTx, loadedAnalyses) => {
                setTransactions(loadedTx);
                setAnalyses(loadedAnalyses);
                if (loadedTx.length > 0) {
                  setSelectedTx(loadedTx[0]);
                  const matchAnalysis = loadedAnalyses.find(a => a.transactionId === loadedTx[0].id) || loadedAnalyses[0];
                  setSelectedAnalysis(matchAnalysis || null);
                } else {
                  setSelectedTx(null);
                  setSelectedAnalysis(null);
                }
              }}
            />
          </div>
        )}

        {/* Dashboard state once files are ingested */}
        {!analyzingLoader && transactions.length > 0 && (
          <div className="space-y-8 animate-fadeIn">
            <CanhealthVault 
              activeTransactions={transactions}
              activeAnalyses={analyses}
              onLoadDataset={(loadedTx, loadedAnalyses) => {
                setTransactions(loadedTx);
                setAnalyses(loadedAnalyses);
                if (loadedTx.length > 0) {
                  setSelectedTx(loadedTx[0]);
                  const matchAnalysis = loadedAnalyses.find(a => a.transactionId === loadedTx[0].id) || loadedAnalyses[0];
                  setSelectedAnalysis(matchAnalysis || null);
                } else {
                  setSelectedTx(null);
                  setSelectedAnalysis(null);
                }
              }}
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
              
              {/* Dashboard summary stats, charts & list table (occupies 2 cols) */}
              <div className="lg:col-span-2 space-y-8">
                <TransactionDashboard 
                  transactions={transactions}
                  analyses={analyses}
                  onSelectTransaction={handleSelectTransaction}
                  selectedTxId={selectedTx?.id}
                  onDispatchAlert={handleDispatchAlert}
                />
              </div>

              {/* Sticky detailed analysis, Scotiabank metrics, and Deep Gemini Audit panel (occupies 1 col) */}
              <div className="lg:sticky lg:top-24">
                {selectedTx && selectedAnalysis ? (
                  <AnalysisDetailPanel 
                    transaction={selectedTx}
                    analysis={selectedAnalysis}
                    onDispatchAlert={handleDispatchAlert}
                    alertLogs={alertLogs}
                    allTransactions={transactions}
                    allAnalyses={analyses}
                  />
                ) : (
                  <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-8 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-4">
                    <span className="p-4 bg-slate-50 text-slate-300 rounded-full">
                      <ShieldAlert className="w-8 h-8" />
                    </span>
                    Please select any transaction catalog item to view detailed risk markers and generate deep remediation.
                  </div>
                )}
              </div>

            </div>
          </div>
        )}

        {/* Cumulative Executive AI study summary report at the footer */}
        {!analyzingLoader && transactions.length > 0 && (
          <div className="border-t border-slate-200/60 pt-8 animate-fadeIn">
            <DatasetReportPanel 
              transactions={transactions}
              analyses={analyses}
            />
          </div>
        )}

      </main>

      {/* Humble literal footer conforming strictly to anti-clutter directives */}
      <footer className="bg-white border-t border-slate-100 py-6 px-6 text-center text-slate-400 text-xs font-medium">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span>Smart Fraud Detector & Transaction Analyzer • Audited via Scotiabank Protocols</span>
          <span>© 2026 CANHEALTH Audit Systems</span>
        </div>
      </footer>

    </div>
  );
}
