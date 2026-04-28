import { useState, useCallback, useMemo } from "react";
import {
  PieChart, Pie, Cell,
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line,
} from "recharts";

// ── Storage ───────────────────────────────────────────────────────────────────
const STORE_KEY = "hendrix_budget_v4";
const LOW_INCOME_THRESHOLD = 150000;
const LOW_INCOME_CLOTHES_CAP = 10000;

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

function loadData() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || defaultData; }
  catch { return defaultData; }
}
function saveData(d) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(d)); } catch {}
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt  = n => "₦" + Math.round(n || 0).toLocaleString("en-NG");
const pct  = n => ((n || 0) * 100).toFixed(0) + "%";

function clothesAmt(total, clothesPct) {
  const raw = total * clothesPct;
  return total > 0 && total < LOW_INCOME_THRESHOLD ? Math.min(raw, LOW_INCOME_CLOTHES_CAP) : raw;
}

// ── Theme ─────────────────────────────────────────────────────────────────────
const C = {
  bg:          "#080C14",
  card:        "#0F1623",
  border:      "#1E2D45",
  gold:        "#F0B429",
  teal:        "#2DD4BF",
  blue:        "#3B82F6",
  red:         "#F87171",
  green:       "#34D399",
  purple:      "#A78BFA",
  orange:      "#F97316",
  text:        "#E2E8F0",
  muted:       "#64748B",
  dim:         "#334155",
};

// ── UI Primitives ─────────────────────────────────────────────────────────────
const Card = ({ children, style = {} }) => (
  <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 16, padding: "20px 24px", ...style }}>
    {children}
  </div>
);

const SectionTitle = ({ children, accent = C.gold }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
    <div style={{ width: 3, height: 18, background: accent, borderRadius: 2 }} />
    <span style={{ color: C.text, fontSize: 13, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase" }}>{children}</span>
  </div>
);

const StatBadge = ({ label, value, color, sub }) => (
  <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 18px", borderLeft: `3px solid ${color}` }}>
    <div style={{ color: C.muted, fontSize: 10, letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 5 }}>{label}</div>
    <div style={{ color, fontSize: 20, fontWeight: 800, fontFamily: "monospace" }}>{value}</div>
    {sub && <div style={{ color: C.muted, fontSize: 11, marginTop: 3 }}>{sub}</div>}
  </div>
);

const ProgressBar = ({ value, max, color = C.gold, label }) => {
  const p = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div>
      {label && (
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
          <span style={{ color: C.muted, fontSize: 12 }}>{label}</span>
          <span style={{ color, fontSize: 12, fontFamily: "monospace" }}>{p}%</span>
        </div>
      )}
      <div style={{ height: 6, background: C.border, borderRadius: 99 }}>
        <div style={{ width: p + "%", height: "100%", background: color, borderRadius: 99, transition: "width 0.5s ease" }} />
      </div>
    </div>
  );
};

// Inline editable number field
const InlineNum = ({ value, onChange, prefix = "₦", isPct }) => {
  const [editing, setEditing] = useState(false);
  const [raw, setRaw] = useState("");
  const display = isPct ? pct(value) : fmt(value);

  if (editing) {
    return (
      <input
        autoFocus
        type="number"
        defaultValue={value}
        onChange={e => setRaw(e.target.value)}
        onBlur={() => { onChange(parseFloat(raw) || value); setEditing(false); }}
        onKeyDown={e => { if (e.key === "Enter") { onChange(parseFloat(raw) || value); setEditing(false); } if (e.key === "Escape") setEditing(false); }}
        style={{
          background: "rgba(0,0,0,0.4)", border: `1px solid ${C.gold}`,
          borderRadius: 6, padding: "4px 8px", color: C.gold,
          fontFamily: "monospace", fontSize: 13, fontWeight: 700,
          width: 100, outline: "none",
        }}
      />
    );
  }
  return (
    <span
      onClick={() => { setRaw(String(value)); setEditing(true); }}
      title="Click to edit"
      style={{ color: C.text, fontFamily: "monospace", fontSize: 13, fontWeight: 700, cursor: "pointer", borderBottom: `1px dashed ${C.dim}`, paddingBottom: 1 }}
    >{display}</span>
  );
};

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: "10px 14px" }}>
      <div style={{ color: payload[0].payload?.color || C.gold, fontWeight: 700, fontSize: 12 }}>{payload[0].name}</div>
      <div style={{ color: C.text, fontFamily: "monospace", fontSize: 14 }}>{fmt(payload[0].value)}</div>
    </div>
  );
};

// ── Overview Tab ──────────────────────────────────────────────────────────────
function Overview({ A, log, onUpdateA }) {
  const totalVariable = log.reduce((s, e) => s + e.amount, 0);
  const varInv     = totalVariable * A.investPct;
  const varLoan    = totalVariable * A.loanDownPct;
  const varSpendH  = totalVariable * A.spendPct;
  const varSpendGF = totalVariable * A.spendPct;
  const varClothes = clothesAmt(totalVariable, A.clothesPct);
  const allocatable = A.windfall - A.phoneCost;
  const wfLoan     = allocatable * A.wfLoanPct;
  const loanPaid   = wfLoan + varLoan;
  const remaining  = Math.max(0, A.loanBalance - loanPaid);
  const monthsLeft = remaining > 0 ? Math.ceil(remaining / A.loanRepayment) : 0;
  const fixedRem   = A.fixedIncome - A.necessities - A.loanRepayment;

  const fixedPie = [
    { name: "Necessities",    value: A.necessities,    color: C.red  },
    { name: "Loan Repayment", value: A.loanRepayment,  color: C.blue },
  ];
  const varPie = [
    { name: "Investment",   value: varInv,     color: C.teal   },
    { name: "Loan Paydown", value: varLoan,    color: C.blue   },
    { name: "Hendrix",      value: varSpendH,  color: C.gold   },
    { name: "GF",           value: varSpendGF, color: C.purple },
    { name: "Clothes",      value: varClothes, color: C.orange },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {/* Alert banner */}
      {fixedRem <= 0 && (
        <div style={{ background: `${C.red}18`, border: `1px solid ${C.red}44`, borderRadius: 12, padding: "12px 16px", display: "flex", gap: 10, alignItems: "flex-start" }}>
          <span style={{ fontSize: 18 }}>⚠️</span>
          <div>
            <div style={{ color: C.red, fontWeight: 700, fontSize: 12, letterSpacing: 0.5 }}>FIXED INCOME FULLY COMMITTED</div>
            <div style={{ color: C.muted, fontSize: 11, marginTop: 2 }}>Fixed income covers necessities + loans only. Everything else depends on variable income.</div>
          </div>
        </div>
      )}

      {/* Stat grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <StatBadge label="Fixed Income"    value={fmt(A.fixedIncome)} color={C.gold}  sub="Monthly guaranteed" />
        <StatBadge label="Fixed Remainder" value={fmt(fixedRem)} color={fixedRem <= 0 ? C.red : C.green} sub="After necessities + loans" />
        <StatBadge label="Variable Logged" value={fmt(totalVariable)} color={C.teal}  sub={`${log.length} entries`} />
        <StatBadge label="Loan Balance"    value={fmt(remaining)} color={C.blue} sub={monthsLeft > 0 ? `~${monthsLeft} months left` : "Cleared!"} />
      </div>

      {/* Fixed income split */}
      <Card>
        <SectionTitle accent={C.red}>Fixed Income Allocation</SectionTitle>
        <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <div style={{ flexShrink: 0, width: 130, height: 130 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={fixedPie} dataKey="value" innerRadius={38} outerRadius={60} paddingAngle={3}>
                  {fixedPie.map((d, i) => <Cell key={i} fill={d.color} />)}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div style={{ flex: 1 }}>
            {fixedPie.map((d, i) => (
              <div key={i} style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <span style={{ color: d.color, fontSize: 12, fontWeight: 600 }}>● {d.name}</span>
                  <span style={{ fontFamily: "monospace", fontSize: 12 }}>{fmt(d.value)}</span>
                </div>
                <ProgressBar value={d.value} max={A.fixedIncome} color={d.color} />
              </div>
            ))}
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.border}` }}>
              <span style={{ color: C.muted, fontSize: 12 }}>Total committed</span>
              <span style={{ fontFamily: "monospace", color: C.red, fontWeight: 700, fontSize: 12 }}>
                {fmt(A.necessities + A.loanRepayment)} / {fmt(A.fixedIncome)}
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* Variable split */}
      {totalVariable > 0 ? (
        <Card>
          <SectionTitle accent={C.teal}>Variable Income Split</SectionTitle>
          <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
            <div style={{ flexShrink: 0, width: 130, height: 130 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={varPie} dataKey="value" innerRadius={38} outerRadius={60} paddingAngle={3}>
                    {varPie.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div style={{ flex: 1 }}>
              {varPie.map((d, i) => (
                <div key={i} style={{ marginBottom: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                    <span style={{ color: d.color, fontSize: 11, fontWeight: 600 }}>● {d.name}</span>
                    <span style={{ fontFamily: "monospace", fontSize: 11 }}>{fmt(d.value)}</span>
                  </div>
                  <ProgressBar value={d.value} max={totalVariable} color={d.color} />
                </div>
              ))}
            </div>
          </div>
        </Card>
      ) : (
        <Card style={{ textAlign: "center", padding: 28 }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>💸</div>
          <div style={{ color: C.muted, fontSize: 13 }}>No variable income logged yet.</div>
        </Card>
      )}

      {/* Loan progress */}
      <Card>
        <SectionTitle accent={C.blue}>Loan Paydown Progress</SectionTitle>
        <div style={{ marginBottom: 14 }}>
          <ProgressBar
            value={A.loanBalance - remaining}
            max={A.loanBalance}
            color={C.blue}
            label={`Paid: ${fmt(A.loanBalance - remaining)} of ${fmt(A.loanBalance)}`}
          />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
          {[
            { label: "Remaining",  value: fmt(remaining),         color: C.red   },
            { label: "Monthly Pmt",value: fmt(A.loanRepayment),   color: C.blue  },
            { label: "Months Left",value: monthsLeft + " mo",     color: monthsLeft <= 6 ? C.green : C.gold },
          ].map((s, i) => (
            <div key={i} style={{ textAlign: "center", padding: "8px 0" }}>
              <div style={{ color: s.color, fontFamily: "monospace", fontWeight: 800, fontSize: 15 }}>{s.value}</div>
              <div style={{ color: C.muted, fontSize: 10, marginTop: 3, textTransform: "uppercase", letterSpacing: 0.5 }}>{s.label}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

// ── Variable Income Tab ───────────────────────────────────────────────────────
function VariableTab({ A, log, onAdd, onRemove }) {
  const [entry, setEntry] = useState({ date: new Date().toISOString().split("T")[0], source: "", amount: "" });
  const totalVariable = log.reduce((s, e) => s + e.amount, 0);
  const isLow = totalVariable > 0 && totalVariable < LOW_INCOME_THRESHOLD;

  const splitRules = [
    { label: "Investment",   pct: A.investPct,   color: C.teal   },
    { label: "Loan Paydown", pct: A.loanDownPct, color: C.blue   },
    { label: "Hendrix Spend",pct: A.spendPct,    color: C.gold   },
    { label: "GF Spend",     pct: A.spendPct,    color: C.purple },
    { label: "Clothes",      pct: A.clothesPct,  color: C.orange, capped: isLow },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {isLow && (
        <div style={{ background: `${C.gold}18`, border: `1px solid ${C.gold}44`, borderRadius: 10, padding: "10px 14px" }}>
          <div style={{ color: C.gold, fontWeight: 700, fontSize: 12 }}>⚠️ LOW INCOME MONTH — CLOTHES CAPPED AT ₦10,000</div>
        </div>
      )}

      {/* Log entry */}
      <Card>
        <SectionTitle accent={C.teal}>Log Variable Income</SectionTitle>
        <div style={{ display: "grid", gap: 10 }}>
          <input type="date" value={entry.date}
            onChange={e => setEntry({ ...entry, date: e.target.value })}
            style={inputStyle}
          />
          <input placeholder="Source (e.g. Freelance — Client A)" value={entry.source}
            onChange={e => setEntry({ ...entry, source: e.target.value })}
            style={inputStyle}
          />
          <input type="number" placeholder="Amount (₦)" value={entry.amount}
            onChange={e => setEntry({ ...entry, amount: e.target.value })}
            onKeyDown={e => { if (e.key === "Enter" && entry.source && entry.amount) { onAdd(entry); setEntry(p => ({ ...p, source: "", amount: "" })); } }}
            style={inputStyle}
          />
          <button
            disabled={!entry.source || !entry.amount}
            onClick={() => { onAdd(entry); setEntry(p => ({ ...p, source: "", amount: "" })); }}
            style={{ background: C.teal, color: C.bg, border: "none", borderRadius: 8, padding: 12, fontWeight: 800, fontSize: 13, cursor: "pointer", opacity: (!entry.source || !entry.amount) ? 0.4 : 1 }}
          >+ ADD ENTRY</button>
        </div>
      </Card>

      {/* Split rules */}
      <Card>
        <SectionTitle accent={C.gold}>Auto-Split Rules</SectionTitle>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {splitRules.map((r, i) => (
            <div key={i} style={{ background: C.bg, borderRadius: 8, padding: "10px 12px", border: `1px solid ${r.capped ? C.orange + "44" : C.border}` }}>
              <div style={{ color: r.color, fontSize: 11, fontWeight: 700 }}>{r.label}</div>
              <div style={{ color: C.text, fontFamily: "monospace", fontWeight: 800, fontSize: 18, marginTop: 2 }}>{pct(r.pct)}</div>
              {r.capped && <div style={{ color: C.gold, fontSize: 10, marginTop: 2 }}>⚠️ Capped ₦10k</div>}
            </div>
          ))}
        </div>
        <div style={{ color: C.muted, fontSize: 11, marginTop: 10, fontStyle: "italic" }}>Edit percentages in Settings.</div>
      </Card>

      {/* Log list */}
      {log.length > 0 && (
        <Card>
          <SectionTitle accent={C.purple}>Income Log</SectionTitle>
          {log.map(e => {
            const splits = [
              { label: "Investment",   val: e.amount * A.investPct,                  color: C.teal   },
              { label: "Loan Paydown", val: e.amount * A.loanDownPct,                color: C.blue   },
              { label: "Hendrix",      val: e.amount * A.spendPct,                   color: C.gold   },
              { label: "GF",           val: e.amount * A.spendPct,                   color: C.purple },
              { label: "Clothes",      val: clothesAmt(e.amount, A.clothesPct),      color: C.orange },
            ];
            return (
              <div key={e.id} style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, padding: "12px 14px", marginBottom: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{e.source}</div>
                    <div style={{ color: C.muted, fontSize: 11, marginTop: 2 }}>{e.date}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ color: C.teal, fontFamily: "monospace", fontWeight: 800, fontSize: 15 }}>{fmt(e.amount)}</span>
                    <button onClick={() => onRemove(e.id)} style={{ background: `${C.red}22`, color: C.red, border: "none", borderRadius: 6, padding: "4px 8px", fontSize: 11, cursor: "pointer", fontWeight: 700 }}>✕</button>
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5, marginTop: 10 }}>
                  {splits.map((s, j) => (
                    <div key={j} style={{ background: C.card, borderRadius: 6, padding: "5px 8px" }}>
                      <div style={{ color: s.color, fontSize: 10, fontWeight: 600 }}>{s.label}</div>
                      <div style={{ fontFamily: "monospace", fontSize: 12, marginTop: 1 }}>{fmt(s.val)}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          {/* Totals */}
          <div style={{ background: `${C.gold}15`, border: `1px solid ${C.gold}44`, borderRadius: 10, padding: "14px 16px", marginTop: 4 }}>
            <div style={{ color: C.gold, fontSize: 11, fontWeight: 700, marginBottom: 8, letterSpacing: 0.5 }}>TOTALS</div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
              <span style={{ color: C.muted, fontSize: 12 }}>Total Received</span>
              <span style={{ color: C.gold, fontFamily: "monospace", fontWeight: 800 }}>{fmt(totalVariable)}</span>
            </div>
            {[
              { label: "→ Investment",   val: totalVariable * A.investPct,                     color: C.teal   },
              { label: "→ Loan Paydown", val: totalVariable * A.loanDownPct,                   color: C.blue   },
              { label: "→ Hendrix",      val: totalVariable * A.spendPct,                      color: C.gold   },
              { label: "→ GF",           val: totalVariable * A.spendPct,                      color: C.purple },
              { label: "→ Clothes",      val: clothesAmt(totalVariable, A.clothesPct),         color: C.orange },
            ].map((s, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
                <span style={{ color: s.color, fontSize: 12 }}>{s.label}</span>
                <span style={{ fontFamily: "monospace", fontSize: 12 }}>{fmt(s.val)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

// ── Windfall Tab ──────────────────────────────────────────────────────────────
function WindfallTab({ A }) {
  const allocatable = A.windfall - A.phoneCost;
  const wfLoan  = allocatable * A.wfLoanPct;
  const wfInv   = allocatable * A.wfInvPct;
  const wfEF    = allocatable * A.wfEfPct;
  const wfSpend = allocatable * A.wfSpendPct;

  const barData = [
    { name: "Phone",          value: A.phoneCost,    color: C.red    },
    { name: "Loan Paydown",   value: wfLoan,         color: C.blue   },
    { name: "Investment",     value: wfInv,          color: C.teal   },
    { name: "Emergency Fund", value: wfEF,           color: C.green  },
    { name: "Spend",          value: wfSpend,        color: C.gold   },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Card>
        <SectionTitle accent={C.gold}>Windfall Plan — {fmt(A.windfall)}</SectionTitle>
        <div style={{ background: `${C.red}18`, border: `1px solid ${C.red}44`, borderRadius: 10, padding: "10px 14px", marginBottom: 16 }}>
          <div style={{ color: C.red, fontWeight: 700, fontSize: 12 }}>⚠️ Phone cost is {((A.phoneCost / A.windfall) * 100).toFixed(0)}% of windfall on a depreciating asset while carrying loan debt.</div>
        </div>
        {[
          { label: "Windfall In",    value: A.windfall,    color: C.green, bold: true },
          { label: "Less: Phone",    value: -A.phoneCost,  color: C.red               },
          { label: "Allocatable",    value: allocatable,   color: C.gold,  bold: true },
        ].map((row, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: i < 2 ? `1px solid ${C.border}` : "none" }}>
            <span style={{ color: row.bold ? row.color : C.muted, fontSize: 13, fontWeight: row.bold ? 700 : 400 }}>{row.label}</span>
            <span style={{ color: row.color, fontFamily: "monospace", fontWeight: row.bold ? 800 : 600, fontSize: row.bold ? 17 : 14 }}>
              {row.value < 0 ? "-" : ""}{fmt(Math.abs(row.value))}
            </span>
          </div>
        ))}
      </Card>

      <Card>
        <SectionTitle accent={C.teal}>Allocation Breakdown</SectionTitle>
        <div style={{ height: 180, marginBottom: 16 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} layout="vertical" barSize={12}>
              <XAxis type="number" tick={{ fill: C.muted, fontSize: 9 }} tickFormatter={v => "₦" + (v / 1000).toFixed(0) + "k"} />
              <YAxis type="category" dataKey="name" tick={{ fill: C.muted, fontSize: 10 }} width={100} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                {barData.map((d, i) => <Cell key={i} fill={d.color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        {barData.map((d, i) => (
          <div key={i} style={{ marginBottom: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
              <span style={{ color: d.color, fontSize: 12 }}>● {d.name}</span>
              <span style={{ fontFamily: "monospace", fontSize: 12 }}>{fmt(d.value)}</span>
            </div>
            <ProgressBar value={d.value} max={A.windfall} color={d.color} />
          </div>
        ))}
      </Card>

      {A.receivables > 0 && (
        <Card style={{ background: `${C.muted}10`, border: `1px dashed ${C.border}` }}>
          <SectionTitle accent={C.muted}>Receivables — Don't Count On It</SectionTitle>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ color: C.muted, fontSize: 12 }}>Outstanding (rough estimate)</span>
            <span style={{ color: C.muted, fontFamily: "monospace", fontWeight: 700, fontSize: 16 }}>{fmt(A.receivables)}</span>
          </div>
          <div style={{ color: C.muted, fontSize: 11, marginTop: 8, fontStyle: "italic" }}>Log as variable income when received.</div>
        </Card>
      )}
    </div>
  );
}

// ── Loans Tab ─────────────────────────────────────────────────────────────────
function LoansTab({ A, log }) {
  const totalVariable = log.reduce((s, e) => s + e.amount, 0);
  const allocatable = A.windfall - A.phoneCost;
  const wfLoan      = allocatable * A.wfLoanPct;
  const varLoan     = totalVariable * A.loanDownPct;
  const remaining   = Math.max(0, A.loanBalance - wfLoan - varLoan);
  const monthsLeft  = remaining > 0 ? Math.ceil(remaining / A.loanRepayment) : 0;
  const withoutWF   = Math.ceil(A.loanBalance / A.loanRepayment);
  const saved       = withoutWF - monthsLeft;

  const projection = Array.from({ length: Math.min(monthsLeft + 2, 13) }, (_, i) => ({
    month: i === 0 ? "Now" : `M${i}`,
    balance: Math.max(0, remaining - A.loanRepayment * i),
  }));

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <StatBadge label="Original Balance" value={fmt(A.loanBalance)} color={C.muted} />
        <StatBadge label="Remaining"        value={fmt(remaining)}     color={C.blue}  />
        <StatBadge label="Monthly Payment"  value={fmt(A.loanRepayment)} color={C.gold} />
        <StatBadge label="Months Left"      value={monthsLeft + " mo"} color={monthsLeft <= 6 ? C.green : C.red} />
      </div>

      <Card>
        <SectionTitle accent={C.blue}>Paydown Progress</SectionTitle>
        <div style={{ marginBottom: 20 }}>
          <ProgressBar value={A.loanBalance - remaining} max={A.loanBalance} color={C.blue}
            label={`${fmt(A.loanBalance - remaining)} paid of ${fmt(A.loanBalance)}`} />
        </div>
        <div style={{ height: 150 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={projection}>
              <XAxis dataKey="month" tick={{ fill: C.muted, fontSize: 10 }} />
              <YAxis tick={{ fill: C.muted, fontSize: 9 }} tickFormatter={v => "₦" + (v / 1000).toFixed(0) + "k"} />
              <Tooltip formatter={v => [fmt(v), "Balance"]} contentStyle={{ background: C.card, border: `1px solid ${C.border}`, color: C.text }} />
              <Line type="monotone" dataKey="balance" stroke={C.blue} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card>
        <SectionTitle accent={C.teal}>Impact of Windfall Paydown</SectionTitle>
        {[
          { label: "Without windfall payment", months: withoutWF, color: C.red   },
          { label: "With windfall (350k paid)", months: monthsLeft, color: C.green },
          { label: "Months saved",              months: saved,      color: C.gold  },
        ].map((r, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: i < 2 ? `1px solid ${C.border}` : "none" }}>
            <span style={{ color: C.muted, fontSize: 12 }}>{r.label}</span>
            <span style={{ color: r.color, fontFamily: "monospace", fontWeight: 700 }}>{r.months} months</span>
          </div>
        ))}
      </Card>
    </div>
  );
}

// ── Settings Tab ──────────────────────────────────────────────────────────────
function SettingsTab({ A, onChange }) {
  const fields = [
    { key: "fixedIncome",   label: "Fixed Income (₦)"             },
    { key: "necessities",   label: "Necessities (₦)"              },
    { key: "loanRepayment", label: "Monthly Loan Payment (₦)"     },
    { key: "loanBalance",   label: "Loan Balance (₦)"             },
    { key: "windfall",      label: "Windfall (₦)"                 },
    { key: "phoneCost",     label: "Phone Cost (₦)"               },
    { key: "receivables",   label: "Receivables (₦)"              },
    { key: "investPct",     label: "Investment %",    isPct: true  },
    { key: "loanDownPct",   label: "Loan Paydown %",  isPct: true  },
    { key: "spendPct",      label: "Each Spend %",    isPct: true  },
    { key: "clothesPct",    label: "Clothes %",       isPct: true  },
    { key: "wfLoanPct",     label: "Windfall → Loans %", isPct: true },
    { key: "wfInvPct",      label: "Windfall → Invest %", isPct: true },
    { key: "wfEfPct",       label: "Windfall → EF %",    isPct: true },
    { key: "wfSpendPct",    label: "Windfall → Spend %", isPct: true },
  ];

  return (
    <Card>
      <SectionTitle accent={C.gold}>Assumptions — tap any value to edit</SectionTitle>
      <div style={{ color: C.muted, fontSize: 11, marginBottom: 16 }}>Click any number to edit it. Changes save instantly.</div>
      {fields.map(f => (
        <div key={f.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: `1px solid ${C.border}` }}>
          <span style={{ color: C.muted, fontSize: 12 }}>{f.label}</span>
          <InlineNum
            value={A[f.key]}
            isPct={f.isPct}
            onChange={v => onChange({ ...A, [f.key]: v })}
          />
        </div>
      ))}
    </Card>
  );
}

// ── Input style constant ──────────────────────────────────────────────────────
const inputStyle = {
  background: "#080C14",
  border: `1px solid #1E2D45`,
  borderRadius: 8,
  padding: "10px 12px",
  color: "#E2E8F0",
  fontSize: 13,
  width: "100%",
  boxSizing: "border-box",
  fontFamily: "inherit",
  outline: "none",
};

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [data, setData] = useState(() => loadData());
  const [tab,  setTab]  = useState("overview");

  const update = useCallback(next => { setData(next); saveData(next); }, []);

  const A   = data.assumptions;
  const log = data.variableLog;

  const totalVariable = log.reduce((s, e) => s + e.amount, 0);
  const fixedRem      = A.fixedIncome - A.necessities - A.loanRepayment;

  const addEntry = entry => {
    const next = { ...data, variableLog: [...log, { ...entry, amount: parseFloat(entry.amount), id: Date.now() }] };
    update(next);
  };
  const removeEntry = id => update({ ...data, variableLog: log.filter(e => e.id !== id) });
  const updateA     = a  => update({ ...data, assumptions: a });

  const TABS = ["overview", "variable", "windfall", "loans", "settings"];

  return (
    <div style={{ background: C.bg, minHeight: "100vh", fontFamily: "'Segoe UI', system-ui, sans-serif", color: C.text, paddingBottom: 48 }}>
      {/* Header */}
      <div style={{
        background: "linear-gradient(180deg,#0A1628 0%,#080C14 100%)",
        borderBottom: `1px solid ${C.border}`,
        padding: "20px 20px 0",
        position: "sticky", top: 0, zIndex: 100,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", maxWidth: 900, margin: "0 auto" }}>
          <div>
            <div style={{ color: C.gold, fontSize: 10, letterSpacing: 3, textTransform: "uppercase", marginBottom: 3, fontWeight: 700 }}>Budget System</div>
            <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: -0.5 }}>Hendrix & GF</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{
              display: "inline-block", background: fixedRem <= 0 ? `${C.red}22` : `${C.green}22`,
              border: `1px solid ${fixedRem <= 0 ? C.red + "44" : C.green + "44"}`,
              borderRadius: 6, padding: "2px 8px", fontSize: 11, fontWeight: 700,
              color: fixedRem <= 0 ? C.red : C.green, letterSpacing: 1,
            }}>{fixedRem <= 0 ? "TIGHT" : "OK"}</div>
            <div style={{ color: C.muted, fontSize: 11, marginTop: 3 }}>
              {new Date().toLocaleDateString("en-NG", { month: "long", year: "numeric" })}
            </div>
          </div>
        </div>

        {/* Nav */}
        <div style={{ display: "flex", gap: 4, marginTop: 14, overflowX: "auto", paddingBottom: 2, maxWidth: 900, margin: "14px auto 0" }}>
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              background: tab === t ? C.gold : "transparent",
              color: tab === t ? C.bg : C.muted,
              border: `1px solid ${tab === t ? C.gold : C.border}`,
              borderRadius: 8, padding: "6px 14px", fontSize: 11,
              fontWeight: 700, letterSpacing: 1, textTransform: "uppercase",
              cursor: "pointer", whiteSpace: "nowrap", transition: "all 0.15s",
            }}>{t}</button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div style={{ padding: "20px 20px 0", maxWidth: 900, margin: "0 auto" }}>
        {tab === "overview"  && <Overview     A={A} log={log} onUpdateA={updateA} />}
        {tab === "variable"  && <VariableTab  A={A} log={log} onAdd={addEntry} onRemove={removeEntry} />}
        {tab === "windfall"  && <WindfallTab  A={A} />}
        {tab === "loans"     && <LoansTab     A={A} log={log} />}
        {tab === "settings"  && <SettingsTab  A={A} onChange={updateA} />}
      </div>
    </div>
  );
}
