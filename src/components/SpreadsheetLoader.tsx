import React, { useState, useRef } from "react";
import { Upload, AlertCircle, FileSpreadsheet, Play } from "lucide-react";
import { Transaction } from "../types";

interface SpreadsheetLoaderProps {
  onDataLoaded: (data: Transaction[]) => void;
}

// Rich security test cases representing Scotiabank protocols, country mismatches, split payment velocity, and GDPR / PCI-DSS gaps
const SAMPLE_TRANSACTIONS: Transaction[] = [
  {
    id: "TX-9021-GEN",
    date: "2026-05-30T14:22:00Z",
    amount: 89.50,
    currency: "USD",
    cardholderName: "Sarah Connor",
    email: "sarah.connor@protonmail.com",
    ipAddress: "72.14.201.42",
    billingCountry: "US",
    transactionCountry: "US",
    paymentGateway: "stripe",
    paymentMethod: "Visa ended in 4242 (SCA verified)",
    merchantCategory: "Electronics Store",
    cardId: "CARD-1002",
    status: "authorized"
  },
  {
    id: "TX-4029-NIGHT",
    date: "2026-05-30T03:15:00Z", // Late hours (1 AM - 4 AM)
    amount: 5500.00, // Massive value
    currency: "CAD",
    cardholderName: "Vikram Malhotra",
    email: "v.malhotra@alliancecorp.ca",
    ipAddress: "198.161.4.12",
    billingCountry: "CA",
    transactionCountry: "CA",
    paymentGateway: "worldpay",
    paymentMethod: "Mastercard ended in 9109",
    merchantCategory: "High Value Jewelry",
    cardId: "CARD-3304",
    status: "flagged"
  },
  {
    id: "TX-7812-GEO",
    date: "2026-05-30T18:44:00Z",
    amount: 1250.00,
    currency: "USD",
    cardholderName: "John Thompson",
    email: "john.t99@gmail.com",
    ipAddress: "185.220.101.5", // Suspicious proxy subnet
    billingCountry: "US",
    transactionCountry: "RU", // Threat geography mismatch
    paymentGateway: "stripe",
    paymentMethod: "Visa ended in 1112",
    merchantCategory: "Virtual Crypto Voucher",
    cardId: "CARD-8012",
    status: "flagged"
  },
  {
    id: "TX-3199-EVADE",
    date: "2026-05-30T21:05:00Z",
    amount: 499.00, // Repeating values right under Scotiabank's manual $500 audit limit
    currency: "CAD",
    cardholderName: "Pierre Cloutier",
    email: "pierre_clout@dispostable.com", // Temporary high-trust threat domain e-mail
    ipAddress: "24.114.155.80",
    billingCountry: "CA",
    transactionCountry: "CA",
    paymentGateway: "stripe",
    paymentMethod: "Amex ended in 3004",
    merchantCategory: "Digital Travel Voucher",
    cardId: "CARD-7721",
    status: "flagged"
  },
  {
    id: "TX-5099-PCI",
    date: "2026-05-30T11:10:00Z",
    amount: 15.00,
    currency: "EUR",
    cardholderName: "Laura Martinez",
    email: "lmartinez@gmail.com",
    ipAddress: "80.200.41.33",
    billingCountry: "ES",
    transactionCountry: "ES",
    paymentGateway: "worldpay",
    paymentMethod: "Plaintext Card Details & RAW CVV: 221", // PCI compliance breach
    merchantCategory: "Web Hosting",
    cardId: "CARD-5501",
    status: "flagged"
  },
  {
    id: "TX-8821-USD",
    date: "2026-05-30T10:05:00Z",
    amount: 320.00,
    currency: "USD",
    cardholderName: "Emily Watson",
    email: "emily.watson@outlook.com",
    ipAddress: "142.250.190.46",
    billingCountry: "US",
    transactionCountry: "US",
    paymentGateway: "stripe",
    paymentMethod: "Visa ended in 0981",
    merchantCategory: "Apparel Retailer",
    cardId: "CARD-4009",
    status: "authorized"
  },
  {
    id: "TX-VELO-1",
    date: "2026-05-30T22:30:00Z",
    amount: 5.50,
    currency: "USD",
    cardholderName: "Marcus Sterling",
    email: "msterling@fakemail.com",
    ipAddress: "91.242.112.5",
    billingCountry: "GB",
    transactionCountry: "GB",
    paymentGateway: "stripe",
    paymentMethod: "Visa testing 9889",
    merchantCategory: "Digital Download Store",
    cardId: "CARD-TEST-VELO",
    status: "flagged"
  },
  {
    id: "TX-VELO-2",
    date: "2026-05-30T22:31:30Z", // 90 seconds velocity burst
    amount: 8.20,
    currency: "USD",
    cardholderName: "Marcus Sterling",
    email: "msterling@fakemail.com",
    ipAddress: "91.242.112.5",
    billingCountry: "GB",
    transactionCountry: "GB",
    paymentGateway: "stripe",
    paymentMethod: "Visa testing 9889",
    merchantCategory: "Automated Micro-SaaS",
    cardId: "CARD-TEST-VELO",
    status: "flagged"
  },
  {
    id: "TX-VELO-3",
    date: "2026-05-30T22:32:15Z", // immediate follow-up card testing spike
    amount: 12.00,
    currency: "USD",
    cardholderName: "Marcus Sterling",
    email: "msterling@fakemail.com",
    ipAddress: "91.242.112.5",
    billingCountry: "GB",
    transactionCountry: "GB",
    paymentGateway: "stripe",
    paymentMethod: "Visa testing 9889",
    merchantCategory: "Cloud Proxy Server",
    cardId: "CARD-TEST-VELO",
    status: "flagged"
  },
  {
    id: "TX-GEOMIP-1",
    date: "2026-05-30T19:15:00Z",
    amount: 140.00,
    currency: "EUR",
    cardholderName: "Alistair Cook",
    email: "alistair.cook@hotmail.co.uk",
    ipAddress: "85.25.12.11",
    billingCountry: "GB",
    transactionCountry: "GB",
    paymentGateway: "worldpay",
    paymentMethod: "Apple Pay Token",
    merchantCategory: "Unfamiliar Merchant Ltd",
    cardId: "CARD-LEAP-9922",
    status: "authorized"
  },
  {
    id: "TX-GEOMIP-2",
    date: "2026-05-30T19:28:00Z", // 13 minutes later, consecutive leap across the globe!
    amount: 890.00,
    currency: "USD",
    cardholderName: "Alistair Cook",
    email: "alistair.cook@hotmail.co.uk",
    ipAddress: "103.111.43.20", // Mapped to another continent
    billingCountry: "GB",
    transactionCountry: "SG", // Singapore (Widely separated cities check)
    paymentGateway: "stripe",
    paymentMethod: "Apple Pay Token",
    merchantCategory: "High Value Electronics",
    cardId: "CARD-LEAP-9922",
    status: "flagged"
  },
  {
    id: "TX-CNP-RISK",
    date: "2026-05-30T16:40:00Z",
    amount: 450.00,
    currency: "USD",
    cardholderName: "Rebecca Vance",
    email: "rvance492@gmail.com",
    ipAddress: "192.145.4.12",
    billingCountry: "US",
    transactionCountry: "US",
    paymentGateway: "stripe",
    paymentMethod: "Digital Wallet Token Provisioning (CNP Mode)",
    merchantCategory: "Luxury Brand Boutiques",
    cardId: "CARD-CNP-8833",
    status: "flagged"
  },
  {
    id: "TX-ALERT-WIRE",
    date: "2026-05-30T15:10:00Z",
    amount: 250000.00, // Custom trigger: Outgoing wire transfer > $200k
    currency: "USD",
    cardholderName: "Consolidated Holding Inc",
    email: "treasury@consolidatedholding.com",
    ipAddress: "128.2.14.99",
    billingCountry: "US",
    transactionCountry: "CH",
    paymentGateway: "worldpay",
    paymentMethod: "Wire Transfer Instruction",
    merchantCategory: "Treasury Operations",
    cardId: "CARD-CORP-WIRE",
    status: "flagged"
  },
  {
    id: "TX-ALERT-SERVICE",
    date: "2026-05-30T12:00:00Z",
    amount: 14500.00, // Custom trigger: Service transaction > $10k
    currency: "EUR",
    cardholderName: "Apex Design Services Ltd",
    email: "accounts@apexdesign.co.uk",
    ipAddress: "194.22.45.163",
    billingCountry: "GB",
    transactionCountry: "GB",
    paymentGateway: "worldpay",
    paymentMethod: "Service Contract Invoice",
    merchantCategory: "Professional Services",
    cardId: "CARD-CORP-SERV",
    status: "flagged"
  }
];

export default function SpreadsheetLoader({ onDataLoaded }: SpreadsheetLoaderProps) {
  const [dragActive, setDragActive] = useState(false);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const parseCSV = (text: string) => {
    try {
      const lines = text.split(/\r?\n/);
      if (lines.length < 2) {
        throw new Error("CSV file has insufficient rows.");
      }

      const headers = lines[0].split(",").map(h => h.trim().replace(/^["']|["']$/g, ""));
      const parsedTransactions: Transaction[] = [];

      for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        
        // Simple comma parser accounting for quotes
        const values: string[] = [];
        let currentVal = "";
        let inQuotes = false;
        
        for (let char of lines[i]) {
          if (char === '"' || char === "'") {
            inQuotes = !inQuotes;
          } else if (char === "," && !inQuotes) {
            values.push(currentVal.trim());
            currentVal = "";
          } else {
            currentVal += char;
          }
        }
        values.push(currentVal.trim());

        const txObj: any = {};
        headers.forEach((header, index) => {
          let val = values[index] || "";
          // Strip enclosing quotes
          val = val.replace(/^["']|["']$/g, "");
          txObj[header] = val;
        });

        // Map column attributes flexibly
        const amount = Number(txObj.amount || txObj.Amount || 0);
        if (isNaN(amount) || amount <= 0) continue;

        parsedTransactions.push({
          id: txObj.id || txObj.transId || txObj.transactionId || `TX-${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
          date: txObj.date || txObj.Date || txObj.timestamp || new Date().toISOString(),
          amount: amount,
          currency: (txObj.currency || txObj.Currency || "USD").toUpperCase(),
          cardholderName: txObj.cardholderName || txObj.CardholderName || txObj.name || txObj.Name || "Unknown Customer",
          email: txObj.email || txObj.Email || txObj.customerEmail || "",
          ipAddress: txObj.ipAddress || txObj.ip || txObj.IpAddress || "127.0.0.1",
          billingCountry: (txObj.billingCountry || txObj.BillingCountry || txObj.country || "US").toUpperCase(),
          transactionCountry: (txObj.transactionCountry || txObj.TransactionCountry || txObj.billingCountry || "US").toUpperCase(),
          paymentGateway: (txObj.paymentGateway || txObj.gateway || "stripe").toLowerCase() === "worldpay" ? "worldpay" : "stripe",
          paymentMethod: txObj.paymentMethod || txObj.cardType || "Credit Card",
          merchantCategory: txObj.merchantCategory || txObj.mcc || "Digital Purchase",
          cardId: txObj.cardId || txObj.card_id || txObj.cardID || txObj.cardNumber || txObj.card_number || undefined,
          status: "pending"
        });
      }

      if (parsedTransactions.length === 0) {
        throw new Error("No valid transactions could be parsed from the CSV rows.");
      }

      onDataLoaded(parsedTransactions);
      setError("");
    } catch (err: any) {
      setError(err.message || "Failed parsing CSV. Please check formatting.");
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      setFileName(file.name);
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          parseCSV(event.target.result as string);
        }
      };
      reader.readAsText(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setFileName(file.name);
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          parseCSV(event.target.result as string);
        }
      };
      reader.readAsText(file);
    }
  };

  const triggerInput = () => {
    fileInputRef.current?.click();
  };

  const loadSamples = () => {
    setFileName("Scotiabank_Stripe_Worldpay_Heavy_Threat_Cases.csv");
    onDataLoaded(SAMPLE_TRANSACTIONS);
    setError("");
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-8 shadow-sm">
      <div className="flex flex-col md:flex-row items-center justify-between gap-6 mb-8">
        <div>
          <h2 className="text-xl font-semibold text-slate-800 tracking-tight flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            Ingest Transaction Data Spreadsheet
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            Accepts CSV uploads with columns for AMOUNT, CURRENCY, CARDHOLDERNAME, EMAIL, IPADDRESS, and COUNTRIES.
          </p>
        </div>

        <button
          onClick={loadSamples}
          id="btn-load-sample"
          className="flex items-center gap-2 px-5 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-medium rounded-xl text-sm transition-all focus:outline-none focus:ring-2 focus:ring-indigo-300"
        >
          <Play className="w-4 h-4 fill-indigo-700" />
          Load High-Threat Security Sample
        </button>
      </div>

      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        className={`relative flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-10 cursor-pointer transition-colors ${
          dragActive
            ? "border-indigo-500 bg-indigo-50/40"
            : "border-slate-200 bg-slate-50/50 hover:bg-slate-50/80"
        }`}
        onClick={triggerInput}
        id="drop-area-transactions"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={handleFileChange}
        />

        <div className="p-4 bg-white rounded-full shadow-sm mb-4 text-slate-600">
          <Upload className="w-6 h-6 text-emerald-600" />
        </div>

        <p className="text-slate-700 font-medium text-center">
          {fileName ? (
            <span className="text-indigo-600 underline font-semibold">{fileName}</span>
          ) : (
            "Drag & Drop your transactions CSV here, or click to browse"
          )}
        </p>
        <p className="text-xs text-slate-400 mt-2">Standard comma-separated value spreadsheet (.csv format)</p>
      </div>

      {error && (
        <div className="mt-4 p-4 bg-rose-50 border border-rose-100 text-rose-700 rounded-xl text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-6 border-t border-slate-100 pt-6">
        <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">Expected CSV Headers</h4>
        <div className="flex flex-wrap gap-2 text-xs font-mono text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">
          <span>id</span> • <span>cardId</span> • <span>date</span> • <span>amount</span> • <span>currency</span> • <span>cardholderName</span> • <span>email</span> • <span>ipAddress</span> • <span>billingCountry</span> • <span>transactionCountry</span> • <span>paymentGateway</span> • <span>paymentMethod</span>
        </div>
      </div>
    </div>
  );
}
