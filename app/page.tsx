"use client"

import React, { useEffect, useMemo, useState } from 'react'

type ExpenseCategory = 'Debt' | 'Transport' | 'Bills' | 'Housing' | 'Food' | 'Other'
type SavingType = 'Bank Savings' | 'Investment' | 'Other'

type IncomeItem = {
  id: string
  name: string
  amount: number
}

type ExpenseItem = {
  id: string
  name: string
  amount: number
  category: ExpenseCategory
}

type SavingBucket = {
  id: string
  name: string
  amount: number
  type: SavingType
  recurring: boolean
}

type MonthRecord = {
  monthName: string
  savingsGoal: number
  loanBalance: number
  loanApr: number
  loanPayment: number
  incomeItems: IncomeItem[]
  expenseItems: ExpenseItem[]
  savingBuckets: SavingBucket[]
}

type AuthMode = 'login' | 'signup'

const APP_NAME = 'LumaLedger'
const STORAGE_KEY = 'lumaledger-demo-data-v3'
const THEME_KEY = 'lumaledger-demo-theme-v3'
const AUTH_KEY = 'lumaledger-demo-auth-v3'
const SESSION_KEY = 'lumaledger-demo-session-v3'
const STARTER_MONTH = 'March 2026'

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function currency(value: number | string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(Number(value || 0))
}

function payoffMonths(balance: number, apr: number, monthlyPayment: number) {
  if (balance <= 0 || monthlyPayment <= 0) return 0
  const monthlyRate = apr / 100 / 12
  if (monthlyRate === 0) return Math.ceil(balance / monthlyPayment)
  if (monthlyPayment <= balance * monthlyRate) return Infinity
  return Math.ceil(-Math.log(1 - (balance * monthlyRate) / monthlyPayment) / Math.log(1 + monthlyRate))
}

function cloneRecurringSavings(source: SavingBucket[]) {
  return source
    .filter((item) => item.recurring)
    .map((item) => ({
      id: newId(),
      name: item.name,
      amount: item.amount,
      type: item.type,
      recurring: true,
    }))
}

function createDefaultMonth(monthName: string): MonthRecord {
  return {
    monthName,
    savingsGoal: 0,
    loanBalance: 0,
    loanApr: 0,
    loanPayment: 0,
    incomeItems: [
      { id: newId(), name: 'Main Income', amount: 0 },
      { id: newId(), name: 'Side Income', amount: 0 },
    ],
    expenseItems: [
      { id: newId(), name: 'Student Loan Payment', amount: 0, category: 'Debt' },
      { id: newId(), name: 'Car Payment', amount: 0, category: 'Transport' },
      { id: newId(), name: 'Insurance', amount: 0, category: 'Bills' },
      { id: newId(), name: 'Rent', amount: 0, category: 'Housing' },
      { id: newId(), name: 'Phone', amount: 0, category: 'Bills' },
      { id: newId(), name: 'Food', amount: 0, category: 'Food' },
    ],
    savingBuckets: [
      { id: newId(), name: 'Bank Savings', amount: 0, type: 'Bank Savings', recurring: true },
      { id: newId(), name: 'Investments', amount: 0, type: 'Investment', recurring: true },
    ],
  }
}

function createMonthFromTemplate(monthName: string, template?: MonthRecord): MonthRecord {
  const base = createDefaultMonth(monthName)
  if (!template) return base
  return {
    ...base,
    savingBuckets: cloneRecurringSavings(template.savingBuckets),
  }
}

function runSelfTests() {
  const tests = [
    { name: 'payoffMonths returns 0 for zero balance', pass: payoffMonths(0, 5, 100) === 0 },
    { name: 'payoffMonths handles zero APR', pass: payoffMonths(1200, 0, 100) === 12 },
    { name: 'payoffMonths returns Infinity for too-low payment', pass: payoffMonths(1000, 12, 5) === Infinity },
    { name: 'createDefaultMonth preserves month name', pass: createDefaultMonth('April 2026').monthName === 'April 2026' },
    { name: 'currency formatter returns USD string', pass: currency(100).includes('$') },
    { name: 'newId returns non-empty id', pass: newId().length > 5 },
    { name: 'default month has saving buckets', pass: createDefaultMonth('April 2026').savingBuckets.length >= 2 },
    { name: 'default month has investment bucket', pass: createDefaultMonth('April 2026').savingBuckets.some((item) => item.type === 'Investment') },
    {
      name: 'recurring savings copy to new month',
      pass: createMonthFromTemplate('May 2026', {
        ...createDefaultMonth('April 2026'),
        savingBuckets: [{ id: '1', name: 'Test', amount: 50, type: 'Bank Savings', recurring: true }],
      }).savingBuckets.length === 1,
    },
  ]

  const failed = tests.filter((test) => !test.pass)
  if (failed.length > 0) {
    console.error('LumaLedger self-tests failed:', failed.map((test) => test.name))
  }
}

export default function LumaLedgerApp() {
  const [darkMode, setDarkMode] = useState(false)
  const [authMode, setAuthMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authMessage, setAuthMessage] = useState('')
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [monthData, setMonthData] = useState<Record<string, MonthRecord>>({
    [STARTER_MONTH]: createDefaultMonth(STARTER_MONTH),
  })
  const [month, setMonth] = useState(STARTER_MONTH)
  const [newMonthName, setNewMonthName] = useState('')

  useEffect(() => {
    runSelfTests()

    const savedTheme = localStorage.getItem(THEME_KEY)
    if (savedTheme === 'dark') setDarkMode(true)

    const savedSession = localStorage.getItem(SESSION_KEY)
    if (savedSession === 'active') setIsAuthenticated(true)

    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Record<string, MonthRecord>
        const keys = Object.keys(parsed)
        if (keys.length > 0) {
          setMonthData(parsed)
          setMonth(keys[0])
        }
      } catch (error) {
        console.error('Could not parse saved LumaLedger data.', error)
      }
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light')
  }, [darkMode])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(monthData))
  }, [monthData])

  const current = monthData[month] || createDefaultMonth(month)
  const incomeItems = current.incomeItems
  const expenseItems = current.expenseItems
  const savingBuckets = current.savingBuckets

  const totalIncome = useMemo(() => incomeItems.reduce((sum, item) => sum + Number(item.amount || 0), 0), [incomeItems])
  const totalExpenses = useMemo(() => expenseItems.reduce((sum, item) => sum + Number(item.amount || 0), 0), [expenseItems])
  const totalSavingsContributions = useMemo(() => savingBuckets.reduce((sum, item) => sum + Number(item.amount || 0), 0), [savingBuckets])

  const totalOutflow = totalExpenses + totalSavingsContributions
  const netBalance = totalIncome - totalOutflow
  const savingsLeft = netBalance - Number(current.savingsGoal || 0)

  const categoryTotals = useMemo(() => {
    const totals: Record<ExpenseCategory, number> = {
      Debt: 0,
      Transport: 0,
      Bills: 0,
      Housing: 0,
      Food: 0,
      Other: 0,
    }
    for (const item of expenseItems) totals[item.category] += Number(item.amount || 0)
    return totals
  }, [expenseItems])

  const savingTypeTotals = useMemo(() => {
    const totals: Record<SavingType, number> = {
      'Bank Savings': 0,
      Investment: 0,
      Other: 0,
    }
    for (const item of savingBuckets) totals[item.type] += Number(item.amount || 0)
    return totals
  }, [savingBuckets])

  const monthlySavingsGrowth = useMemo(() => {
    return Object.keys(monthData).map((key) => {
      const record = monthData[key]
      const total = record.savingBuckets.reduce((sum, item) => sum + Number(item.amount || 0), 0)
      return { month: key, total }
    })
  }, [monthData])

  const maxGrowth = useMemo(() => {
    const values = monthlySavingsGrowth.map((item) => item.total)
    return values.length ? Math.max(...values, 1) : 1
  }, [monthlySavingsGrowth])

  const loanMonths = payoffMonths(current.loanBalance, current.loanApr, current.loanPayment)
  const loanYears = Number.isFinite(loanMonths) ? (loanMonths / 12).toFixed(1) : '—'

  function updateMonth(patch: Partial<MonthRecord>) {
    setMonthData((prev) => ({
      ...prev,
      [month]: {
        ...(prev[month] || createDefaultMonth(month)),
        ...patch,
        monthName: month,
      },
    }))
  }

  function addIncome() {
    updateMonth({ incomeItems: [...incomeItems, { id: newId(), name: 'New Income', amount: 0 }] })
  }

  function addExpense() {
    updateMonth({ expenseItems: [...expenseItems, { id: newId(), name: 'New Expense', amount: 0, category: 'Other' }] })
  }

  function addSavingBucket() {
    updateMonth({
      savingBuckets: [...savingBuckets, { id: newId(), name: 'New Saving Bucket', amount: 0, type: 'Other', recurring: false }],
    })
  }

  function updateIncome(id: string, field: keyof IncomeItem, value: string) {
    updateMonth({
      incomeItems: incomeItems.map((item) => (item.id === id ? { ...item, [field]: field === 'amount' ? Number(value || 0) : value } : item)),
    })
  }

  function updateExpense(id: string, field: keyof ExpenseItem, value: string) {
    updateMonth({
      expenseItems: expenseItems.map((item) => (item.id === id ? { ...item, [field]: field === 'amount' ? Number(value || 0) : value } : item)),
    })
  }

  function updateSavingBucket(id: string, field: keyof SavingBucket, value: string | boolean) {
    updateMonth({
      savingBuckets: savingBuckets.map((item) => {
        if (item.id !== id) return item
        if (field === 'amount') return { ...item, amount: Number(value || 0) }
        if (field === 'recurring') return { ...item, recurring: Boolean(value) }
        return { ...item, [field]: value as never }
      }),
    })
  }

  function deleteIncome(id: string) {
    updateMonth({ incomeItems: incomeItems.filter((item) => item.id !== id) })
  }

  function deleteExpense(id: string) {
    updateMonth({ expenseItems: expenseItems.filter((item) => item.id !== id) })
  }

  function deleteSavingBucket(id: string) {
    updateMonth({ savingBuckets: savingBuckets.filter((item) => item.id !== id) })
  }

  function createMonth() {
    const trimmed = newMonthName.trim()
    if (!trimmed || monthData[trimmed]) return
    const template = monthData[month]
    setMonthData((prev) => ({ ...prev, [trimmed]: createMonthFromTemplate(trimmed, template) }))
    setMonth(trimmed)
    setNewMonthName('')
  }

  function downloadCsv() {
    const rows = [
      ['Month', current.monthName],
      ['Total Income', String(totalIncome)],
      ['Total Expenses', String(totalExpenses)],
      ['Total Savings & Investments', String(totalSavingsContributions)],
      ['Net Balance', String(netBalance)],
      [],
      ['Income'],
      ['Name', 'Amount'],
      ...incomeItems.map((item) => [item.name, String(item.amount)]),
      [],
      ['Expenses'],
      ['Name', 'Category', 'Amount'],
      ...expenseItems.map((item) => [item.name, item.category, String(item.amount)]),
      [],
      ['Savings & Investments'],
      ['Name', 'Type', 'Recurring', 'Amount'],
      ...savingBuckets.map((item) => [item.name, item.type, item.recurring ? 'Yes' : 'No', String(item.amount)]),
    ]

    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${current.monthName.replaceAll(' ', '_').toLowerCase()}_lumaledger.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  function exportPdf() {
    window.print()
  }

  function handleSignup() {
    setAuthError('')
    setAuthMessage('')
    if (!email || !password) return setAuthError('Enter your email and password.')
    if (password.length < 6) return setAuthError('Password must be at least 6 characters.')
    if (password !== confirmPassword) return setAuthError('Passwords do not match.')
    localStorage.setItem(AUTH_KEY, JSON.stringify({ email, password }))
    localStorage.setItem(SESSION_KEY, 'active')
    setIsAuthenticated(true)
    setAuthMessage('Account created successfully.')
  }

  function handleLogin() {
    setAuthError('')
    setAuthMessage('')
    const raw = localStorage.getItem(AUTH_KEY)
    if (!raw) return setAuthError('No local account found. Create one first.')
    try {
      const parsed = JSON.parse(raw) as { email: string; password: string }
      if (parsed.email === email && parsed.password === password) {
        localStorage.setItem(SESSION_KEY, 'active')
        setIsAuthenticated(true)
      } else {
        setAuthError('Incorrect email or password.')
      }
    } catch {
      setAuthError('Saved login data is invalid. Clear storage and try again.')
    }
  }

  function handleLogout() {
    localStorage.removeItem(SESSION_KEY)
    setIsAuthenticated(false)
    setPassword('')
    setConfirmPassword('')
  }

  const pageClass = darkMode ? 'bg-neutral-950 text-white' : 'bg-[#f7f2e8] text-slate-900'
  const cardClass = darkMode ? 'bg-white/5 border border-white/10' : 'bg-white border border-black/5'
  const mutedClass = darkMode ? 'text-slate-300' : 'text-slate-600'
  const panelSoftClass = darkMode ? 'bg-white/5' : 'bg-[#fbf7ef]'

  if (!isAuthenticated) {
    return (
      <div className={`min-h-screen ${pageClass} p-4 md:p-8`}>
        <div className="mx-auto grid min-h-[85vh] max-w-6xl overflow-hidden rounded-[32px] shadow-2xl lg:grid-cols-2">
          <div className={`hidden p-10 lg:flex lg:flex-col lg:justify-between ${cardClass}`}>
            <div>
              <div className="inline-flex rounded-full bg-amber-400/20 px-4 py-1 text-xs font-semibold tracking-wide">Secure Finance Tracker</div>
              <h1 className="mt-6 text-5xl font-bold tracking-tight">{APP_NAME}</h1>
              <p className={`mt-4 max-w-md text-base ${mutedClass}`}>
                A premium monthly planner for income, bills, student loans, car costs, savings, investments, and cash flow.
              </p>
            </div>
            <div className="space-y-4">
              <div className={`rounded-3xl p-5 ${panelSoftClass}`}>
                <p className="font-semibold">Private by device</p>
                <p className={`mt-1 text-sm ${mutedClass}`}>This demo stores your data locally so the canvas preview runs without backend setup.</p>
              </div>
              <div className={`rounded-3xl p-5 ${panelSoftClass}`}>
                <p className="font-semibold">Recurring savings included</p>
                <p className={`mt-1 text-sm ${mutedClass}`}>Recurring saving buckets automatically carry into each new month you create.</p>
              </div>
            </div>
          </div>

          <div className={`flex min-h-[720px] items-center justify-center p-6 md:p-10 ${cardClass}`}>
            <div className="w-full max-w-md">
              <div className="mb-8 flex items-center justify-between">
                <div>
                  <p className={`text-sm ${mutedClass}`}>Welcome to</p>
                  <h2 className="text-3xl font-bold">{APP_NAME}</h2>
                </div>
                <button onClick={() => setDarkMode((prev) => !prev)} className="rounded-2xl border border-black/10 px-4 py-2 text-sm font-medium dark:border-white/10">
                  {darkMode ? 'Light' : 'Dark'}
                </button>
              </div>

              <div className={`mb-6 grid grid-cols-2 rounded-2xl p-1 ${panelSoftClass}`}>
                <button className={`rounded-2xl px-4 py-3 text-sm font-medium ${authMode === 'login' ? 'bg-white text-slate-900 shadow-sm' : ''}`} onClick={() => setAuthMode('login')}>Login</button>
                <button className={`rounded-2xl px-4 py-3 text-sm font-medium ${authMode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : ''}`} onClick={() => setAuthMode('signup')}>Sign Up</button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium">Email</label>
                  <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="w-full rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium">Password</label>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                </div>
                {authMode === 'signup' ? (
                  <div>
                    <label className="mb-2 block text-sm font-medium">Confirm Password</label>
                    <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="••••••••" className="w-full rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                  </div>
                ) : null}
                {authError ? <p className="text-sm text-red-500">{authError}</p> : null}
                {authMessage ? <p className="text-sm text-emerald-500">{authMessage}</p> : null}
                <button onClick={authMode === 'login' ? handleLogin : handleSignup} className="w-full rounded-2xl bg-slate-900 px-4 py-3 font-semibold text-white shadow-lg dark:bg-amber-400 dark:text-slate-900">
                  {authMode === 'login' ? 'Login to LumaLedger' : 'Create Account'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`min-h-screen ${pageClass} p-4 md:p-8`}>
      <style>{`
        @media print {
          body { background: white !important; }
          button, .no-print { display: none !important; }
        }
      `}</style>
      <div className="mx-auto max-w-7xl space-y-6">
        <div className={`overflow-hidden rounded-[32px] p-6 shadow-2xl md:p-8 ${cardClass}`}>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="inline-flex rounded-full bg-amber-400/20 px-4 py-1 text-xs font-semibold tracking-wide">{APP_NAME}</div>
              <h1 className="mt-3 text-3xl font-bold tracking-tight md:text-5xl">Monthly Finance & Spending Tracker</h1>
              <p className={`mt-3 max-w-2xl text-sm md:text-base ${mutedClass}`}>
                Track monthly income, bills, student loans, car costs, savings contributions, investment contributions, and overall balance automatically.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 no-print">
              <button onClick={downloadCsv} className="rounded-2xl border border-black/10 px-4 py-3 text-sm font-medium dark:border-white/10">Export CSV</button>
              <button onClick={exportPdf} className="rounded-2xl border border-black/10 px-4 py-3 text-sm font-medium dark:border-white/10">Export PDF</button>
              <button onClick={() => setDarkMode((prev) => !prev)} className="rounded-2xl border border-black/10 px-4 py-3 text-sm font-medium dark:border-white/10">{darkMode ? 'Light Mode' : 'Dark Mode'}</button>
              <button onClick={handleLogout} className="rounded-2xl border border-black/10 px-4 py-3 text-sm font-medium dark:border-white/10">Logout</button>
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-[1.2fr_0.8fr_0.8fr]">
          <div className={`rounded-[28px] p-5 shadow-xl ${cardClass}`}>
            <h2 className="text-lg font-semibold">Month Manager</h2>
            <p className={`mt-1 text-sm ${mutedClass}`}>Create different monthly budgets and switch between them instantly.</p>
            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr]">
              <div>
                <label className="mb-2 block text-sm font-medium">Current Month</label>
                <select value={month} onChange={(e) => setMonth(e.target.value)} className="w-full rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10">
                  {Object.keys(monthData).map((key) => (
                    <option key={key} value={key}>{key}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium">New Month</label>
                <div className="flex gap-2">
                  <input value={newMonthName} onChange={(e) => setNewMonthName(e.target.value)} placeholder="April 2026" className="w-full rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                  <button onClick={createMonth} className="rounded-2xl bg-slate-900 px-4 py-3 font-semibold text-white dark:bg-amber-400 dark:text-slate-900">Add</button>
                </div>
              </div>
            </div>
          </div>

          <div className={`rounded-[28px] p-5 shadow-xl ${cardClass}`}>
            <h2 className="text-lg font-semibold">Savings Goal</h2>
            <div className="mt-4">
              <label className="mb-2 block text-sm font-medium">Monthly Target</label>
              <input type="number" min="0" step="0.01" value={current.savingsGoal} onChange={(e) => updateMonth({ savingsGoal: Number(e.target.value || 0) })} className="w-full rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
              <p className={`mt-3 text-sm ${mutedClass}`}>Left after savings target and monthly saving buckets: <span className="font-semibold">{currency(savingsLeft)}</span></p>
            </div>
          </div>

          <div className={`rounded-[28px] p-5 shadow-xl ${cardClass}`}>
            <h2 className="text-lg font-semibold">Quick Summary</h2>
            <div className={`mt-4 space-y-2 text-sm ${mutedClass}`}>
              <p>Income: <span className="font-semibold text-inherit">{currency(totalIncome)}</span></p>
              <p>Expenses: <span className="font-semibold text-inherit">{currency(totalExpenses)}</span></p>
              <p>Savings/Investing: <span className="font-semibold text-inherit">{currency(totalSavingsContributions)}</span></p>
              <p>Net: <span className="font-semibold text-inherit">{currency(netBalance)}</span></p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            ['Total Income', currency(totalIncome), 'All income sources'],
            ['Bills & Expenses', currency(totalExpenses), 'Regular monthly outgoing'],
            ['Savings & Investments', currency(totalSavingsContributions), 'Dedicated monthly transfers'],
            ['Net Balance', currency(netBalance), 'Income minus all outflows'],
          ].map(([title, value, note]) => (
            <div key={title} className={`rounded-[28px] p-5 shadow-xl ${cardClass}`}>
              <p className={`text-sm ${mutedClass}`}>{title}</p>
              <p className="mt-2 text-3xl font-bold">{value}</p>
              <p className={`mt-2 text-xs ${mutedClass}`}>{note}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
          <div className={`rounded-[30px] p-5 shadow-2xl ${cardClass}`}>
            <h2 className="text-xl font-semibold">Income & Expense Planner</h2>
            <p className={`mt-1 text-sm ${mutedClass}`}>Update your monthly numbers and totals will calculate automatically.</p>
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-semibold">Income</h3>
                  <button onClick={addIncome} className="rounded-2xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white dark:bg-amber-400 dark:text-slate-900">Add Income</button>
                </div>
                <div className="space-y-3">
                  {incomeItems.map((item) => (
                    <div key={item.id} className={`rounded-[24px] p-4 ${panelSoftClass}`}>
                      <div className="grid gap-3 md:grid-cols-[1fr_140px_56px]">
                        <input value={item.name} onChange={(e) => updateIncome(item.id, 'name', e.target.value)} className="rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                        <input type="number" min="0" step="0.01" value={item.amount} onChange={(e) => updateIncome(item.id, 'amount', e.target.value)} className="rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                        <button onClick={() => deleteIncome(item.id)} className="rounded-2xl border border-black/10 px-3 py-3 text-sm font-semibold dark:border-white/10">✕</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-semibold">Expenses</h3>
                  <button onClick={addExpense} className="rounded-2xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white dark:bg-amber-400 dark:text-slate-900">Add Expense</button>
                </div>
                <div className="space-y-3">
                  {expenseItems.map((item) => (
                    <div key={item.id} className={`rounded-[24px] p-4 ${panelSoftClass}`}>
                      <div className="grid gap-3 md:grid-cols-[1fr_120px]">
                        <input value={item.name} onChange={(e) => updateExpense(item.id, 'name', e.target.value)} className="rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                        <input type="number" min="0" step="0.01" value={item.amount} onChange={(e) => updateExpense(item.id, 'amount', e.target.value)} className="rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                      </div>
                      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_56px]">
                        <select value={item.category} onChange={(e) => updateExpense(item.id, 'category', e.target.value)} className="rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10">
                          <option value="Debt">Debt</option>
                          <option value="Transport">Transport</option>
                          <option value="Bills">Bills</option>
                          <option value="Housing">Housing</option>
                          <option value="Food">Food</option>
                          <option value="Other">Other</option>
                        </select>
                        <button onClick={() => deleteExpense(item.id)} className="rounded-2xl border border-black/10 px-3 py-3 text-sm font-semibold dark:border-white/10">✕</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className={`rounded-[30px] p-5 shadow-2xl ${cardClass}`}>
              <h2 className="text-xl font-semibold">Savings & Investments</h2>
              <p className={`mt-1 text-sm ${mutedClass}`}>Track bank savings and investment contributions separately. These count as savings and are deducted from your monthly available balance.</p>
              <div className="mt-4 space-y-3">
                {savingBuckets.map((item) => (
                  <div key={item.id} className={`rounded-[24px] p-4 ${panelSoftClass}`}>
                    <div className="grid gap-3 md:grid-cols-[1fr_140px]">
                      <input value={item.name} onChange={(e) => updateSavingBucket(item.id, 'name', e.target.value)} className="rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                      <input type="number" min="0" step="0.01" value={item.amount} onChange={(e) => updateSavingBucket(item.id, 'amount', e.target.value)} className="rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                    </div>
                    <div className="mt-3 grid gap-3 md:grid-cols-[1fr_130px_56px]">
                      <select value={item.type} onChange={(e) => updateSavingBucket(item.id, 'type', e.target.value)} className="rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10">
                        <option value="Bank Savings">Bank Savings</option>
                        <option value="Investment">Investment</option>
                        <option value="Other">Other</option>
                      </select>
                      <label className="flex items-center justify-center gap-2 rounded-2xl border border-black/10 px-3 py-3 text-sm dark:border-white/10">
                        <input type="checkbox" checked={item.recurring} onChange={(e) => updateSavingBucket(item.id, 'recurring', e.target.checked)} />
                        Recurring
                      </label>
                      <button onClick={() => deleteSavingBucket(item.id)} className="rounded-2xl border border-black/10 px-3 py-3 text-sm font-semibold dark:border-white/10">✕</button>
                    </div>
                  </div>
                ))}
                <button onClick={addSavingBucket} className="rounded-2xl bg-slate-900 px-4 py-3 font-semibold text-white dark:bg-amber-400 dark:text-slate-900">Add Saving Bucket</button>
                <div className={`rounded-[24px] p-4 ${panelSoftClass}`}>
                  <p className="text-sm">Total monthly savings & investments</p>
                  <p className="mt-1 text-2xl font-bold">{currency(totalSavingsContributions)}</p>
                  <p className={`text-sm ${mutedClass}`}>
                    Bank savings: {currency(savingTypeTotals['Bank Savings'])} · Investments: {currency(savingTypeTotals['Investment'])} · Other: {currency(savingTypeTotals['Other'])}
                  </p>
                </div>
              </div>
            </div>

            <div className={`rounded-[30px] p-5 shadow-2xl ${cardClass}`}>
              <h2 className="text-xl font-semibold">Student Loan Payoff Tracker</h2>
              <p className={`mt-1 text-sm ${mutedClass}`}>Estimate payoff time from your current balance, APR, and monthly payment.</p>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-2 block text-sm font-medium">Loan Balance</label>
                  <input type="number" value={current.loanBalance} onChange={(e) => updateMonth({ loanBalance: Number(e.target.value || 0) })} className="w-full rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium">APR %</label>
                  <input type="number" value={current.loanApr} onChange={(e) => updateMonth({ loanApr: Number(e.target.value || 0) })} className="w-full rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium">Monthly Payment</label>
                  <input type="number" value={current.loanPayment} onChange={(e) => updateMonth({ loanPayment: Number(e.target.value || 0) })} className="w-full rounded-2xl border border-black/10 bg-transparent px-4 py-3 outline-none dark:border-white/10" />
                </div>
              </div>
              <div className={`mt-4 rounded-[24px] p-4 ${panelSoftClass}`}>
                <p className="text-sm">Estimated payoff time</p>
                <p className="mt-1 text-2xl font-bold">{Number.isFinite(loanMonths) ? `${loanMonths} months` : 'Payment too low'}</p>
                <p className={`text-sm ${mutedClass}`}>{Number.isFinite(loanMonths) ? `${loanYears} years estimated` : 'Increase payment above monthly interest.'}</p>
              </div>
            </div>

            <div className={`rounded-[30px] p-5 shadow-2xl ${cardClass}`}>
              <h2 className="text-xl font-semibold">Category Breakdown</h2>
              <div className="mt-4 space-y-3 text-sm">
                {Object.entries(categoryTotals).map(([key, value]) => (
                  <div key={key} className={`flex items-center justify-between rounded-2xl p-4 ${panelSoftClass}`}>
                    <span>{key}</span>
                    <span>{currency(value)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className={`rounded-[30px] p-5 shadow-2xl ${cardClass}`}>
          <h2 className="text-xl font-semibold">Savings Growth by Month</h2>
          <p className={`mt-1 text-sm ${mutedClass}`}>See how much you are putting toward savings and investments each month.</p>
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {monthlySavingsGrowth.map((item) => {
              const percent = Math.max(8, Math.round((item.total / maxGrowth) * 100))
              return (
                <div key={item.month} className={`rounded-[24px] p-4 ${panelSoftClass}`}>
                  <p className="text-sm font-medium">{item.month}</p>
                  <div className="mt-3 h-40 rounded-2xl bg-black/5 p-3 dark:bg-white/5 flex items-end">
                    <div className="w-full rounded-xl bg-amber-400" style={{ height: `${percent}%` }} />
                  </div>
                  <p className={`mt-3 text-sm ${mutedClass}`}>{currency(item.total)}</p>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
