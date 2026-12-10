import { ChevronRight } from 'lucide-react'
import { formatMoney, formatShortMonth, methods, types } from './budget.js'

export function Breakdown({ totals, selectType }) {
  const fixedShare = totals.expenses ? 100 * totals.fixed / totals.expenses : 0
  const percent = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
  return (
    <section className="panel breakdown" aria-labelledby="breakdown-title">
      <h2 id="breakdown-title">Composição dos gastos</h2>
      <p>Proporção de gastos fixos e variáveis no período.</p>
      <div className="donut">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle className={totals.expenses ? 'donut-variable' : 'donut-empty'} cx="60" cy="60" r="48" />
          {fixedShare > 0 && <circle className="donut-fixed" cx="60" cy="60" r="48" pathLength="100"
            strokeDasharray={`${fixedShare} ${100 - fixedShare}`} transform="rotate(-90 60 60)" />}
        </svg>
        <div className="donut-total"><span>Total</span><strong>{formatMoney(totals.expenses)}</strong></div>
      </div>
      {['fixed', 'variable'].map((type) => {
        const share = totals.expenses ? 100 * totals[type] / totals.expenses : 0
        return (
          <button className="breakdown-row" key={type} onClick={() => selectType(type)}>
            <span className={`dot ${type}`} />
            <span>{types[type].label} <small>{percent.format(share)}%</small></span>
            <strong>{formatMoney(totals[type])}</strong>
            <ChevronRight size={16} />
          </button>
        )
      })}
    </section>
  )
}

export function PaymentMethods({ totals }) {
  const rows = [...Object.entries(methods), ['none', 'Não informada']]
  const sum = Object.values(totals).reduce((a, b) => a + b, 0)
  const percent = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
  return (
    <section className="panel payment-methods" aria-labelledby="methods-title">
      <h2 id="methods-title">Forma de pagamento</h2>
      <p>Gastos do período por cartão de crédito, débito e Pix.</p>
      <div className="method-bar" aria-hidden="true">
        {rows.map(([id]) => totals[id] > 0 && <span key={id} className={`method-${id}`} style={{ flexGrow: totals[id] }} />)}
      </div>
      {rows.map(([id, label]) => (id !== 'none' || totals.none > 0) && (
        <div className="breakdown-row" key={id}>
          <span className={`dot method-${id}`} />
          <span>{label} <small>{percent.format(sum ? 100 * totals[id] / sum : 0)}%</small></span>
          <strong>{formatMoney(totals[id])}</strong>
        </div>
      ))}
    </section>
  )
}

export function AnnualChart({ months, selectMonth }) {
  const scale = Math.max(1, ...months.flatMap(({ totals }) => [totals.income, totals.expenses]))
  return (
    <section className="panel annual-chart" aria-labelledby="annual-chart-title">
      <h2 id="annual-chart-title">Entradas e saídas por mês</h2>
      <p>Selecione um mês para ver os lançamentos. O gráfico inclui valores projetados.</p>
      <div className="chart-legend">
        <span><i className="dot income" /> Entradas</span>
        <span><i className="dot expenses" /> Saídas</span>
      </div>
      <div className="chart-months">
        {months.map(({ month, totals }) => {
          const income = 100 * totals.income / scale
          const expenses = 100 * totals.expenses / scale
          return (
            <button key={month} className="chart-month" onClick={() => selectMonth(month)}
              aria-label={`${formatShortMonth(month)}: entradas ${formatMoney(totals.income)}, saídas ${formatMoney(totals.expenses)}`}>
              <svg viewBox="0 0 30 100" preserveAspectRatio="none" aria-hidden="true">
                <rect className="bar-income" x="3" y={100 - income} width="11" height={income} />
                <rect className="bar-expenses" x="16" y={100 - expenses} width="11" height={expenses} />
              </svg>
              <span>{formatShortMonth(month)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
