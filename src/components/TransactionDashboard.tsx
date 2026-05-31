import React, { useMemo } from "react";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, AreaChart, Area, Legend
} from "recharts";
import { 
  ShieldAlert, ShieldCheck, DollarSign, Activity, Percent, ArrowRight,
  TrendingUp, Milestone, Zap, Layers, RefreshCw
} from "lucide-react";
import { Transaction, FraudAnalysis, SummaryStats } from "../types";

const COLORS = ["#059669", "#D97706", "#DC2626", "#8B5CF6"];
const GATEWAY_COLORS = ["#6366F1", "#EC4899"];

interface TransactionDashboardProps {
  transactions: Transaction[];
  analyses: FraudAnalysis[];
  onSelectTransaction: (tx: Transaction, analysis: FraudAnalysis) => void;
  selectedTxId?: string;
  onDispatchAlert: (tx: Transaction, analysis: FraudAnalysis, channel: "push" | "email" | "sms", destination: string) => void;
}

export default function TransactionDashboard({
  transactions,
  analyses,
  onSelectTransaction,
  selectedTxId,
  onDispatchAlert
}: TransactionDashboardProps) {

  // Calculate statistics across compiled results
  const stats: SummaryStats = useMemo(() => {
    if (transactions.length === 0) {
      return {
        totalAnalyzed: 0,
        flaggedCount: 0,
        totalVolumeUSD: 0,
        fraudVolumeUSD: 0,
        averageRiskScore: 0,
        stripeGatewayShare: 0,
        worldpayGatewayShare: 0
      };
    }

    let flaggedCount = 0;
    let totalVolumeUSD = 0;
    let fraudVolumeUSD = 0;
    let totalRisk = 0;
    let stripeCount = 0;
    let worldpayCount = 0;

    analyses.forEach((analysis) => {
      const tx = transactions.find(t => t.id === analysis.transactionId);
      const usdAmount = analysis.currencyConversion.usdAmount || 0;
      
      totalVolumeUSD += usdAmount;
      totalRisk += analysis.riskScore;

      if (tx?.paymentGateway === "worldpay") {
        worldpayCount++;
      } else {
        stripeCount++;
      }

      if (analysis.isSuspicious) {
        flaggedCount++;
        fraudVolumeUSD += usdAmount;
      }
    });

    return {
      totalAnalyzed: transactions.length,
      flaggedCount,
      totalVolumeUSD: Math.round(totalVolumeUSD * 100) / 100,
      fraudVolumeUSD: Math.round(fraudVolumeUSD * 100) / 100,
      averageRiskScore: Math.round(totalRisk / transactions.length),
      stripeGatewayShare: Math.round((stripeCount / transactions.length) * 100),
      worldpayGatewayShare: Math.round((worldpayCount / transactions.length) * 100)
    };
  }, [transactions, analyses]);

  // Sort suspected fraud / high risk at the very top, descending by Risk Index
  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((a, b) => {
      const analysisA = analyses.find(an => an.transactionId === a.id);
      const analysisB = analyses.find(an => an.transactionId === b.id);
      const scoreA = analysisA ? analysisA.riskScore : 0;
      const scoreB = analysisB ? analysisB.riskScore : 0;
      return scoreB - scoreA;
    });
  }, [transactions, analyses]);

  // Chart A: Risk Distribution Breakdown (Ranges of Risk Index)
  const riskRangeData = useMemo(() => {
    const ranges = [
      { name: "Low (0-25)", count: 0, fill: "#059669" },
      { name: "Mild (26-49)", count: 0, fill: "#D97706" },
      { name: "High (50-74)", count: 0, fill: "#EA580C" },
      { name: "Critical (75-100)", count: 0, fill: "#DC2626" }
    ];

    analyses.forEach((analysis) => {
      const score = analysis.riskScore;
      if (score <= 25) ranges[0].count++;
      else if (score <= 49) ranges[1].count++;
      else if (score <= 74) ranges[2].count++;
      else ranges[3].count++;
    });

    return ranges;
  }, [analyses]);

  // Chart B: Stripe vs Worldpay routing redundancy
  const gatewayChartData = useMemo(() => {
    return [
      { name: "Stripe Radar Route", value: stats.stripeGatewayShare },
      { name: "Worldpay Redundancy", value: stats.worldpayGatewayShare }
    ].filter(item => item.value > 0);
  }, [stats]);

  // Chart C: Country Breakdown volumes
  const countryVolumeData = useMemo(() => {
    const countMap: Record<string, number> = {};
    transactions.forEach(t => {
      const country = t.transactionCountry || t.billingCountry || "Unknown";
      countMap[country] = (countMap[country] || 0) + 1;
    });

    return Object.entries(countMap).map(([name, count]) => ({
      name,
      count
    })).sort((a, b) => b.count - a.count).slice(0, 5);
  }, [transactions]);

  return (
    <div className="space-y-8">
      {/* Overview Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        
        {/* Metric 1 */}
        <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm flex items-start gap-4">
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider block">Total Audited</span>
            <span className="text-2xl font-bold text-slate-800 tracking-tight mt-1 block">
              {stats.totalAnalyzed}
            </span>
          </div>
        </div>

        {/* Metric 2 */}
        <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm flex items-start gap-4">
          <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider block">Flagged Threat</span>
            <span className="text-2xl font-bold text-rose-600 tracking-tight mt-1 flex items-baseline gap-1">
              {stats.flaggedCount}
              <span className="text-xs font-normal text-slate-400">
                ({stats.totalAnalyzed > 0 ? Math.round((stats.flaggedCount / stats.totalAnalyzed) * 100) : 0}%)
              </span>
            </span>
          </div>
        </div>

        {/* Metric 3 */}
        <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm flex items-start gap-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <DollarSign className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider block">Total Volume</span>
            <span className="text-xl font-bold text-slate-800 tracking-tight mt-1 block">
              ${stats.totalVolumeUSD.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              <span className="text-[10px] text-slate-400 font-mono block">USD (Via Fixer.io Rates)</span>
            </span>
          </div>
        </div>

        {/* Metric 4 */}
        <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm flex items-start gap-4">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <Percent className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider block">Avg Risk Rating</span>
            <span className="text-2xl font-bold text-slate-800 tracking-tight mt-1 block">
              {stats.averageRiskScore}%
            </span>
          </div>
        </div>

        {/* Metric 5 */}
        <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm flex items-start gap-4">
          <div className="p-3 bg-fuchsia-50 text-fuchsia-600 rounded-xl">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider block">Redundancy Status</span>
            <span className="text-sm font-semibold text-slate-800 tracking-tight mt-2 block">
              <span className="text-emerald-600 font-medium flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Worldpay Active
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">Stripe fallback route ready</span>
            </span>
          </div>
        </div>

      </div>

      {/* Visual Analytics Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Chart 1: Over Weight Risk Score distribution */}
        <div className="lg:col-span-2 bg-white border border-slate-100 p-6 rounded-2xl shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 tracking-tight mb-4 uppercase">
            Risk Assessment Index Spectrum Distribution
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskRangeData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                <Tooltip cursor={{ fill: "#f8fafc" }} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {riskRangeData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Stripe vs Worldpay redundency distribution */}
        <div className="bg-white border border-slate-100 p-6 rounded-2xl shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800 tracking-tight mb-4 uppercase">
              Gateway Redundancy Share
            </h3>
            <div className="h-44 relative flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={gatewayChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={70}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {gatewayChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={GATEWAY_COLORS[index % GATEWAY_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute flex flex-col items-center">
                <span className="text-2xl font-extrabold text-slate-700 font-mono">
                  {stats.stripeGatewayShare}%
                </span>
                <span className="text-[10px] text-slate-400">Stripe Share</span>
              </div>
            </div>
          </div>

          <div className="space-y-2 mt-2">
            <div className="flex items-center justify-between text-xs text-slate-600 p-1.5 rounded-lg hover:bg-slate-50 transition-colors">
              <span className="flex items-center gap-2 font-medium">
                <span className="w-2.5 h-2.5 rounded-lg bg-[#6366F1]"></span>
                Stripe Gateway
              </span>
              <span className="font-semibold">{stats.stripeGatewayShare}%</span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-600 p-1.5 rounded-lg hover:bg-slate-50 transition-colors">
              <span className="flex items-center gap-2 font-medium">
                <span className="w-2.5 h-2.5 rounded-lg bg-[#EC4899]"></span>
                Worldpay Fallback
              </span>
              <span className="font-semibold">{stats.worldpayGatewayShare}%</span>
            </div>
          </div>
        </div>

      </div>

      {/* Transactions List View with Risk Score Indices */}
      <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between flex-wrap gap-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-800 tracking-tight">Loaded Transactions Registry</h3>
            <p className="text-xs text-slate-400 mt-1">Cross-referenced against Sift Science and MaxMind minFraud scores</p>
          </div>
          
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-xs text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full font-medium">
              <ShieldCheck className="w-3.5 h-3.5" /> Normal
            </span>
            <span className="flex items-center gap-1.5 text-xs text-rose-600 bg-rose-50 px-2.5 py-1 rounded-full font-medium">
              <ShieldAlert className="w-3.5 h-3.5" /> High Threat
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/55 text-slate-400 font-mono text-[10px] tracking-widest uppercase border-b border-slate-100">
                <th className="py-4 px-6">Transaction ID</th>
                <th className="py-4 px-4">Card ID Reference</th>
                <th className="py-4 px-4 text-right">Orig Amount</th>
                <th className="py-4 px-4 text-right">USD Equivalent</th>
                <th className="py-4 px-4">Sift Score</th>
                <th className="py-4 px-4">MaxMind score</th>
                <th className="py-4 px-4">Gateway</th>
                <th className="py-4 px-6 text-center">Threat Assessment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-600">
              {sortedTransactions.map((tx) => {
                const analysis = analyses.find(a => a.transactionId === tx.id);
                if (!analysis) return null;

                const isSelected = selectedTxId === tx.id;
                const score = analysis.riskScore;
                
                let ratingClass = "text-emerald-700 bg-emerald-50 border-emerald-100";
                let ratingLabel = "Low Risk";
                
                if (score >= 75) {
                  ratingClass = "text-rose-700 bg-rose-50 border-rose-105 animate-pulse font-bold";
                  ratingLabel = "Critical Risk";
                } else if (score >= 50) {
                  ratingClass = "text-amber-700 bg-amber-50 border-amber-105 font-semibold";
                  ratingLabel = "High Risk";
                } else if (score >= 25) {
                  ratingClass = "text-orange-700 bg-orange-50 border-orange-105 font-medium";
                  ratingLabel = "Medium Risk";
                }

                return (
                  <tr 
                    key={tx.id}
                    className={`hover:bg-slate-50/70 transition-all cursor-pointer ${isSelected ? "bg-indigo-50/30" : ""}`}
                    onClick={() => onSelectTransaction(tx, analysis)}
                  >
                    {/* ID */}
                    <td className="py-4 px-6">
                      <div className="font-semibold text-slate-800 font-mono text-xs">{tx.id}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{new Date(tx.date).toLocaleDateString()}</div>
                    </td>

                    {/* Card ID */}
                    <td className="py-4 px-4">
                      {tx.cardId ? (
                        <div className="font-mono font-bold text-slate-800 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded w-fit text-xs">
                          {tx.cardId}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">No Card ID</span>
                      )}
                    </td>

                    {/* Original Amount */}
                    <td className="py-4 px-4 text-right">
                      <span className="font-mono font-medium text-slate-700">
                        {tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>{" "}
                      <span className="text-[10px] text-slate-400 font-mono font-semibold">{tx.currency}</span>
                    </td>

                    {/* Converted USD */}
                    <td className="py-4 px-4 text-right">
                      <div className="font-mono font-bold text-slate-800">
                        ${analysis.currencyConversion.usdAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[9px] text-slate-400 mt-0.5 font-mono">
                        Rate: {analysis.currencyConversion.exchangeRate.toFixed(2)}
                      </div>
                    </td>

                    {/* Sift Science Score */}
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-mono font-semibold px-2 py-0.5 rounded ${
                          analysis.complianceOutcome.siftScore > 70 ? "text-rose-600 bg-rose-50" : "text-emerald-600 bg-emerald-50"
                        }`}>
                          {analysis.complianceOutcome.siftScore}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">Sift</span>
                      </div>
                    </td>

                    {/* MaxMind minFraud Risk Score */}
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-mono font-semibold px-2 py-0.5 rounded ${
                          analysis.complianceOutcome.maxMindRiskScore > 70 ? "text-rose-600 bg-rose-50" : "text-emerald-600 bg-emerald-50"
                        }`}>
                          {analysis.complianceOutcome.maxMindRiskScore}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">Geo minFraud</span>
                      </div>
                    </td>

                    {/* Gateway redundancy route */}
                    <td className="py-4 px-4">
                      <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded border ${
                        tx.paymentGateway === "worldpay" ? "text-pink-600 bg-pink-50 border-pink-100" : "text-violet-600 bg-violet-50 border-violet-100"
                      }`}>
                        {tx.paymentGateway}
                      </span>
                    </td>

                    {/* Action trigger */}
                    <td className="py-4 px-6 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <span className={`text-xs px-2.5 py-1 rounded-full border font-semibold tracking-wide ${ratingClass}`}>
                          {ratingLabel}
                        </span>
                        <button 
                          className="p-1 px-2.5 flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs rounded transition-all"
                          title="Deep audit details"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectTransaction(tx, analysis);
                          }}
                        >
                          Audit
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
