"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Home,
  BarChart2,
  Target,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Coffee,
  ShoppingBag,
  Utensils,
  X,
  Zap,
  PlusCircle,
  Loader2,
  CalendarDays,
  Clock,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type TransactionType = "expense" | "income";
type FilterMode      = "current_month" | "all_time";

interface Transaction {
  id: number;
  icon: React.ElementType;
  iconColor: string;
  iconBg: string;
  title: string;
  category: string;
  amount: number;
  type: TransactionType;
  time: string;
  isoDate?: string; // ISO string for month filtering; undefined = treat as current month
}

interface ParsedExpense {
  amount: number;
  currency: string;
  category: string;
  payment_mode: string;
  transaction_type: "Debit" | "Credit";
  description: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function resolveIcon(category: string): {
  icon: React.ElementType;
  iconColor: string;
  iconBg: string;
} {
  const c = (category ?? "").toLowerCase();

  if (
    c.includes("food") ||
    c.includes("drink") ||
    c.includes("restaurant") ||
    c.includes("swiggy") ||
    c.includes("zomato")
  )
    return { icon: Utensils, iconColor: "#BF5AF2", iconBg: "rgba(191,90,242,0.12)" };
  if (c.includes("coffee"))
    return { icon: Coffee, iconColor: "#FF9F0A", iconBg: "rgba(255,159,10,0.12)" };
  if (
    c.includes("shopping") ||
    c.includes("clothes") ||
    c.includes("amazon") ||
    c.includes("flipkart")
  )
    return { icon: ShoppingBag, iconColor: "#34C759", iconBg: "rgba(52,199,89,0.12)" };
  if (c.includes("income") || c.includes("salary") || c.includes("freelance"))
    return { icon: TrendingUp, iconColor: "#34C759", iconBg: "rgba(52,199,89,0.12)" };
  if (c.includes("housing") || c.includes("rent"))
    return { icon: Home, iconColor: "#0066CC", iconBg: "rgba(0,102,204,0.12)" };

  return { icon: Zap, iconColor: "#FF9F0A", iconBg: "rgba(255,159,10,0.12)" };
}

function formatTime(): string {
  return new Date().toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function currentMonthLabel(): string {
  return new Date().toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

// ─── Seed Data ────────────────────────────────────────────────────────────────

const NOW_ISO = new Date().toISOString(); // seed entries belong to current month

const SEED_TRANSACTIONS: Transaction[] = [
  {
    id: 1,
    icon: Coffee,
    iconColor: "#FF9F0A",
    iconBg: "rgba(255,159,10,0.12)",
    title: "Blue Tokai Coffee",
    category: "Food & Drinks",
    amount: -280,
    type: "expense",
    time: "9:42 AM",
    isoDate: NOW_ISO,
  },
  {
    id: 2,
    icon: Home,
    iconColor: "#0066CC",
    iconBg: "rgba(0,102,204,0.12)",
    title: "Monthly Rent",
    category: "Housing",
    amount: -18000,
    type: "expense",
    time: "Yesterday",
    isoDate: NOW_ISO,
  },
  {
    id: 3,
    icon: ShoppingBag,
    iconColor: "#34C759",
    iconBg: "rgba(52,199,89,0.12)",
    title: "Freelance Payout",
    category: "Income",
    amount: 45000,
    type: "income",
    time: "Jun 1",
    isoDate: NOW_ISO,
  },
];

let nextId = 200;

// ─── Sidebar Nav Item ─────────────────────────────────────────────────────────

function NavItem({
  icon: Icon,
  label,
  active = false,
}: {
  icon: React.ElementType;
  label: string;
  active?: boolean;
}) {
  return (
    <li>
      <button
        className={`group w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-all duration-150 ${
          active
            ? "bg-[#2C2C2E] text-white"
            : "text-[#86868B] hover:text-white hover:bg-[#232325]"
        }`}
      >
        <span
          className={`flex-shrink-0 transition-colors duration-150 ${
            active ? "text-[#0066CC]" : "group-hover:text-[#AEAEB2]"
          }`}
        >
          <Icon size={16} strokeWidth={active ? 2.3 : 1.9} />
        </span>
        <span>{label}</span>
        {active && (
          <span className="ml-auto w-[6px] h-[6px] rounded-full bg-[#0066CC] shadow-[0_0_6px_2px_rgba(0,102,204,0.5)]" />
        )}
      </button>
    </li>
  );
}

// ─── Stat Pill ────────────────────────────────────────────────────────────────

function StatPill({
  label,
  value,
  color,
  icon: Icon,
}: {
  label: string;
  value: string;
  color: string;
  icon: React.ElementType;
}) {
  return (
    <div className="flex-1 bg-[#2C2C2E] rounded-2xl px-4 py-3.5 flex items-center gap-3">
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
        style={{ background: `${color}18` }}
      >
        <Icon size={14} style={{ color }} strokeWidth={2.2} />
      </div>
      <div>
        <p className="text-[#86868B] text-[11px] font-medium tracking-wide uppercase">
          {label}
        </p>
        <p className="text-white text-[15px] font-semibold tabular-nums leading-tight mt-0.5">
          {value}
        </p>
      </div>
    </div>
  );
}

// ─── Filter Toggle ─────────────────────────────────────────────────────────────

function FilterToggle({
  value,
  onChange,
}: {
  value: FilterMode;
  onChange: (v: FilterMode) => void;
}) {
  const options: { key: FilterMode; label: string; icon: React.ElementType }[] =
    [
      { key: "current_month", label: "This Month", icon: CalendarDays },
      { key: "all_time",      label: "All Time",   icon: Clock },
    ];

  return (
    <div className="flex items-center gap-1 bg-[#2C2C2E] rounded-full p-1">
      {options.map(({ key, label, icon: Icon }) => {
        const active = value === key;
        return (
          <button
            key={key}
            onClick={() => onChange(key)}
            className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium transition-colors duration-150 ${
              active ? "text-white" : "text-[#636366] hover:text-[#AEAEB2]"
            }`}
          >
            {/* Sliding active background pill */}
            {active && (
              <motion.span
                layoutId="filter-pill"
                className="absolute inset-0 rounded-full bg-[#3A3A3C]"
                transition={{ type: "spring", stiffness: 380, damping: 32 }}
              />
            )}
            <Icon size={11} strokeWidth={2.2} className="relative z-10 flex-shrink-0" />
            <span className="relative z-10 whitespace-nowrap">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ─── Skeleton Card ────────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <motion.div
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="flex items-center gap-4 px-4 py-3.5 rounded-2xl bg-[#2C2C2E]"
    >
      <div className="w-10 h-10 rounded-full bg-[#3A3A3C] animate-pulse flex-shrink-0" />
      <div className="flex-1 flex flex-col gap-2">
        <div className="h-[13px] w-[45%] rounded-full bg-[#3A3A3C] animate-pulse" />
        <div className="h-[11px] w-[28%] rounded-full bg-[#2E2E30] animate-pulse" />
      </div>
      <div className="h-[11px] w-[36px] rounded-full bg-[#3A3A3C] animate-pulse hidden sm:block" />
      <div className="w-px h-6 bg-[#3A3A3C] flex-shrink-0 hidden sm:block" />
      <div className="h-[13px] w-[64px] rounded-full bg-[#3A3A3C] animate-pulse" />
    </motion.div>
  );
}

// ─── Transaction Card ─────────────────────────────────────────────────────────

function TransactionCard({ tx, isNew }: { tx: Transaction; isNew: boolean }) {
  const isPositive = tx.amount > 0;
  const formatted  = `${isPositive ? "+" : "−"}₹${Math.abs(tx.amount).toLocaleString("en-IN")}`;

  return (
    <motion.div
      layout
      initial={isNew ? { opacity: 0, y: -20, scale: 0.97 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 20, scale: 0.97, transition: { duration: 0.2 } }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ scale: 1.012, transition: { duration: 0.14 } }}
      className="flex items-center gap-4 px-4 py-3.5 rounded-2xl bg-[#2C2C2E] cursor-default select-none group"
    >
      <div
        className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-transform duration-200 group-hover:scale-105"
        style={{ background: tx.iconBg }}
      >
        <tx.icon size={17} style={{ color: tx.iconColor }} strokeWidth={1.9} />
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-white text-[14px] font-medium leading-snug truncate">
          {tx.title}
        </p>
        <p className="text-[#86868B] text-[12px] mt-[3px]">{tx.category}</p>
      </div>

      <span className="text-[#86868B] text-[12px] flex-shrink-0 hidden sm:block">
        {tx.time}
      </span>

      <div className="w-px h-6 bg-[#3A3A3C] flex-shrink-0 hidden sm:block" />

      <div className="flex items-center gap-1.5 flex-shrink-0 min-w-[90px] justify-end">
        {isPositive ? (
          <TrendingUp size={12} className="text-[#34C759] flex-shrink-0" />
        ) : (
          <TrendingDown size={12} className="text-[#FF3B30] flex-shrink-0" />
        )}
        <span
          className="text-[14px] font-semibold tabular-nums"
          style={{ color: isPositive ? "#34C759" : "#FF3B30" }}
        >
          {formatted}
        </span>
      </div>
    </motion.div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function WealthEnginePage() {
  // ─── State ────────────────────────────────────────────────────────────────
  const [transactions, setTransactions] = useState<Transaction[]>(SEED_TRANSACTIONS);
  const [newIds, setNewIds]             = useState<Set<number>>(new Set());
  const [inputValue, setInputValue]     = useState("");
  const [focused, setFocused]           = useState(false);
  const [isLoading, setIsLoading]       = useState(false);
  const [error, setError]               = useState<string | null>(null);
  const [filterMode, setFilterMode]     = useState<FilterMode>("current_month");

  // ─── Hydrate from DB on mount ──────────────────────────────────────────────
  useEffect(() => {
    async function loadHistory() {
      try {
        const res = await fetch("http://localhost:8000/api/expenses");
        if (!res.ok) {
          console.warn("[WealthEngine] GET /api/expenses failed:", res.status);
          return;
        }

        const body = await res.json();
        const rows: Array<{
          id: number;
          amount: number;
          currency: string;
          category: string;
          payment_mode: string;
          transaction_type: "Debit" | "Credit";
          description: string;
          created_at?: string;
        }> = Array.isArray(body) ? body : (body?.expenses ?? []);

        if (rows.length === 0) return;

        const hydrated: Transaction[] = rows.map((tx) => {
          const isDebit = tx.transaction_type === "Debit";
          const amount: number = isDebit ? -Number(tx.amount) : Number(tx.amount);
          const type: TransactionType = isDebit ? "expense" : "income";
          const { icon, iconColor, iconBg } = resolveIcon(tx.category);

          return {
            id: tx.id,
            icon,
            iconColor,
            iconBg,
            title: tx.description,
            category: tx.category,
            amount,
            type,
            isoDate: tx.created_at,           // ← kept for filtering
            time: tx.created_at
              ? new Date(tx.created_at).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Saved",
          };
        });

        setTransactions(hydrated);
      } catch (err) {
        console.error("[WealthEngine] Could not load expense history:", err);
      }
    }

    loadHistory();
  }, []);

  // ─── Filtered transactions (drives BOTH the list and the totals) ───────────
  const filteredTransactions = useMemo(() => {
    if (filterMode === "all_time") return transactions;

    const now   = new Date();
    const month = now.getMonth();
    const year  = now.getFullYear();

    return transactions.filter((tx) => {
      // Entries without isoDate (e.g. seed data) are treated as current month
      if (!tx.isoDate) return true;
      const d = new Date(tx.isoDate);
      return d.getMonth() === month && d.getFullYear() === year;
    });
  }, [transactions, filterMode]);

  // ─── Dynamic aggregation — runs on filteredTransactions ───────────────────
  const budget = 63000;

  const { totalIncome, totalExpense, netBalance } = useMemo(() => {
    const totalIncome = filteredTransactions
      .filter((tx) => tx.amount > 0)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const totalExpense = filteredTransactions
      .filter((tx) => tx.amount < 0)
      .reduce((sum, tx) => sum + Math.abs(tx.amount), 0);

    return { totalIncome, totalExpense, netBalance: totalIncome - totalExpense };
  }, [filteredTransactions]);

  const remaining = budget - totalExpense;
  const spentPct  = Math.min(100, Math.round((totalExpense / budget) * 100));

  // ─── POST — Parse & log new expense ───────────────────────────────────────
  async function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter" || inputValue.trim() === "" || isLoading) return;

    const text = inputValue.trim();
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("http://localhost:8000/api/parse-expense", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.detail ?? `Server error ${res.status}`);
      }

      const raw = (await res.json()).parsed;

      const isDebit = raw.transaction_type === "Debit";
      const amount: number = isDebit ? -Number(raw.amount) : Number(raw.amount);
      const type: TransactionType = isDebit ? "expense" : "income";
      const { icon, iconColor, iconBg } = resolveIcon(String(raw.category || ""));

      const id = nextId++;
      const newTx: Transaction = {
        id,
        icon,
        iconColor,
        iconBg,
        title:    String(raw.description || "Parsed"),
        category: String(raw.category || "Other"),
        amount,
        type,
        time:    formatTime(),
        isoDate: new Date().toISOString(), // optimistic entries always current month
      };

      setTransactions((prev) => [newTx, ...prev]);
      setNewIds((prev) => new Set(prev).add(id));
      setInputValue("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }

  // ─── JSX ──────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#1D1D1F] text-white flex antialiased">

      {/* ─── Left Sidebar ────────────────────────────────────────────────── */}
      <aside className="w-64 flex-shrink-0 bg-[#18181A] border-r border-[#2C2C2E] flex flex-col px-4 py-8 gap-8 sticky top-0 h-screen">

        <div className="px-3">
          <div className="flex items-center gap-2.5 mb-1">
            <div className="w-7 h-7 rounded-lg bg-[#0066CC] flex items-center justify-center shadow-[0_0_12px_rgba(0,102,204,0.4)]">
              <Sparkles size={14} className="text-white" strokeWidth={2.2} />
            </div>
            <span className="text-[15px] font-bold tracking-tight">AI Wealth Engine</span>
          </div>
          <p className="text-[#86868B] text-[11px] pl-[38px]">Personal Finance OS</p>
        </div>

        <div className="h-px bg-[#2C2C2E]" />

        <nav className="flex-1">
          <p className="text-[#3A3A3C] text-[10px] font-semibold tracking-widest uppercase px-3 mb-2.5">
            Navigate
          </p>
          <ul className="flex flex-col gap-1">
            <NavItem icon={Home}      label="Home"         active />
            <NavItem icon={BarChart2} label="Analytics" />
            <NavItem icon={Target}    label="Wealth Goals" />
          </ul>
        </nav>

        {/* Budget widget — driven by filtered totalExpense */}
        <div className="px-3 py-3 bg-[#2C2C2E] rounded-xl">
          <div className="flex justify-between items-center mb-2">
            <span className="text-[#86868B] text-[11px] font-medium">
              {filterMode === "current_month" ? currentMonthLabel() : "All Time"} Budget
            </span>
            <span className="text-white text-[11px] font-semibold">{spentPct}%</span>
          </div>
          <div className="h-1 bg-[#3A3A3C] rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${spentPct}%` }}
              transition={{ delay: 0.6, duration: 0.8, ease: "easeOut" }}
              className="h-full rounded-full bg-[#FF3B30]"
            />
          </div>
          <p className="text-[#86868B] text-[11px] mt-2">
            ₹{totalExpense.toLocaleString("en-IN")}{" "}
            <span className="text-[#3A3A3C]">/</span>{" "}
            ₹{budget.toLocaleString("en-IN")}
          </p>
        </div>

        <div className="px-3">
          <p className="text-[#3A3A3C] text-[11px] leading-relaxed">
            Phase 1 · MVP Build
            <br />
            <span className="text-[#0066CC]">Gemini 2.5 Flash ✦</span>
          </p>
        </div>
      </aside>

      {/* ─── Main Content ────────────────────────────────────────────────── */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-8 py-14 flex flex-col gap-10">

          {/* Zone 1 — Hero Header */}
          <motion.section
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="text-center"
          >
            <p className="text-[#86868B] text-[11px] font-semibold tracking-[0.2em] uppercase mb-4">
              Net Balance
            </p>
            {/* Key forces re-animation when number changes due to filter switch */}
            <motion.h1
              key={netBalance}
              initial={{ opacity: 0.6, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="text-[80px] font-bold leading-none tracking-tight tabular-nums bg-gradient-to-b from-white to-[#AEAEB2] bg-clip-text text-transparent"
            >
              ₹ {netBalance.toLocaleString("en-IN")}
            </motion.h1>
            <p className="text-[#86868B] text-[13px] mt-4">
              {filterMode === "current_month" ? currentMonthLabel() : "All time"} · Budget remaining:{" "}
              <span
                className="font-semibold"
                style={{ color: remaining >= 0 ? "#34C759" : "#FF3B30" }}
              >
                ₹{remaining.toLocaleString("en-IN")}
              </span>
            </p>
          </motion.section>

          {/* Zone 1b — Stat Pills */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="flex gap-3"
          >
            <StatPill
              label="Income"
              value={`₹ ${totalIncome.toLocaleString("en-IN")}`}
              color="#34C759"
              icon={TrendingUp}
            />
            <StatPill
              label="Expenses"
              value={`₹ ${totalExpense.toLocaleString("en-IN")}`}
              color="#FF3B30"
              icon={TrendingDown}
            />
            <StatPill
              label="Transactions"
              value={`${filteredTransactions.length} logged`}
              color="#0066CC"
              icon={Zap}
            />
          </motion.div>

          {/* Zone 2 — Omni-Input Command Center */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <motion.div
              animate={{
                boxShadow: focused
                  ? "0 0 0 1.5px #0066CC, 0 0 32px 6px rgba(0,102,204,0.18), 0 2px 20px rgba(0,0,0,0.4)"
                  : "0 0 0 1px #3A3A3C, 0 2px 12px rgba(0,0,0,0.3)",
              }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className={`flex items-center gap-3 px-5 py-3.5 rounded-full bg-[#2C2C2E] transition-opacity duration-300 ${
                isLoading ? "opacity-60 cursor-not-allowed" : "opacity-100"
              }`}
            >
              <motion.div
                animate={{
                  opacity: focused || isLoading ? 1 : 0.35,
                  scale:   focused || isLoading ? 1.2 : 1,
                  rotate:  isLoading ? 360 : focused ? 15 : 0,
                }}
                transition={
                  isLoading
                    ? { rotate: { repeat: Infinity, duration: 1, ease: "linear" } }
                    : { duration: 0.25 }
                }
                className="flex-shrink-0"
              >
                {isLoading ? (
                  <Loader2 size={16} className="text-[#0066CC]" strokeWidth={2} />
                ) : (
                  <Sparkles size={16} className="text-[#0066CC]" strokeWidth={2} />
                )}
              </motion.div>

              <input
                type="text"
                value={inputValue}
                onChange={(e) => { setInputValue(e.target.value); setError(null); }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onKeyDown={handleKeyDown}
                disabled={isLoading}
                placeholder={
                  isLoading
                    ? "Gemini is thinking..."
                    : "Log expense or ask Gemini... (e.g., paid 500 for swiggy)"
                }
                className="flex-1 bg-transparent text-white text-[14.5px] placeholder:text-[#86868B] outline-none caret-[#0066CC] min-w-0 disabled:opacity-60 disabled:cursor-not-allowed"
              />

              <AnimatePresence>
                {inputValue.length > 0 && !isLoading && (
                  <motion.button
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.5 }}
                    transition={{ duration: 0.15 }}
                    onClick={() => { setInputValue(""); setError(null); }}
                    className="flex-shrink-0 w-[18px] h-[18px] rounded-full bg-[#636366] flex items-center justify-center hover:bg-[#86868B] transition-colors"
                  >
                    <X size={9} className="text-white" strokeWidth={3} />
                  </motion.button>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {inputValue.length > 0 && !isLoading && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.7 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.7 }}
                    transition={{ duration: 0.18 }}
                    className="flex-shrink-0"
                  >
                    <div className="flex items-center gap-1.5 bg-[#0066CC] rounded-full px-3 py-1 ml-1">
                      <PlusCircle size={11} className="text-white" strokeWidth={2.5} />
                      <span className="text-white text-[12px] font-semibold whitespace-nowrap">
                        Log
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            <div className="flex items-center justify-center gap-1.5 mt-2.5 min-h-[20px]">
              <AnimatePresence mode="wait">
                {error ? (
                  <motion.p
                    key="error"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2 }}
                    className="text-[#FF3B30] text-[12px] font-medium"
                  >
                    ⚠ {error}
                  </motion.p>
                ) : (
                  <motion.p
                    key="hint"
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2 }}
                    className="text-[#86868B] text-[12px]"
                  >
                    Press{" "}
                    <kbd className="px-1.5 py-0.5 rounded-md bg-[#2C2C2E] text-[#86868B] text-[10px] font-mono border border-[#3A3A3C]">
                      ↵ Enter
                    </kbd>{" "}
                    to log · AI auto-parses amount &amp; category
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </motion.section>

          {/* Zone 3 — Transaction Stream */}
          <motion.section
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.35, duration: 0.5 }}
            className="flex flex-col gap-4"
          >
            {/* Stream header + Filter Toggle */}
            <div className="flex items-center justify-between px-0.5">
              <div>
                <p className="text-white text-[17px] font-semibold">Transaction Stream</p>
                <p className="text-[#86868B] text-[12px] mt-0.5">Real-time activity</p>
              </div>

              <div className="flex items-center gap-3">
                {/* ── Filter Toggle ── */}
                <FilterToggle value={filterMode} onChange={setFilterMode} />

                {/* ── Entry count badge ── */}
                <motion.span
                  key={filteredTransactions.length}
                  initial={{ scale: 1.3, opacity: 0.5 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.25 }}
                  className="text-[#86868B] text-[13px] bg-[#2C2C2E] px-3 py-1 rounded-full"
                >
                  {filteredTransactions.length} entries
                </motion.span>
              </div>
            </div>

            <motion.div layout className="flex flex-col gap-2">
              {/* Skeleton — only during active API call */}
              <AnimatePresence>
                {isLoading && <SkeletonCard key="skeleton" />}
              </AnimatePresence>

              {/* Filtered transaction cards */}
              <AnimatePresence initial={false}>
                {filteredTransactions.map((tx) => (
                  <TransactionCard key={tx.id} tx={tx} isNew={newIds.has(tx.id)} />
                ))}
              </AnimatePresence>
            </motion.div>

            {/* Empty state — shown when filter yields nothing */}
            <AnimatePresence>
              {filteredTransactions.length === 0 && !isLoading && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-center py-16 text-[#3A3A3C]"
                >
                  <Sparkles size={32} className="mx-auto mb-3 opacity-40" />
                  <p className="text-[14px]">
                    {filterMode === "current_month"
                      ? "No transactions this month."
                      : "No transactions yet."}
                  </p>
                  <p className="text-[12px] mt-1">Start logging above.</p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>

        </div>
      </main>
    </div>
  );
}