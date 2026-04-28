import { useState, useCallback } from "react";
import {
  PieChart, Pie, Cell,
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  AreaChart, Area,
} from "recharts";

// ── Configuration ────────────────────────────────────────────────────────────
const STORE_KEY = "hendrix_budget_v3";

const defaultData = {
  assumptions: {
    fixedIncome: 90000,
    necessities: 30000,
    loanRepayment: 60000,
    windfall: 1000000,
    phoneCost: 300000,
    investPct: 0.15,
    loanDownPct: 0.25,
    spendPct: 0.20,
    clothesPct: 0.20,
    wfLoanPct: 0.50,
    wfInvPct: 0.20,
    wfEfPct: 0.20,
    wfSpendPct: 0.10,
    loanBalance: 500000,
    receivables: 140000,
  },
  variableLog: [],
};

// ── Theme ────────────────────────────────────────────────────────────────────
const C = {
  bg: "#0B0F1A",
  bgGradient: "linear-gradient(135deg, #0B0F1A 0%, #161B2E 100%)",
  card: "rgba(30, 41, 59, 0.5)",
  cardBorder: "rgba(255, 255, 255, 0.08)",
  gold: "#F59E0B",
  teal: "#10B981",
  blue: "#3B82F6",
  red: "#EF4444",
  purple: "#8B5CF6",
  textPrimary: "#F8FAFC",
  textMuted: "#94A3B8",
};

// ── Persistence ───────────────────────────────────────────────────────────────
function loadData() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? JSON.parse(raw) : defaultData;
  } catch {
    return defaultData;
  }
}

function saveData(d) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(d)); } catch {}
}

// ── UI Components ─────────────────────────────────────────────────────────────
const Card = ({ children, style = {} }) => (
  <div style={{
    background: C.card,
    backdropFilter: "blur(12px)",
    border: `1px solid ${C.cardBorder}`,
    borderRadius: 20,
    padding: 24,
    boxShadow: "0 10px 15px -3px rgba(0,0,0,0.3)",
    ...style,
  }}>{children}</div>
);

const StatBadge = ({ label, value, color }) => (
  <div style={{
    background: "rgba(255,255,255,0.03)",
    padding: 16,
    borderRadius: 16,
    borderLeft: `4px solid ${color}`,
  }}>
    <div style={{ color: C.textMuted, fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>{label}</div>
    <div style={{ color: C.textPrimary, fontSize: 20, fontWeight: 800, fontFamily: "monospace" }}>{value}</div>
  </div>
);

const InputField = ({ label, ...props }) => (
  <div style={{ marginBottom: 16 }}>
    <label style={{ display: "block", color: C.textMuted, fontSize: 12, marginBottom: 6, fontWeight: 600 }}>{label}</label>
    <input
      {...props}
      style={{
        width: "100%",
        background: "rgba(0,0,0,0.2)",
        border: `1px solid ${C.cardBorder}`,
        borderRadius: 10,
        padding: "12px 16px",
        color: "white",
        fontSize: 14,
        outline: "none",
        boxSizing: "border-box",
      }}
      onFocus={e => (e.target.style.borderColor = C.blue)}
      onBlur={e => (e.target.style.borderColor = C.cardBorder)}
    />
  </div>
);

// ── Windfall Tab ──────────────────────────────────────────────────────────────
function WindfallTab({ A, fmt }) {
  const items = [
    { label: "Loan Down-payment", value: A.windfall * A.wfLoanPct, color: C.blue },
    { label: "Investment",        value: A.windfall * A.wfInvPct,  color: C.teal },
    { label: "Emergency Fund",    value: A.windfall * A.wfEfPct,   color: C.purple },
    { label: "Spending",          value: A.windfall * A.wfSpendPct, color: C.gold },
  ];
  const chartData = items.map(i => ({ name: i.label, value: i.value }));

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <Card>
        <h3 style={{ marginTop: 0, fontSize: 16 }}>
          <span style={{ color: C.gold }}>●</span> Windfall Allocation — {fmt(A.windfall)}
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 24 }}>
          {items.map(i => <StatBadge key={i.label} label={i.label} value={fmt(i.value)} color={i.color} />)}
        </div>
        <div style={{ height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
              <XAxis dataKey="name" tick={{ fill: C.textMuted, fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis hide />
              <Tooltip
                contentStyle={{ background: "#1E293B", border: "none", borderRadius: 8, color: "white" }}
                formatter={v => [fmt(v)]}
              />
              <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                {chartData.map((_, i) => <Cell key={i} fill={items[i].color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}

// ── Loans Tab ─────────────────────────────────────────────────────────────────
function LoansTab({ A, totalVariable, fmt }) {
  const wfLoanContrib = A.windfall * A.wfLoanPct;
  const varLoanContrib = totalVariable * A.loanDownPct;
  const remaining = Math.max(0, A.loanBalance - wfLoanContrib - varLoanContrib);
  const progressPct = Math.min(100, ((A.loanBalance - remaining) / A.loanBalance) * 100);

  const items = [
    { label: "Original Balance",  value: A.loanBalance,  color: C.red    },
    { label: "Windfall Contrib",  value: wfLoanContrib,  color: C.blue   },
    { label: "Variable Contrib",  value: varLoanContrib, color: C.teal   },
    { label: "Remaining Balance", value: remaining,      color: C.gold   },
  ];

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <Card>
        <h3 style={{ marginTop: 0, fontSize: 16 }}>
          <span style={{ color: C.blue }}>●</span> Loan Repayment Tracker
        </h3>
        <div style={{ margin: "16px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
            <span style={{ color: C.textMuted, fontSize: 12 }}>Progress</span>
            <span style={{ color: C.teal, fontWeight: 700, fontSize: 12 }}>{progressPct.toFixed(1)}%</span>
          </div>
          <div style={{ height: 10, borderRadius: 10, background: "rgba(255,255,255,0.1)" }}>
            <div style={{
              height: "100%", borderRadius: 10,
              background: `linear-gradient(90deg, ${C.teal}, ${C.blue})`,
              width: `${progressPct}%`, transition: "width 0.4s",
            }} />
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
          {items.map(i => <StatBadge key={i.label} label={i.label} value={fmt(i.value)} color={i.color} />)}
        </div>
        <div style={{ marginTop: 20, padding: 16, background: "rgba(59,130,246,0.08)", borderRadius: 12, border: `1px solid rgba(59,130,246,0.2)` }}>
          <div style={{ color: C.textMuted, fontSize: 12, marginBottom: 4 }}>Monthly Fixed Repayment</div>
          <div style={{ color: C.blue, fontSize: 22, fontWeight: 800, fontFamily: "monospace" }}>{fmt(A.loanRepayment)}</div>
        </div>
      </Card>

      {A.receivables > 0 && (
        <Card>
          <h3 style={{ marginTop: 0, fontSize: 16 }}><span style={{ color: C.purple }}>●</span> Receivables</h3>
          <StatBadge label="Pending Receivables" value={fmt(A.receivables)} color={C.purple} />
        </Card>
      )}
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [data, setData] = useState(() => loadData());
  const [tab, setTab] = useState("overview");
  const [newEntry, setNewEntry] = useState({
    date: new Date().toISOString().split("T")[0],
    source: "",
    amount: "",
  });

  const update = useCallback((next) => {
    setData(next);
    saveData(next);
  }, []);

  const fmt = n => "₦" + Math.round(n || 0).toLocaleString("en-NG");

  const A = data.assumptions;
  const log = data.variableLog;
  const totalVariable = log.reduce((s, e) => s + e.amount, 0);
  const remainder = A.fixedIncome - A.necessities - A.loanRepayment;

  const varAlloc = [
    { name: "Invest",  value: totalVariable * A.investPct,   fill: C.teal   },
    { name: "Loans",   value: totalVariable * A.loanDownPct, fill: C.blue   },
    { name: "Spend",   value: totalVariable * A.spendPct,    fill: C.gold   },
    { name: "Clothes", value: totalVariable * A.clothesPct,  fill: C.purple },
  ];

  const fixedBreakdown = [
    { name: "Necessities", value: A.necessities,            fill: C.red  },
    { name: "Loan Pmt",    value: A.loanRepayment,          fill: C.blue },
    { name: "Remainder",   value: Math.max(0, remainder),   fill: C.teal },
  ];

  const TABS = ["overview", "variable", "windfall", "loans", "settings"];

  return (
    <div style={{
      background: C.bgGradient,
      minHeight: "100vh",
      fontFamily: "'Inter', system-ui, sans-serif",
      color: C.textPrimary,
      paddingBottom: 80,
    }}>
      {/* Header */}
      <header style={{ padding: "32px 24px 0", maxWidth: 920, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 900, margin: 0, letterSpacing: -1 }}>
            HNDX<span style={{ color: C.gold }}>.BUDGET</span>
          </h1>
          <p style={{ color: C.textMuted, fontSize: 12, marginTop: 4 }}>Financial Control System v3.0</p>
        </div>
        <div style={{ background: "rgba(255,255,255,0.05)", padding: "8px 16px", borderRadius: 12, border: `1px solid ${C.cardBorder}`, textAlign: "right" }}>
          <span style={{ fontSize: 10, color: C.textMuted, display: "block" }}>MONTHLY REMAINDER</span>
          <span style={{ color: remainder >= 0 ? C.teal : C.red, fontWeight: 800, fontFamily: "monospace" }}>{fmt(remainder)}</span>
        </div>
      </header>

      <main style={{ maxWidth: 920, margin: "0 auto", padding: "24px 20px 0" }}>
        {/* Nav pills */}
        <div style={{
          display: "flex", gap: 6, marginBottom: 32, padding: 4,
          background: "rgba(0,0,0,0.2)", borderRadius: 14,
          border: `1px solid ${C.cardBorder}`, overflowX: "auto",
        }}>
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              flex: 1, minWidth: 80,
              padding: "10px 12px", borderRadius: 10, border: "none",
              background: tab === t ? C.gold : "transparent",
              color: tab === t ? C.bg : C.textMuted,
              fontWeight: 700, fontSize: 12, textTransform: "uppercase",
              cursor: "pointer", transition: "all 0.2s",
            }}>{t}</button>
          ))}
        </div>

        {/* ── Overview ── */}
        {tab === "overview" && (
          <div style={{ display: "grid", gap: 20 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 14 }}>
              <StatBadge label="Fixed Income"   value={fmt(A.fixedIncome)} color={C.teal} />
              <StatBadge label="Total Variable" value={fmt(totalVariable)} color={C.gold} />
              <StatBadge label="Loan Balance"   value={fmt(Math.max(0, A.loanBalance - totalVariable * A.loanDownPct - A.windfall * A.wfLoanPct))} color={C.blue} />
              <StatBadge label="Necessities"    value={fmt(A.necessities)} color={C.red} />
            </div>

            <Card>
              <h3 style={{ marginTop: 0, fontSize: 15 }}><span style={{ color: C.gold }}>●</span> Fixed Income Breakdown</h3>
              <div style={{ height: 200 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fixedBreakdown} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                    <XAxis dataKey="name" tick={{ fill: C.textMuted, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis hide />
                    <Tooltip
                      contentStyle={{ background: "#1E293B", border: "none", borderRadius: 8, color: "white" }}
                      formatter={v => [fmt(v)]}
                    />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                      {fixedBreakdown.map((d, i) => <Cell key={i} fill={d.fill} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <h3 style={{ marginTop: 0, fontSize: 15 }}><span style={{ color: C.gold }}>●</span> Variable Allocation Logic</h3>
              {totalVariable === 0 ? (
                <p style={{ color: C.textMuted, textAlign: "center", padding: "40px 0", margin: 0 }}>
                  Log variable income to see allocation.
                </p>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", alignItems: "center", gap: 20 }}>
                  <div style={{ height: 220 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={varAlloc} innerRadius={55} outerRadius={80} paddingAngle={4} dataKey="value">
                          {varAlloc.map((d, i) => <Cell key={i} fill={d.fill} />)}
                        </Pie>
                        <Tooltip
                          contentStyle={{ background: "#1E293B", border: "none", borderRadius: 8, color: "white" }}
                          formatter={v => [fmt(v)]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div style={{ display: "grid", gap: 10 }}>
                    {varAlloc.map(d => (
                      <div key={d.name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <div style={{ width: 10, height: 10, borderRadius: "50%", background: d.fill }} />
                          <span style={{ color: C.textMuted, fontSize: 12 }}>{d.name}</span>
                        </div>
                        <span style={{ color: C.textPrimary, fontFamily: "monospace", fontSize: 12, fontWeight: 700 }}>{fmt(d.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </div>
        )}

        {/* ── Variable Income ── */}
        {tab === "variable" && (
          <div style={{ display: "grid", gap: 20 }}>
            <Card>
              <h3 style={{ marginTop: 0, fontSize: 15 }}>Log Variable Income</h3>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <InputField label="Date" type="date" value={newEntry.date}
                  onChange={e => setNewEntry({ ...newEntry, date: e.target.value })} />
                <InputField label="Source" placeholder="e.g. Upwork Payment" value={newEntry.source}
                  onChange={e => setNewEntry({ ...newEntry, source: e.target.value })} />
              </div>
              <InputField label="Amount (₦)" type="number" placeholder="0" value={newEntry.amount}
                onChange={e => setNewEntry({ ...newEntry, amount: e.target.value })} />
              <button
                disabled={!newEntry.source || !newEntry.amount}
                onClick={() => {
                  if (!newEntry.source || !newEntry.amount) return;
                  update({
                    ...data,
                    variableLog: [...log, { ...newEntry, amount: parseFloat(newEntry.amount), id: Date.now() }],
                  });
                  setNewEntry({ date: new Date().toISOString().split("T")[0], source: "", amount: "" });
                }}
                style={{
                  width: "100%", background: C.teal, color: C.bg,
                  border: "none", padding: 14, borderRadius: 12,
                  fontWeight: 800, cursor: "pointer", fontSize: 14,
                  opacity: (!newEntry.source || !newEntry.amount) ? 0.5 : 1,
                }}
              >Confirm Entry</button>
            </Card>

            {log.length > 0 && (
              <Card>
                <h3 style={{ marginTop: 0, fontSize: 15 }}>Income History</h3>
                <div style={{ height: 180, marginBottom: 20 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={log.map((e, i) => ({
                      name: e.source,
                      cumulative: log.slice(0, i + 1).reduce((s, x) => s + x.amount, 0),
                    }))}>
                      <defs>
                        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%"  stopColor={C.teal} stopOpacity={0.3} />
                          <stop offset="95%" stopColor={C.teal} stopOpacity={0}   />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="name" tick={{ fill: C.textMuted, fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis hide />
                      <Tooltip
                        contentStyle={{ background: "#1E293B", border: "none", borderRadius: 8, color: "white" }}
                        formatter={v => [fmt(v)]}
                      />
                      <Area type="monotone" dataKey="cumulative" stroke={C.teal} fill="url(#areaGrad)"
                        strokeWidth={2} dot={{ fill: C.teal, r: 4 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <div style={{ display: "grid", gap: 10 }}>
                  {[...log].reverse().map(entry => (
                    <div key={entry.id} style={{
                      background: "rgba(255,255,255,0.02)",
                      border: `1px solid ${C.cardBorder}`,
                      borderRadius: 14, padding: "14px 18px",
                      display: "flex", justifyContent: "space-between", alignItems: "center",
                    }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>{entry.source}</div>
                        <div style={{ color: C.textMuted, fontSize: 11, marginTop: 2 }}>{entry.date}</div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ color: C.teal, fontWeight: 800, fontFamily: "monospace", fontSize: 15 }}>{fmt(entry.amount)}</div>
                        <button
                          onClick={() => update({ ...data, variableLog: log.filter(x => x.id !== entry.id) })}
                          style={{ background: "transparent", border: "none", color: C.red, fontSize: 10, cursor: "pointer", fontWeight: 700, marginTop: 4, padding: 0 }}
                        >DELETE</button>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid ${C.cardBorder}`, display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: C.textMuted }}>Total</span>
                  <span style={{ color: C.gold, fontWeight: 800, fontFamily: "monospace", fontSize: 16 }}>{fmt(totalVariable)}</span>
                </div>
              </Card>
            )}

            {log.length === 0 && (
              <div style={{ textAlign: "center", padding: 40, color: C.textMuted }}>
                No entries yet. Log your first income above.
              </div>
            )}
          </div>
        )}

        {/* ── Windfall ── */}
        {tab === "windfall" && <WindfallTab A={A} fmt={fmt} />}

        {/* ── Loans ── */}
        {tab === "loans" && <LoansTab A={A} totalVariable={totalVariable} fmt={fmt} />}

        {/* ── Settings ── */}
        {tab === "settings" && (
          <Card>
            <h3 style={{ marginTop: 0 }}>Global Assumptions</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 8 }}>
              {Object.keys(A).map(key => (
                <InputField
                  key={key}
                  label={key.replace(/([A-Z])/g, " $1").toUpperCase()}
                  type="number"
                  value={A[key]}
                  onChange={e => update({ ...data, assumptions: { ...A, [key]: parseFloat(e.target.value) || 0 } })}
                />
              ))}
            </div>
          </Card>
        )}
      </main>
    </div>
  );
}
