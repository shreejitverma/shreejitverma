// The list of simulations: titles, one-line summaries, categories, and search
// keywords. Metadata only, with no formulas, so the hub page, the sitemap,
// llms.txt, and next.config.ts can import it cheaply. The models live in
// ./defs and load on demand (./registry.ts).
//
// Relative imports only: next.config.ts loads this file without the "@" alias.

import type { Region } from './types';

export const SIMULATIONS_PATH = '/simulations';

// `short` is the chip on the hub page; `slug` names the topic page (topics.ts).
export const CATEGORIES = {
  options: { slug: 'options', short: 'Options', title: 'Options and volatility', blurb: 'Pricing, Greeks, strategies, smiles, exotics, and hedging.' },
  quant: { slug: 'quant-trading', short: 'Quant', title: 'Quant trading and risk', blurb: 'Market making, execution, tail risk, volatility models, and sizing.' },
  rates: { slug: 'fixed-income', short: 'Rates', title: 'Rates and fixed income', blurb: 'Curves, bonds, swaps, rate options, and short-rate models.' },
  banking: { slug: 'investment-banking', short: 'Banking', title: 'Investment banking', blurb: 'DCF, LBO, mergers, comps, IPOs, and linked statements.' },
  credit: { slug: 'credit-risk', short: 'Credit', title: 'Credit and structured finance', blurb: 'Default risk, CVA, mortgage pools, and tranches.' },
  portfolio: { slug: 'portfolio-management', short: 'Portfolio', title: 'Portfolio construction', blurb: 'Optimization, performance measurement, and hedging.' },
  corporate: { slug: 'corporate-finance', short: 'Corporate', title: 'Corporate finance and accounting', blurb: 'Capital budgeting, equity valuation, and statement analysis.' },
  statistics: { slug: 'statistics', short: 'Statistics', title: 'Statistics', blurb: 'Hypothesis tests, distributions, and regression.' },
  money: { slug: 'money-markets-and-fx', short: 'Money markets and FX', title: 'Money markets and FX', blurb: 'Yield conventions, compounding, forwards, and parity.' },
  loans: { slug: 'loans-and-mortgages', short: 'Loans', title: 'Loans and mortgages', blurb: 'Payments, amortization, refinancing, and deferment.' },
  investing: { slug: 'investing-and-tax', short: 'Investing and tax', title: 'Investing and planning', blurb: 'Returns, savings, retirement, taxes, and net worth.' },
} as const;
export type CategoryId = keyof typeof CATEGORIES;

// Which ./defs file holds the model; also the unit of code splitting.
export type ModuleId =
  | 'statistics' | 'yields' | 'rates' | 'options' | 'credit' | 'portfolio' | 'quant' | 'banking' | 'corporate' | 'loans' | 'investing' | 'regional';

export interface CatalogEntry {
  slug: string;
  title: string;
  summary: string;
  category: CategoryId;
  module: ModuleId;
  region: Region;
  // Other names people search for.
  keywords: string[];
}

type Row = [slug: string, title: string, summary: string, keywords: string, category?: CategoryId, region?: Region];

const group = (module: ModuleId, category: CategoryId, list: Row[]): CatalogEntry[] =>
  list.map(([slug, title, summary, keywords, own, region]) => ({ slug, title, summary, keywords: keywords.split(', '), category: own ?? category, module, region: region ?? 'global' }));

export const SIMULATIONS: CatalogEntry[] = [
  ...group('options', 'options', [
    ['black-scholes', 'Black-Scholes-Merton', 'European option prices with every Greek, plus price, delta, and gamma curves', 'BSM, option pricing, greeks, delta, gamma, vega, theta, rho, call, put'],
    ['implied-volatility', 'Implied Volatility', 'Back out the volatility a market price implies and compare it with your forecast', 'IV, vol, expected move, option price'],
    ['american-options', 'American Options', 'Early exercise with a binomial tree, the exercise boundary, and the premium over European', 'binomial, CRR, Cox-Ross-Rubinstein, early exercise, tree'],
    ['volatility-smile', 'Volatility Smile (SVI)', 'Shape a smile, test it for arbitrage, and read the implied distribution', 'skew, SVI, surface, risk reversal, butterfly, implied density'],
    ['exotic-options', 'Exotic Options', 'Asian, barrier, lookback, and digital options by variance-reduced Monte Carlo', 'barrier, knock-out, asian, lookback, digital, binary, monte carlo'],
    ['delta-hedging', 'Delta Hedging', 'Hedge an option along simulated paths and see implied minus realized volatility turn into profit', 'gamma scalping, theta, realized volatility, hedging error'],
    ['covered-call', 'Covered Call', 'Income from selling a call against stock, with the upside it gives away', 'buy-write, income, option strategy, payoff'],
    ['protective-put', 'Protective Put', 'The floor, the cost, and the break-even of insuring a stock with a put', 'insurance, hedge, married put, payoff'],
    ['straddle-strangle', 'Straddle and Strangle', 'Trade the size of a move instead of its direction, long or short', 'volatility trade, earnings, payoff, short volatility'],
  ]),
  ...group('quant', 'quant', [
    ['market-making', 'Market Making (Avellaneda-Stoikov)', 'Inventory-aware quotes against symmetric ones over hundreds of simulated sessions', 'HFT, bid-ask spread, inventory risk, reservation price, limit order book'],
    ['optimal-execution', 'Optimal Execution (Almgren-Chriss)', 'Schedule a large order by trading market impact against timing risk', 'TWAP, VWAP, market impact, implementation shortfall, algo trading'],
    ['var-expected-shortfall', 'VaR and Expected Shortfall', 'Three risk methods, FRTB liquidity horizons, and a regulatory backtest', 'value at risk, ES, CVaR, FRTB, Basel, Kupiec, backtest, tail risk'],
    ['garch-volatility', 'GARCH Volatility', 'Fit volatility clustering by maximum likelihood and forecast it forward', 'GJR, volatility forecast, clustering, ARCH, time series'],
    ['pairs-trading', 'Pairs Trading', 'Cointegration test and an out-of-sample mean-reversion backtest with costs', 'stat arb, statistical arbitrage, cointegration, mean reversion, spread, Ornstein-Uhlenbeck'],
    ['kelly-criterion', 'Kelly Criterion', 'The bet size that maximizes growth, and what over- and under-betting cost', 'position sizing, bankroll, growth optimal, leverage'],
  ]),
  ...group('quant', 'portfolio', [
    ['black-litterman', 'Black-Litterman', 'Blend market-implied returns with your views into allocations that stay sensible', 'asset allocation, views, reverse optimization, bayesian'],
  ]),
  ...group('rates', 'rates', [
    ['bond-valuation', 'Bond Pricing and Risk', 'Price, yield to worst, accrued interest, duration, convexity, and DV01', 'YTM, YTC, yield to maturity, yield to call, duration, convexity, DV01, callable, coupon'],
    ['yield-curve-bootstrap', 'Yield Curve Bootstrap', 'Strip par yields into discount factors, zero rates, and forwards', 'zero curve, spot rate, forward rate, treasury, discount factor, 2s10s'],
    ['interest-rate-swap', 'Interest Rate Swap', 'Par rate, mark-to-market, DV01, and cash flows on a SOFR curve', 'SOFR, IRS, OIS, swap rate, fixed for floating'],
    ['caps-floors-swaptions', 'Caps, Floors, and Swaptions', 'Rate options under the normal and lognormal models desks quote', 'Black-76, Bachelier, normal vol, caplet, interest rate option'],
    ['short-rate-models', 'Vasicek and CIR', 'Simulate mean-reverting short rates and see the zero curve they imply', 'short rate, mean reversion, Cox-Ingersoll-Ross, term structure, stochastic'],
    ['interest-rate-tree', 'Interest Rate Tree', 'A recombining binomial tree with drift and decaying volatility', 'Model 3, binomial, lattice, Ho-Lee, short rate'],
  ]),
  ...group('rates', 'money', [
    ['forward-futures-pricing', 'Forward and Futures Pricing', 'Cost of carry, the arbitrage trade, and a simulated margin account', 'contango, backwardation, basis, carry, margin call, mark to market, E-mini'],
    ['currency-forward', 'Currency Forward', 'Forward points and pips with dealer day counts, in either direction', 'FX forward, forward points, pips, day count, EUR/USD'],
    ['interest-rate-parity', 'Interest Rate Parity', 'The no-arbitrage forward rate and the profit when a quote breaks it', 'covered interest parity, CIP, IRP, FX, carry trade'],
  ]),
  ...group('yields', 'money', [
    ['yield-converter', 'Yield Converter', 'Convert any quoted yield into the other four conventions', 'rate converter, HPY, EAY, BEY, MMY, BDY, T-bill'],
    ['holding-period-yield', 'Holding Period Yield', 'Annualize a raw holding period return four ways', 'HPY, holding period return'],
    ['effective-annual-yield', 'Effective Annual Yield', 'Restate an effective yield in every quoting convention', 'EAY, EAR, APY'],
    ['bond-equivalent-yield', 'Bond Equivalent Yield', 'From the US Treasury convention to effective and money market yields', 'BEY, semiannual, coupon equivalent'],
    ['money-market-yield', 'Money Market Yield', 'Convert an actual/360 simple yield into the other forms', 'MMY, CD equivalent, SOFR'],
    ['bank-discount-yield', 'Bank Discount Yield', 'Turn a T-bill discount rate into a true return', 'BDY, T-bill, treasury bill, commercial paper, discount rate'],
    ['purchase-price-yields', 'Yield from Purchase Price', 'Every yield measure from what you paid and what you received', 'purchase price, holding period, T-bill'],
    ['quoted-price-yields', 'Yield from Quoted Price', 'From a quoted T-bill price to the invoice price and yields', 'quoted price, T-bill, discount'],
    ['compounding-converter', 'Compounding Converter', 'The same growth expressed at any compounding frequency', 'APR, APY, continuous, nominal, effective rate'],
  ]),
  ...group('banking', 'banking', [
    ['dcf-valuation', 'Discounted Cash Flow', 'Operating forecast, terminal value, equity bridge, and what the market price implies', 'DCF, intrinsic value, free cash flow, terminal value, enterprise value'],
    ['lbo-model', 'Leveraged Buyout', 'Sources and uses, debt schedule, cash sweep, sponsor IRR, and value creation', 'LBO, private equity, IRR, MOIC, cash sweep, 163(j), sponsor'],
    ['merger-model', 'Merger Model', 'EPS accretion or dilution, break-even synergies, and pro forma ownership', 'M&A, accretion dilution, synergies, acquisition, purchase price allocation'],
    ['comparable-companies', 'Comps and Football Field', 'Peer multiples and the value range each method implies', 'trading comps, EV/EBITDA, P/E, multiples, precedent transactions, valuation'],
    ['wacc', 'WACC', 'Cost of capital from relevered peer betas, with the leverage trade-off', 'cost of capital, cost of equity, unlevered beta, CAPM, Hamada'],
    ['three-statement-model', 'Three-Statement Model', 'Linked income statement, balance sheet, and cash flow with a revolver', 'financial model, 3 statement, revolver, forecast, balance check'],
    ['ipo-pricing', 'IPO Pricing', 'Proceeds, fees, the greenshoe, and money left on the table', 'initial public offering, underpricing, over-allotment, underwriting, ECM'],
    ['cap-table', 'Cap Table and Exit Waterfall', 'Founder dilution through each round and who gets what at exit', 'venture capital, dilution, liquidation preference, option pool, startup'],
  ]),
  ...group('credit', 'credit', [
    ['credit-default-swap', 'Credit Default Swap', 'Default probability from a spread, and the upfront on a standard contract', 'CDS, hazard rate, survival, credit spread, protection'],
    ['merton-credit-model', 'Merton Credit Model', 'Distance to default and credit spread from the share price', 'structural model, KMV, distance to default, PD'],
    ['credit-valuation-adjustment', 'CVA and DVA', 'Exposure profile and counterparty charge on an interest rate swap', 'XVA, counterparty risk, expected exposure, PFE'],
  ]),
  ...group('loans', 'credit', [
    ['securitization-waterfall', 'Securitization Waterfall', 'Senior, mezzanine, and equity returns as defaults rise', 'tranche, ABS, CDO, CLO, overcollateralization, structured finance'],
    ['mortgage-prepayment-psa', 'Mortgage Prepayment (PSA)', 'Pool cash flows, average life, and price at any prepayment speed', 'MBS, CPR, SMM, pass-through, prepayment, WAL'],
  ]),
  ...group('portfolio', 'portfolio', [
    ['efficient-frontier', 'Efficient Frontier', 'Exact long-only frontier, best Sharpe portfolio, and how fragile it is', 'Markowitz, mean variance, tangency, capital market line, optimization'],
    ['beta-capm', 'Beta and CAPM', 'Beta and alpha with confidence intervals, and the return CAPM requires', 'beta, alpha, cost of equity, regression, market risk'],
    ['risk-adjusted-returns', 'Risk-Adjusted Returns', 'Sharpe, Sortino, Treynor, alpha, M², information ratio, and drawdown', 'Sharpe ratio, Sortino, Treynor, Jensen, information ratio, performance'],
    ['two-asset-portfolio', 'Two-Asset Portfolio', 'What correlation does to risk, the minimum-variance mix, and VaR', 'diversification, correlation, VaR, minimum variance'],
    ['minimum-variance-hedge', 'Minimum-Variance Hedge', 'How many futures to trade, and the risk that remains', 'hedge ratio, futures, basis risk, cross hedge, contracts'],
  ]),
  ...group('portfolio', 'quant', [
    ['monte-carlo-simulation', 'Monte Carlo Price Paths', 'Geometric Brownian motion with optional jumps, and the odds of any outcome', 'GBM, simulation, jump diffusion, percentile, VaR'],
  ]),
  ...group('portfolio', 'credit', [
    ['raroc', 'RAROC', 'Whether a loan pays for the capital it uses, and the rate that would', 'risk-adjusted return on capital, economic capital, expected loss, bank'],
  ]),
  ...group('corporate', 'corporate', [
    ['capital-budgeting', 'NPV and IRR', 'Rank up to ten projects and find the best set within a budget', 'capital budgeting, NPV, IRR, MIRR, payback, profitability index, real options'],
    ['ratio-analysis', 'Ratio Analysis', 'Twenty-eight ratios from two years of statements, with the trend', 'financial ratios, liquidity, solvency, profitability, cash conversion cycle, ROIC'],
    ['dupont-analysis', 'DuPont Analysis', 'Whether return on equity comes from margin, turnover, or leverage', 'ROE, return on equity, margin, turnover, leverage'],
    ['dividend-discount-model', 'Dividend Discount Model', 'Value a stock through up to three growth stages and a terminal rate', 'DDM, multi-stage, dividend, intrinsic value, H-model'],
    ['gordon-growth-model', 'Gordon Growth Model', 'Value a steady dividend payer, or find the growth its price assumes', 'GGM, constant growth, dividend, implied growth'],
    ['pvgo', 'Growth Opportunities (PVGO)', 'Split a share price into today’s business and the growth being paid for', 'present value of growth opportunities, P/E, growth stock'],
    ['economic-value-added', 'Economic Value Added', 'Profit after charging for all of the capital used', 'EVA, NOPAT, ROIC, capital charge, MVA'],
    ['modigliani-miller', 'Modigliani-Miller', 'How debt changes firm value with taxes and distress costs', 'capital structure, MM, trade-off theory, tax shield, leverage'],
    ['earnings-per-share', 'Earnings per Share', 'Basic and diluted EPS with options, convertibles, and buybacks', 'EPS, diluted, treasury stock method, if-converted, weighted average shares'],
    ['altman-z-score', 'Altman Z-Score', 'Bankruptcy risk with the version that fits the company', 'distress, bankruptcy, credit, default prediction'],
    ['piotroski-f-score', 'Piotroski F-Score', 'Nine signals that separate cheap winners from value traps', 'value investing, fundamentals, quality, score'],
    ['net-cash-flow', 'Cash Flow Statement', 'From net income to the change in cash, with free cash flow', 'net cash flow, FCF, operating, investing, financing, burn rate'],
    ['inventory-valuation', 'Inventory: FIFO, LIFO, Average', 'Cost of goods sold and tax under each method, from the same purchases', 'FIFO, LIFO, COGS, weighted average, inventory'],
    ['net-realizable-value', 'Net Realizable Value', 'Whether inventory needs a write-down, and how much', 'NRV, write-down, inventory, lower of cost'],
    ['depreciation', 'Depreciation and MACRS', 'Five book methods and the US tax system, with bonus depreciation', 'accumulated depreciation, straight line, double declining, WDV, MACRS, bonus'],
    ['market-concentration-hhi', 'Market Concentration (HHI)', 'Merger screening against the 2023 US guidelines', 'Herfindahl, antitrust, merger, market share, competition'],
  ]),
  ...group('statistics', 'statistics', [
    ['z-test', 'Z-Test', 'Means, proportions, and A/B tests with known or large-sample variance', 'hypothesis test, A/B test, proportion, p-value, normal'],
    ['t-test', 'T-Test', 'One-sample, paired, and Welch tests with effect size and critical values', 'student, welch, paired, p-value, critical value, hypothesis test'],
    ['chi-square-test', 'Chi-Square Test', 'Independence, goodness of fit, and variance tests', 'contingency table, independence, goodness of fit, variance'],
    ['f-test', 'F-Test and ANOVA', 'Compare two variances or several means', 'anova, variance ratio, analysis of variance'],
    ['normal-and-t-distributions', 'Normal and t Distributions', 'Probabilities, percentiles, and how fat the tails are', 'z-score, bell curve, CDF, PDF, percentile, fat tails'],
    ['probability-distributions', 'Probability Distributions', 'Bernoulli, binomial, Poisson, and exponential, point and cumulative', 'binomial, poisson, bernoulli, exponential, PMF, CDF'],
    ['multiple-regression', 'Multiple Regression', 'OLS on your data with diagnostics that say whether to trust it', 'OLS, linear regression, factor model, R-squared, VIF, Durbin-Watson'],
  ]),
  ...group('loans', 'loans', [
    ['mortgage', 'US Mortgage', 'The full monthly payment with taxes, insurance, and PMI, plus points and refinancing', 'home loan, PMI, refinance, points, DTI, escrow, house', 'loans', 'us'],
    ['loan-amortization', 'Loan Amortization', 'A payment-by-payment schedule and what extra payments save', 'amortization, extra payment, prepay, schedule'],
    ['loan-payment', 'Loan Payment (EMI)', 'The installment on any loan, with the true APR after fees', 'EMI, installment, APR, personal loan, car loan'],
    ['loan-deferment', 'Loan Deferment', 'What a payment pause really costs once interest builds up', 'moratorium, forbearance, student loan, payment holiday'],
  ]),
  ...group('loans', 'investing', [
    ['hedge-fund-fees', 'Hedge Fund Fees', 'Two-and-twenty with hurdles and a high-water mark, gross to net', '2 and 20, incentive fee, management fee, hurdle, high-water mark, GP, LP'],
  ]),
  ...group('investing', 'investing', [
    ['retirement-income', 'Retirement Planner', 'What your savings can support, stress-tested over random markets', 'retirement, withdrawal rate, 4% rule, monte carlo, nest egg'],
    ['net-worth', 'Net Worth', 'What you own and owe, health ratios, and a projection', 'assets, liabilities, balance sheet, personal finance'],
    ['lump-sum-growth', 'Lump-Sum Growth', 'A one-time investment with a range of outcomes after fees and tax', 'lumpsum, dollar cost averaging, future value, fees'],
    ['xirr', 'XIRR', 'The annual return on money that moved on irregular dates', 'internal rate of return, IRR, cash flows, money-weighted'],
    ['cagr', 'CAGR', 'One steady growth rate from any start and end value', 'compound annual growth rate, doubling time, real return'],
    ['stock-profit-loss', 'Stock Profit and Loss', 'What a trade earned after commissions, dividends, and tax', 'capital gains, break-even, cost basis, trade'],
    ['stock-split', 'Stock Split', 'Shares, price, basis, and options after a forward or reverse split', 'reverse split, 2-for-1, adjusted price'],
    ['margin-trading', 'Margin Trading', 'Leverage, margin calls, and interest on a long or short position', 'market structure, leverage, margin call, short sale, Regulation T'],
    ['certificate-of-deposit', 'CD and Fixed Deposit', 'Maturity value, APY, and whether to break it early', 'fixed deposit, FD, CD, compound interest, simple interest, APY'],
    ['deposit-schedule-and-ladder', 'Deposit Schedule and CD Ladder', 'Year-by-year interest, and a ladder against one long deposit', 'FD return, CD ladder, laddering, schedule'],
  ]),
  ...group('regional', 'investing', [
    ['us-income-tax', 'US Income Tax and Paycheck', 'Federal tax, FICA, and take-home pay for 2026 and 2027', 'federal tax, tax brackets, FICA, take-home pay, capital gains, NIIT, withholding', 'investing', 'us'],
    ['us-401k', '401(k) and Employer Match', 'Balance at retirement under IRS limits, and the cost of missing the match', '401k, employer match, catch-up, retirement, IRS limit', 'investing', 'us'],
    ['roth-vs-traditional', 'Roth or Traditional', 'Which account wins, and the future tax rate where they tie', 'Roth IRA, traditional IRA, 401k, tax deferred', 'investing', 'us'],
    ['college-savings-529', '529 College Savings', 'A plan against the future cost of college, with the monthly amount needed', '529 plan, college, tuition, education', 'investing', 'us'],
    ['sukanya-samriddhi-yojana', 'Sukanya Samriddhi Yojana', 'Maturity value of the Indian savings scheme for a girl child', 'SSY, India, girl child, small savings', 'investing', 'in'],
    ['employees-provident-fund', 'Employees’ Provident Fund', 'EPF balance at retirement with the pension split done properly', 'EPF, EPS, VPF, India, provident fund', 'investing', 'in'],
    ['elss-tax-saver', 'ELSS Tax Saver', 'Equity fund growth, tax saved, and lock-in dates', 'ELSS, 80C, section 123, SIP, India, mutual fund', 'investing', 'in'],
    ['tds-india', 'TDS on Payments', 'Whether Indian tax must be withheld from a payment, and how much', 'TDS, section 393, 194C, 194J, India, withholding', 'investing', 'in'],
  ]),
];

const BY_SLUG = new Map(SIMULATIONS.map((entry) => [entry.slug, entry]));
export const findSimulation = (slug: string) => BY_SLUG.get(slug);
export const simulationPath = (slug: string) => `${SIMULATIONS_PATH}/${slug}`;
export const topicPath = (category: CategoryId) => `${SIMULATIONS_PATH}/topics/${CATEGORIES[category].slug}`;

// Shown on the page, in the structured data, and as the sitemap's lastmod.
// Add a slug here when its model, figures, or guide change in a way a reader
// would notice. Never stamp a build date: search engines stop trusting a
// lastmod that changes without the page changing.
export const PUBLISHED = '2026-12-30';
const UPDATED: Record<string, string> = {};
export const updatedOn = (slug: string): string => UPDATED[slug] ?? PUBLISHED;

// Curated routes through the catalog, for a visitor who knows the job but not
// the tool names.
export const TRACKS: { title: string; who: string; slugs: string[] }[] = [
  { title: 'Investment banking associate', who: 'Value a company, buy it, and take it public', slugs: ['three-statement-model', 'wacc', 'dcf-valuation', 'comparable-companies', 'merger-model', 'lbo-model', 'ipo-pricing'] },
  { title: 'Financial engineer', who: 'Price it, hedge it, and explain the P&L', slugs: ['black-scholes', 'implied-volatility', 'volatility-smile', 'american-options', 'exotic-options', 'delta-hedging', 'short-rate-models'] },
  { title: 'Quant trader', who: 'Find an edge, size it, and trade it', slugs: ['pairs-trading', 'kelly-criterion', 'market-making', 'optimal-execution', 'garch-volatility', 'monte-carlo-simulation'] },
  { title: 'Rates desk', who: 'From the curve to the option on it', slugs: ['yield-converter', 'bond-valuation', 'yield-curve-bootstrap', 'interest-rate-swap', 'caps-floors-swaptions', 'mortgage-prepayment-psa'] },
  { title: 'Market and credit risk', who: 'Measure the loss before it happens', slugs: ['var-expected-shortfall', 'credit-default-swap', 'merton-credit-model', 'credit-valuation-adjustment', 'securitization-waterfall', 'raroc'] },
  { title: 'CFA and MBA fundamentals', who: 'The core formulas, worked through', slugs: ['capital-budgeting', 'gordon-growth-model', 'dupont-analysis', 'beta-capm', 'efficient-frontier', 't-test', 'modigliani-miller'] },
  { title: 'Your own money, US', who: 'Pay, tax, home, and retirement', slugs: ['us-income-tax', 'us-401k', 'roth-vs-traditional', 'mortgage', 'college-savings-529', 'retirement-income', 'net-worth'] },
];

// Same category first, then shared keywords: the "next" links on each page.
export function relatedSimulations(entry: CatalogEntry, count = 4): CatalogEntry[] {
  const mates = TRACKS.filter((t) => t.slugs.includes(entry.slug)).flatMap((t) => t.slugs);
  const words = new Set(entry.keywords.map((k) => k.toLowerCase()));
  return SIMULATIONS.filter((other) => other.slug !== entry.slug)
    .map((other, i) => ({ other, i, score: (other.category === entry.category ? 2 : 0) + (mates.includes(other.slug) ? 3 : 0) + other.keywords.filter((k) => words.has(k.toLowerCase())).length * 2 - (other.region !== 'global' && other.region !== entry.region ? 2 : 0) }))
    .sort((a, b) => b.score - a.score || a.i - b.i).slice(0, count).map((x) => x.other);
}

// Ranked search over titles, keywords, and summaries. Every word must match
// somewhere, and a hit in the title counts most.
export function searchSimulations(query: string, list: CatalogEntry[] = SIMULATIONS): CatalogEntry[] {
  const words = query.toLowerCase().split(/[^a-z0-9()&/.-]+/).filter(Boolean);
  if (!words.length) return list;
  return list.flatMap((entry, i) => {
    const title = entry.title.toLowerCase();
    const keys = entry.keywords.map((k) => k.toLowerCase());
    const rest = `${entry.summary} ${CATEGORIES[entry.category].title}`.toLowerCase();
    let score = 0;
    for (const word of words) {
      const hit = title.split(/[^a-z0-9]+/).some((t) => t === word) ? 12 : title.includes(word) ? 8 : keys.some((k) => k === word) ? 10 : keys.some((k) => k.includes(word)) ? 5 : rest.includes(word) ? 2 : 0;
      if (!hit) return [];
      score += hit;
    }
    if (keys.includes(query.trim().toLowerCase())) score += 10;
    return [{ entry, score, i }];
  }).sort((a, b) => b.score - a.score || a.i - b.i).map((x) => x.entry);
}
