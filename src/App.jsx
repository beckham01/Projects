import { useState, useCallback, useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from "recharts";

// ── Persistence ───────────────────────────────────────────────────────────────
const STORE_KEY = "hndx_budget_v4";

function load() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
}
function save(d) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(d)); } catch {}
}

// ── Theme ─────────────────────────────────────────────────────────────────────
const C = {
  bg:         "#0B0F1A",
  grad:       "linear-gradient(135deg, #0B0F1A 0%, #161B2E 100%)",
  card:       "rgba(30,41,59,0.55)",
  border:     "rgba(255,255,255,0.08)",
  gold:       "#F59E0B",
  teal:       "#10B981",
  blue:       "#3B82F6",
  red:        "#EF4444",
  purple:     "#8B5CF6",
  orange:     "#F97316",
  pink:       "#EC4899",
  text:       "#F8FAFC",
  muted:      "#94A3B8",
};

const PALETTE = [C.teal, C.blue, C.purple, C.gold, C.orange, C.pink, C.red];

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt  = n => "₦" + Math.round(n || 0).toLocaleString("en-NG");
const uid  = ()  => Math.random().toString(36).slice(2);
const now  = ()  => new Date().toISOString().split("T")[0];
const monthKey = (y, m) => `${y}-${String(m + 1).padStart(2, "0")}`;
const monthLabel = key => {
  const [y, m] = key.split("-");
  return new Date(+y, +m - 1).toLocaleString("default", { month: "long", year: "numeric" });
};

// ── UI Primitives ─────────────────────────────────────────────────────────────
const Card = ({ children, style = {} }) => (
  <div style={{
    background: C.card, backdropFilter: "blur(12px)",
    border: `1px solid ${C.border}`, borderRadius: 20,
    padding: 24, boxShadow: "0 8px 32px rgba(0,0,0,0.4)", ...style,
  }}>{children}</div>
);

const Btn = ({ children, color = C.teal, onClick, disabled, style = {}, small }) => (
  <button onClick={onClick} disabled={disabled} style={{
    background: color, color: color === "transparent" ? C.muted : C.bg,
    border: color === "transparent" ? `1px solid ${C.border}` : "none",
    borderRadius: 10, padding: small ? "6px 12px" : "12px 20px",
    fontWeight: 800, fontSize: small ? 11 : 13,
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.45 : 1, transition: "opacity 0.2s",
    textTransform: "uppercase", letterSpacing: 0.5, ...style,
  }}>{children}</button>
);

const Field = ({ label, ...props }) => (
  <div>
    {label && <div style={{ color: C.muted, fontSize: 11, fontWeight: 600, marginBottom: 5, textTransform: "uppercase", letterSpacing: 0.8 }}>{label}</div>}
    <input {...props} style={{
      width: "100%", background: "rgba(0,0,0,0.25)",
      border: `1px solid ${C.border}`, borderRadius: 10,
      padding: "11px 14px", color: C.text, fontSize: 14,
      outline: "none", boxSizing: "border-box",
      fontFamily: "inherit",
    }}
      onFocus={e => (e.target.style.borderColor = C.blue)}
      onBlur={e  => (e.target.style.borderColor = C.border)}
    />
  </div>
);

// Progress bar with label
const ProgressRow = ({ label, spent, budget, color }) => {
  const pct   = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
  const over  = spent > budget && budget > 0;
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ fontWeight: 700, fontSize: 13 }}>{label}</span>
        <span style={{ fontSize: 12, fontFamily: "monospace" }}>
          <span style={{ color: over ? C.red : C.text }}>{fmt(spent)}</span>
          {budget > 0 && <span style={{ color: C.muted }}> / {fmt(budget)}</span>}
        </span>
      </div>
      {budget > 0 && (
        <div style={{ height: 8, background: "rgba(255,255,255,0.07)", borderRadius: 8 }}>
          <div style={{
            height: "100%", borderRadius: 8, transition: "width 0.4s",
            width: `${pct}%`,
            background: over ? C.red : `linear-gradient(90deg, ${color}, ${color}aa)`,
          }} />
        </div>
      )}
    </div>
  );
};

// ── Month Picker ──────────────────────────────────────────────────────────────
function MonthPicker({ current, onChange }) {
  const d = new Date(current + "-01");
  const prev = () => { d.setMonth(d.getMonth() - 1); onChange(monthKey(d.getFullYear(), d.getMonth())); };
  const next = () => { d.setMonth(d.getMonth() + 1); onChange(monthKey(d.getFullYear(), d.getMonth())); };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <button onClick={prev} style={{ background: "rgba(255,255,255,0.06)", border: `1px solid ${C.border}`, color: C.text, borderRadius: 8, width: 32, height: 32, cursor: "pointer", fontSize: 16 }}>‹</button>
      <span style={{ fontWeight: 800, fontSize: 16, minWidth: 160, textAlign: "center" }}>{monthLabel(current)}</span>
      <button onClick={next} style={{ background: "rgba(255,255,255,0.06)", border: `1px solid ${C.border}`, color: C.text, borderRadius: 8, width: 32, height: 32, cursor: "pointer", fontSize: 16 }}>›</button>
    </div>
  );
}

// ── Dashboard Tab ─────────────────────────────────────────────────────────────
function Dashboard({ month, categories, expenses, income }) {
  const totalBudget  = categories.reduce((s, c) => s + (c.budget || 0), 0);
  const totalSpent   = expenses.reduce((s, e) => s + e.amount, 0);
  const remaining    = income - totalSpent;
  const unbudgeted   = income - totalBudget;

  const pieData = categories
    .map((c, i) => ({ name: c.name, value: c.budget || 0, color: PALETTE[i % PALETTE.length] }))
    .filter(d => d.value > 0);

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {/* Top stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
        {[
          { label: "Income",         value: fmt(income),      color: C.teal   },
          { label: "Total Budgeted", value: fmt(totalBudget), color: C.blue   },
          { label: "Spent So Far",   value: fmt(totalSpent),  color: C.orange },
          { label: "Remaining",      value: fmt(remaining),   color: remaining >= 0 ? C.gold : C.red },
        ].map(s => (
          <div key={s.label} style={{ background: "rgba(255,255,255,0.03)", padding: 16, borderRadius: 16, borderLeft: `4px solid ${s.color}` }}>
            <div style={{ color: C.muted, fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>{s.label}</div>
            <div style={{ color: C.text, fontSize: 18, fontWeight: 800, fontFamily: "monospace" }}>{s.value}</div>
          </div>
        ))}
      </div>

      {income === 0 && (
        <div style={{ textAlign: "center", padding: 32, color: C.muted, background: "rgba(255,255,255,0.02)", borderRadius: 16, border: `1px dashed ${C.border}` }}>
          Set your income and add expense categories to get started.
        </div>
      )}

      {/* Spending per category */}
      {categories.length > 0 && (
        <Card>
          <h3 style={{ margin: "0 0 20px", fontSize: 15 }}><span style={{ color: C.gold }}>●</span> Spending by Category</h3>
          {categories.map((c, i) => {
            const spent = expenses.filter(e => e.categoryId === c.id).reduce((s, e) => s + e.amount, 0);
            return <ProgressRow key={c.id} label={c.name} spent={spent} budget={c.budget} color={PALETTE[i % PALETTE.length]} />;
          })}
        </Card>
      )}

      {/* Budget allocation pie */}
      {pieData.length > 0 && (
        <Card>
          <h3 style={{ margin: "0 0 4px", fontSize: 15 }}><span style={{ color: C.blue }}>●</span> Budget Allocation</h3>
          {unbudgeted > 0 && <p style={{ color: C.muted, fontSize: 12, margin: "0 0 12px" }}>{fmt(unbudgeted)} of income not yet allocated to a category.</p>}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", alignItems: "center", gap: 12 }}>
            <div style={{ height: 200 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} innerRadius={50} outerRadius={75} paddingAngle={3} dataKey="value">
                    {pieData.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#1E293B", border: "none", borderRadius: 8, color: "white" }} formatter={v => [fmt(v)]} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              {pieData.map(d => (
                <div key={d.name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div style={{ width: 8, height: 8, borderRadius: "50%", background: d.color, flexShrink: 0 }} />
                    <span style={{ color: C.muted, fontSize: 12 }}>{d.name}</span>
                  </div>
                  <span style={{ color: C.text, fontFamily: "monospace", fontSize: 11, fontWeight: 700 }}>{fmt(d.value)}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      {/* Bar chart: budget vs spent */}
      {categories.length > 0 && (
        <Card>
          <h3 style={{ margin: "0 0 16px", fontSize: 15 }}><span style={{ color: C.teal }}>●</span> Budget vs Actual</h3>
          <div style={{ height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categories.map((c, i) => ({
                name: c.name,
                Budget: c.budget || 0,
                Spent: expenses.filter(e => e.categoryId === c.id).reduce((s, e) => s + e.amount, 0),
                color: PALETTE[i % PALETTE.length],
              }))} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                <XAxis dataKey="name" tick={{ fill: C.muted, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip contentStyle={{ background: "#1E293B", border: "none", borderRadius: 8, color: "white" }} formatter={v => [fmt(v)]} />
                <Bar dataKey="Budget" fill={C.blue} radius={[4, 4, 0, 0]} opacity={0.4} />
                <Bar dataKey="Spent"  fill={C.teal} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div style={{ display: "flex", gap: 16, marginTop: 8, justifyContent: "center" }}>
            {[{ label: "Budget", color: C.blue }, { label: "Spent", color: C.teal }].map(l => (
              <div key={l.label} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: C.muted }}>
                <div style={{ width: 10, height: 10, background: l.color, borderRadius: 3 }} />{l.label}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

// ── Budget Setup Tab ──────────────────────────────────────────────────────────
function BudgetSetup({ income, setIncome, categories, setCategories }) {
  const [name, setName]     = useState("");
  const [budget, setBudget] = useState("");
  const [editId, setEditId] = useState(null);

  const totalCat = categories.reduce((s, c) => s + (c.budget || 0), 0);

  const addOrUpdate = () => {
    if (!name.trim()) return;
    if (editId) {
      setCategories(categories.map(c => c.id === editId ? { ...c, name: name.trim(), budget: parseFloat(budget) || 0 } : c));
      setEditId(null);
    } else {
      setCategories([...categories, { id: uid(), name: name.trim(), budget: parseFloat(budget) || 0 }]);
    }
    setName(""); setBudget("");
  };

  const startEdit = c => { setEditId(c.id); setName(c.name); setBudget(String(c.budget || "")); };
  const cancel    = () => { setEditId(null); setName(""); setBudget(""); };

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {/* Income */}
      <Card>
        <h3 style={{ margin: "0 0 16px", fontSize: 15 }}><span style={{ color: C.teal }}>●</span> Monthly Income</h3>
        <Field label="Total Income (₦)" type="number" placeholder="0" value={income || ""} onChange={e => setIncome(parseFloat(e.target.value) || 0)} />
        {income > 0 && totalCat > 0 && (
          <div style={{ marginTop: 12, fontSize: 12, color: income - totalCat >= 0 ? C.teal : C.red }}>
            {income - totalCat >= 0 ? `₦${Math.round(income - totalCat).toLocaleString("en-NG")} unallocated` : `Over budget by ₦${Math.round(totalCat - income).toLocaleString("en-NG")}`}
          </div>
        )}
      </Card>

      {/* Add / Edit category */}
      <Card>
        <h3 style={{ margin: "0 0 16px", fontSize: 15 }}>
          <span style={{ color: C.gold }}>●</span> {editId ? "Edit Category" : "Add Expense Category"}
        </h3>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
          <Field label="Category Name" placeholder="e.g. Loans, Rent, Food…" value={name} onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === "Enter" && addOrUpdate()} />
          <Field label="Budgeted Amount (₦)" type="number" placeholder="0" value={budget} onChange={e => setBudget(e.target.value)}
            onKeyDown={e => e.key === "Enter" && addOrUpdate()} />
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <Btn onClick={addOrUpdate} disabled={!name.trim()} color={C.teal} style={{ flex: 1 }}>
            {editId ? "Save Changes" : "Add Category"}
          </Btn>
          {editId && <Btn onClick={cancel} color="transparent">Cancel</Btn>}
        </div>
      </Card>

      {/* Category list */}
      {categories.length > 0 && (
        <Card>
          <h3 style={{ margin: "0 0 16px", fontSize: 15 }}><span style={{ color: C.blue }}>●</span> Your Categories</h3>
          <div style={{ display: "grid", gap: 10 }}>
            {categories.map((c, i) => (
              <div key={c.id} style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                padding: "12px 16px", background: "rgba(255,255,255,0.03)",
                borderRadius: 12, border: `1px solid ${C.border}`,
                borderLeft: `4px solid ${PALETTE[i % PALETTE.length]}`,
              }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{c.name}</div>
                  {c.budget > 0 && <div style={{ color: C.muted, fontSize: 12, marginTop: 2, fontFamily: "monospace" }}>{fmt(c.budget)}</div>}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <Btn small color="transparent" onClick={() => startEdit(c)}>Edit</Btn>
                  <Btn small color={C.red} onClick={() => setCategories(categories.filter(x => x.id !== c.id))}>✕</Btn>
                </div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid ${C.border}`, display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: C.muted, fontSize: 13 }}>Total budgeted</span>
            <span style={{ fontFamily: "monospace", fontWeight: 800, color: income > 0 && totalCat > income ? C.red : C.gold }}>{fmt(totalCat)}</span>
          </div>
        </Card>
      )}
    </div>
  );
}

// ── Expenses Tab ──────────────────────────────────────────────────────────────
function Expenses({ categories, expenses, setExpenses }) {
  const [form, setForm] = useState({ categoryId: "", note: "", amount: "", date: now() });
  const f = k => v => setForm(p => ({ ...p, [k]: v }));

  const add = () => {
    if (!form.categoryId || !form.amount) return;
    setExpenses([...expenses, { id: uid(), ...form, amount: parseFloat(form.amount) }]);
    setForm(p => ({ ...p, note: "", amount: "" }));
  };

  const grouped = categories.map(c => ({
    ...c, items: expenses.filter(e => e.categoryId === c.id),
    total: expenses.filter(e => e.categoryId === c.id).reduce((s, e) => s + e.amount, 0),
  })).filter(c => c.items.length > 0);

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {categories.length === 0 && (
        <div style={{ textAlign: "center", padding: 32, color: C.muted, background: "rgba(255,255,255,0.02)", borderRadius: 16, border: `1px dashed ${C.border}` }}>
          Add expense categories in the Budget tab first.
        </div>
      )}

      {categories.length > 0 && (
        <Card>
          <h3 style={{ margin: "0 0 16px", fontSize: 15 }}><span style={{ color: C.teal }}>●</span> Log an Expense</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
            {/* Category select */}
            <div>
              <div style={{ color: C.muted, fontSize: 11, fontWeight: 600, marginBottom: 5, textTransform: "uppercase", letterSpacing: 0.8 }}>Category</div>
              <select
                value={form.categoryId}
                onChange={e => f("categoryId")(e.target.value)}
                style={{
                  width: "100%", background: "rgba(0,0,0,0.25)",
                  border: `1px solid ${C.border}`, borderRadius: 10,
                  padding: "11px 14px", color: form.categoryId ? C.text : C.muted,
                  fontSize: 14, outline: "none", boxSizing: "border-box", cursor: "pointer",
                }}
              >
                <option value="" disabled>Select category…</option>
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <Field label="Date" type="date" value={form.date} onChange={e => f("date")(e.target.value)} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, marginBottom: 12 }}>
            <Field label="Note / Description" placeholder="e.g. GTB monthly loan" value={form.note} onChange={e => f("note")(e.target.value)}
              onKeyDown={e => e.key === "Enter" && add()} />
            <Field label="Amount (₦)" type="number" placeholder="0" value={form.amount} onChange={e => f("amount")(e.target.value)}
              onKeyDown={e => e.key === "Enter" && add()} />
          </div>
          <Btn onClick={add} disabled={!form.categoryId || !form.amount} color={C.teal} style={{ width: "100%" }}>
            Add Expense
          </Btn>
        </Card>
      )}

      {/* Grouped expense list */}
      {grouped.map((c, ci) => (
        <Card key={c.id}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>
              <span style={{ color: PALETTE[ci % PALETTE.length] }}>●</span> {c.name}
            </h3>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              {c.budget > 0 && <span style={{ color: C.muted, fontSize: 11 }}>{fmt(c.budget)} budgeted</span>}
              <span style={{ fontFamily: "monospace", fontWeight: 800, color: c.budget > 0 && c.total > c.budget ? C.red : C.teal }}>{fmt(c.total)}</span>
            </div>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {[...c.items].reverse().map(e => (
              <div key={e.id} style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                padding: "10px 14px", background: "rgba(255,255,255,0.02)",
                borderRadius: 10, border: `1px solid ${C.border}`,
              }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{e.note || "—"}</div>
                  <div style={{ color: C.muted, fontSize: 11, marginTop: 1 }}>{e.date}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span style={{ fontFamily: "monospace", fontWeight: 700, color: C.text }}>{fmt(e.amount)}</span>
                  <button onClick={() => setExpenses(expenses.filter(x => x.id !== e.id))}
                    style={{ background: "transparent", border: "none", color: C.red, cursor: "pointer", fontWeight: 700, fontSize: 11, padding: 0 }}>✕</button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ))}

      {expenses.length === 0 && categories.length > 0 && (
        <div style={{ textAlign: "center", padding: 32, color: C.muted }}>No expenses logged yet.</div>
      )}
    </div>
  );
}

// ── History Tab ───────────────────────────────────────────────────────────────
function History({ allData }) {
  const keys = Object.keys(allData).sort().reverse();
  if (keys.length === 0) return (
    <div style={{ textAlign: "center", padding: 40, color: C.muted }}>No history yet.</div>
  );
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {keys.map(k => {
        const m = allData[k];
        const spent = (m.expenses || []).reduce((s, e) => s + e.amount, 0);
        const rem   = (m.income || 0) - spent;
        return (
          <div key={k} style={{
            padding: "16px 20px", background: "rgba(255,255,255,0.03)",
            border: `1px solid ${C.border}`, borderRadius: 16,
            display: "flex", justifyContent: "space-between", alignItems: "center",
          }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>{monthLabel(k)}</div>
              <div style={{ color: C.muted, fontSize: 12, marginTop: 3 }}>
                {(m.categories || []).length} categories · {(m.expenses || []).length} expenses
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontFamily: "monospace", fontSize: 13, color: C.muted }}>Spent {fmt(spent)}</div>
              <div style={{ fontFamily: "monospace", fontWeight: 800, color: rem >= 0 ? C.teal : C.red }}>{rem >= 0 ? `+${fmt(rem)}` : fmt(rem)} left</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const today = new Date();
  const [activeMonth, setActiveMonth] = useState(monthKey(today.getFullYear(), today.getMonth()));
  const [allData,     setAllData]     = useState(() => load());
  const [tab,         setTab]         = useState("dashboard");

  // Per-month data
  const monthData = allData[activeMonth] || { income: 0, categories: [], expenses: [] };

  const updateMonth = useCallback((patch) => {
    const next = { ...allData, [activeMonth]: { ...monthData, ...patch } };
    setAllData(next);
    save(next);
  }, [allData, activeMonth, monthData]);

  const setIncome     = v  => updateMonth({ income: v });
  const setCategories = cs => updateMonth({ categories: cs });
  const setExpenses   = es => updateMonth({ expenses: es });

  const TABS = ["dashboard", "budget", "expenses", "history"];

  return (
    <div style={{ background: C.grad, minHeight: "100vh", fontFamily: "'Inter', system-ui, sans-serif", color: C.text, paddingBottom: 80 }}>
      {/* Header */}
      <header style={{ padding: "28px 24px 0", maxWidth: 920, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 900, margin: 0, letterSpacing: -0.5 }}>
            HNDX<span style={{ color: C.gold }}>.BUDGET</span>
          </h1>
          <p style={{ color: C.muted, fontSize: 11, marginTop: 3 }}>Monthly Budget Planner</p>
        </div>
        <MonthPicker current={activeMonth} onChange={m => { setActiveMonth(m); setTab("dashboard"); }} />
      </header>

      <main style={{ maxWidth: 920, margin: "0 auto", padding: "20px 20px 0" }}>
        {/* Nav */}
        <div style={{
          display: "flex", gap: 6, marginBottom: 28, padding: 4,
          background: "rgba(0,0,0,0.25)", borderRadius: 14,
          border: `1px solid ${C.border}`, overflowX: "auto",
        }}>
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              flex: 1, minWidth: 80, padding: "10px 12px",
              borderRadius: 10, border: "none",
              background: tab === t ? C.gold : "transparent",
              color: tab === t ? C.bg : C.muted,
              fontWeight: 700, fontSize: 12, textTransform: "uppercase",
              cursor: "pointer", transition: "all 0.2s",
            }}>{t}</button>
          ))}
        </div>

        {tab === "dashboard" && (
          <Dashboard
            month={activeMonth}
            income={monthData.income}
            categories={monthData.categories}
            expenses={monthData.expenses}
          />
        )}
        {tab === "budget" && (
          <BudgetSetup
            income={monthData.income}
            setIncome={setIncome}
            categories={monthData.categories}
            setCategories={setCategories}
          />
        )}
        {tab === "expenses" && (
          <Expenses
            categories={monthData.categories}
            expenses={monthData.expenses}
            setExpenses={setExpenses}
          />
        )}
        {tab === "history" && <History allData={allData} />}
      </main>
    </div>
  );
}
