// The topic pages at /simulations/topics/<slug>. Each one answers a broader
// question than a single simulation does ("which options calculator do I
// need?"), in what order to learn the subject, and links every tool in it.
//
// `choose` pairs the question a reader has with the simulation that answers
// it. Every simulation of the category must appear there exactly once, which
// tests/unit/simulations-seo.test.ts checks.

import { CATEGORIES, type CategoryId } from './catalog';

export interface Topic {
  heading: string;
  title: string; // <title>, without the site name
  description: string;
  intro: string[];
  choose: [question: string, slug: string][];
  order: string; // how to work through them
}

export const TOPICS: Record<CategoryId, Topic> = {
  options: {
    heading: 'Options Calculators',
    title: 'Options Calculators: Pricing, Greeks, and Strategies',
    description: 'Nine interactive options tools: Black-Scholes, implied volatility, American and exotic options, the volatility smile, delta hedging, and strategies.',
    intro: [
      'An option price depends on five things you can look up and one you cannot: how much the stock will move. Most work with options is about that last number. You infer it from prices, compare it with your own view, and trade the difference.',
      'These tools follow that path. Some price a single option. Others read what the market is saying. The rest show what happens to a position, from a simple covered call to an option hedged every day.',
    ],
    choose: [
      ['What is a European option worth, and how will its price react?', 'black-scholes'],
      ['What volatility does this market price assume?', 'implied-volatility'],
      ['Should I exercise early, and what is that right worth?', 'american-options'],
      ['Why do options on one stock trade at different volatilities?', 'volatility-smile'],
      ['How do I price an option that depends on the path?', 'exotic-options'],
      ['What do I earn if I sell an option and hedge it?', 'delta-hedging'],
      ['How much income can I get from shares I own?', 'covered-call'],
      ['What does it cost to insure a stock?', 'protective-put'],
      ['How do I trade the size of a move and not its direction?', 'straddle-strangle'],
    ],
    order: 'Start with Black-Scholes and change one input at a time until the Greeks feel obvious. Then run the same option backward through implied volatility. Delta hedging ties the two together: it shows that the profit on a hedged option comes from the gap between implied and realized volatility. Leave the smile and the exotics for last.',
  },
  quant: {
    heading: 'Quant Trading and Risk Simulators',
    title: 'Quant Trading Simulators: Market Making, VaR, GARCH, Kelly',
    description: 'Seven models from trading and risk desks: market making, optimal execution, VaR and expected shortfall, GARCH, pairs trading, Kelly sizing, Monte Carlo.',
    intro: [
      'A trading strategy has four parts: an edge, a size, a way to execute, and a limit on what can go wrong. Interviews and textbooks treat them apart. On a desk they are one problem, because a good signal at the wrong size or a high trading cost is a losing strategy.',
      'Each tool here covers one part with a model that desks really start from. Several accept your own price data, which stays in your browser.',
    ],
    choose: [
      ['How should a market maker quote when it already holds inventory?', 'market-making'],
      ['How fast should I trade a large order?', 'optimal-execution'],
      ['How much could this position lose on a bad day?', 'var-expected-shortfall'],
      ['How volatile will the next few weeks be?', 'garch-volatility'],
      ['Do these two stocks really move together?', 'pairs-trading'],
      ['How much should I bet when I have an edge?', 'kelly-criterion'],
      ['What range of prices should I prepare for?', 'monte-carlo-simulation'],
    ],
    order: 'Begin with Monte Carlo paths, since every other model assumes something about how prices move. Use Kelly to see why size matters as much as edge. Pairs trading then puts a signal, a rule, and a cost together in one backtest. Market making and optimal execution are the two sides of the same trade: one is paid for liquidity and the other pays for it.',
  },
  rates: {
    heading: 'Bond and Interest Rate Calculators',
    title: 'Bond and Interest Rate Calculators: Curves, Swaps, Options',
    description: 'Six fixed income tools: bond price and duration, yield curve bootstrapping, SOFR swaps, caps and swaptions, Vasicek and CIR, and a rate tree.',
    intro: [
      'Fixed income looks complicated because there are so many products. Underneath there is one idea: a payment on a future date is worth less today, and the yield curve says how much less. Bonds, swaps, and swaptions are different ways to package those payments.',
      'These tools start from a single bond, build the curve, and then use it. For bonds, swaps, and swaptions, risk is shown the way a desk quotes it, as the money gained or lost for each basis point.',
    ],
    choose: [
      ['What is this bond worth, and how sensitive is it to yields?', 'bond-valuation'],
      ['What are the zero and forward rates behind the par curve?', 'yield-curve-bootstrap'],
      ['What is my swap worth today?', 'interest-rate-swap'],
      ['What does it cost to cap a floating rate, or to buy the option to swap?', 'caps-floors-swaptions'],
      ['How do interest rates move over years?', 'short-rate-models'],
      ['How is a rate model drawn as a tree?', 'interest-rate-tree'],
    ],
    order: 'Learn duration and DV01 on one bond first. Bootstrap a curve next, because the swap needs it. Once a swap at the par rate being worth zero makes sense to you, options on swaps are a small step. The short-rate models and the tree show how rates can move, which is what a price depends on when a product has a choice built in.',
  },
  banking: {
    heading: 'Investment Banking Models',
    title: 'Investment Banking Models: DCF, LBO, Merger, Comps, WACC',
    description: 'Eight models an analyst builds by hand: three-statement, WACC, DCF, comparable companies, merger, LBO, IPO, and cap table. No spreadsheet needed.',
    intro: [
      'Investment banking analysts value the same company several ways, because each method can be wrong in its own way. A DCF depends on a forecast. Comparable companies depend on the market being right about the neighbors. An LBO depends on what lenders allow. Where the answers overlap, you have a range you can defend.',
      'These models work like the spreadsheets, with the main lines shown. They are quick to change, so they suit learning, interviews, and a first check of a deal. Several also answer the question a senior banker asks next, such as what growth the current price assumes.',
    ],
    choose: [
      ['How do the three financial statements fit together?', 'three-statement-model'],
      ['What return must this company earn for its investors?', 'wacc'],
      ['What is the business worth on its own cash flow?', 'dcf-valuation'],
      ['What are similar companies worth?', 'comparable-companies'],
      ['Will this acquisition raise earnings per share?', 'merger-model'],
      ['How much could a private equity buyer pay?', 'lbo-model'],
      ['What does going public raise, and what does it cost?', 'ipo-pricing'],
      ['Who gets what when a startup is sold?', 'cap-table'],
    ],
    order: 'Follow the order an analyst learns them. Build the three statements, find the WACC, and feed both into a DCF. Check the result against comparable companies. The merger model and the LBO reuse everything before them, with a second company in one and a stack of debt in the other.',
  },
  credit: {
    heading: 'Credit Risk Calculators',
    title: 'Credit Risk Calculators: CDS, Merton, CVA, RAROC, Tranches',
    description: 'Six credit models: default probability from CDS spreads, the Merton model, CVA, mortgage prepayment, a tranche waterfall, and loan pricing with RAROC.',
    intro: [
      'Credit risk comes down to three numbers: the chance of default, how much you are owed at that moment, and how much you lose. The models here differ in where they find the first one. A CDS spread gives the market’s answer. The Merton model reads it from the share price. A bank uses its own records.',
      'The last two tools deal with pools of loans, where the questions are how soon the money comes back and who takes the first loss.',
    ],
    choose: [
      ['What default probability does the market charge for?', 'credit-default-swap'],
      ['What does the share price say about default?', 'merton-credit-model'],
      ['What if the other side of my derivative fails?', 'credit-valuation-adjustment'],
      ['Does this loan pay for the capital it uses?', 'raroc'],
      ['What happens to mortgage bonds when borrowers refinance?', 'mortgage-prepayment-psa'],
      ['Which investor takes the first loss in a securitization?', 'securitization-waterfall'],
    ],
    order: 'Start with the credit default swap, since default probability and recovery appear in every other model except the mortgage pool. Compare its answer with the Merton model for the same company. CVA then applies the same default curve to a derivative. The waterfall and the mortgage pool can be read on their own.',
  },
  portfolio: {
    heading: 'Portfolio Calculators',
    title: 'Portfolio Calculators: Efficient Frontier, Sharpe, Beta, Hedging',
    description: 'Six portfolio tools: two-asset risk, the efficient frontier, Black-Litterman, beta and CAPM, risk-adjusted returns, and the minimum variance hedge.',
    intro: [
      'Putting assets together changes risk in a way that adding up their separate risks does not show. That is the whole subject of portfolio theory, and one number does most of the work: correlation.',
      'These tools go from two assets to many, then ask the questions that come after: whether a manager added anything, how much market risk a stock carries, and how to take some of it off.',
    ],
    choose: [
      ['How much does diversification help with two assets?', 'two-asset-portfolio'],
      ['Which mix gives the best return for its risk?', 'efficient-frontier'],
      ['How do I use my own views without wild weights?', 'black-litterman'],
      ['How much market risk does this stock carry?', 'beta-capm'],
      ['Did this fund beat its benchmark after risk?', 'risk-adjusted-returns'],
      ['How many futures do I need to hedge?', 'minimum-variance-hedge'],
    ],
    order: 'Move the correlation slider in the two-asset tool until you can guess the result. Then open the efficient frontier and change one expected return by a point: the weights jump, which is the problem Black-Litterman was built to fix. Beta and risk-adjusted returns are for judging a portfolio that already exists.',
  },
  corporate: {
    heading: 'Corporate Finance Calculators',
    title: 'Corporate Finance Calculators: NPV, Ratios, EVA, Valuation',
    description: 'Sixteen tools for corporate finance and accounting: NPV and IRR, financial ratios, DuPont, dividend models, EPS, EVA, Z-score, depreciation, and HHI.',
    intro: [
      'Corporate finance asks three questions. Which projects deserve money? How should the company pay for them? And do the accounts show that it is working? The tools below work on those questions, on what a share is worth, and on the accounting rules that feed both.',
      'They follow the CFA and MBA curriculum closely, so the terms match what you will see in a textbook, and the US tax rules where they matter are current.',
    ],
    choose: [
      ['Which projects should we fund?', 'capital-budgeting'],
      ['Does more debt make the company worth more?', 'modigliani-miller'],
      ['Is the business earning more than its capital costs?', 'economic-value-added'],
      ['Is the company in better shape than last year?', 'ratio-analysis'],
      ['Where does return on equity come from?', 'dupont-analysis'],
      ['What are the dividends worth when growth slows in stages?', 'dividend-discount-model'],
      ['What growth does the share price assume?', 'gordon-growth-model'],
      ['How much of the price is a bet on growth?', 'pvgo'],
      ['What are basic and diluted earnings per share?', 'earnings-per-share'],
      ['Is this company likely to go bankrupt?', 'altman-z-score'],
      ['Is this cheap stock getting stronger?', 'piotroski-f-score'],
      ['Where did the cash go?', 'net-cash-flow'],
      ['What did the goods we sold cost?', 'inventory-valuation'],
      ['Should this inventory be written down?', 'net-realizable-value'],
      ['How is an asset written off, for books and for tax?', 'depreciation'],
      ['Would regulators object to this merger?', 'market-concentration-hhi'],
    ],
    order: 'Take NPV first, because every valuation here is an NPV in other clothes. The Gordon growth model is the shortest one, and the dividend discount model adds stages to it. On the accounting side, go from the cash flow statement to the ratios and then to DuPont, which explains why the ratios moved.',
  },
  statistics: {
    heading: 'Statistics Calculators',
    title: 'Statistics Calculators: T-Test, Z-Test, Chi-Square, Regression',
    description: 'Seven statistics tools with charts: z-test, t-test, chi-square, F-test and ANOVA, normal and t distributions, binomial and Poisson, and regression.',
    intro: [
      'A statistical test answers one question: could chance alone have produced this? Which test to use depends on what you measured. Averages, counts, and spreads each have their own.',
      'The test tools show the distribution with your result marked on it and the rejection region shaded, so you can see how far out the result falls. Most examples come from trading and business.',
    ],
    choose: [
      ['Is this average or conversion rate different, with a large sample?', 'z-test'],
      ['Is this average different, with a small sample?', 't-test'],
      ['Are these two categories related?', 'chi-square-test'],
      ['Do these groups differ in spread, or in their averages?', 'f-test'],
      ['How likely is a value this extreme?', 'normal-and-t-distributions'],
      ['How likely is this many events?', 'probability-distributions'],
      ['Which of several factors explains the result?', 'multiple-regression'],
    ],
    order: 'Look at the normal and t distributions first, since the tests are areas under those curves. Learn the z-test, then the t-test, and notice how the gap between them closes as the sample grows. Regression comes last. It uses the t-test for each coefficient and the F-test for the whole model.',
  },
  money: {
    heading: 'Yield, Futures, and FX Calculators',
    title: 'Yield, Futures, and FX Calculators: T-Bills to Forwards',
    description: 'Twelve tools for money markets and currencies: T-bill and money market yields, APR to APY, futures fair value, FX forwards, and interest rate parity.',
    intro: [
      'The money market quotes one return in five ways. A bill, a deposit, and a repo at the same number do not pay the same, because the quotes differ in what they divide by, how many days they count, and whether they compound. The first group of tools converts between them.',
      'The second group is about price today against price later. Futures and currency forwards look like forecasts. They are arithmetic: the cost of holding something until the delivery date.',
    ],
    choose: [
      ['How do I compare any two short-term yields?', 'yield-converter'],
      ['What does a return over some days come to in a year?', 'holding-period-yield'],
      ['What do I really earn over a full year?', 'effective-annual-yield'],
      ['How does a bill compare with a bond?', 'bond-equivalent-yield'],
      ['What is an actual/360 rate worth?', 'money-market-yield'],
      ['What does a T-bill quoted at a discount yield?', 'bank-discount-yield'],
      ['I know what I paid and got back. What was the yield?', 'purchase-price-yields'],
      ['What do I pay for a bill quoted at 95.80?', 'quoted-price-yields'],
      ['How does an APR become an APY?', 'compounding-converter'],
      ['What should this futures contract cost?', 'forward-futures-pricing'],
      ['What rate can I lock in for a currency deal?', 'currency-forward'],
      ['Is there an arbitrage between two currencies?', 'interest-rate-parity'],
    ],
    order: 'Use the compounding converter until APR and APY no longer confuse you, then open the yield converter, which does the same for money market quotes. The single-yield pages explain each convention in detail when you need one. For forwards, read futures first: the currency forward and interest rate parity are the same argument with two interest rates.',
  },
  loans: {
    heading: 'Loan and Mortgage Calculators',
    title: 'Loan and Mortgage Calculators: Payment, Payoff, True Cost',
    description: 'Four borrowing tools: a full US mortgage payment, an amortization schedule with extra payments, any loan’s payment and APR, and the cost of a pause.',
    intro: [
      'The monthly payment is the number a lender advertises and the least useful one for comparing loans. A longer term always lowers it, and always costs more. What matters is the total interest, the true rate after fees, and how fast the balance falls.',
      'Between them, these tools show all three. None of them asks for your name or sends your numbers anywhere, so you can try an offer in private before you talk to a lender.',
    ],
    choose: [
      ['What will a US home cost me each month, all in?', 'mortgage'],
      ['How much do extra payments save?', 'loan-amortization'],
      ['What is the payment and the true rate on this loan?', 'loan-payment'],
      ['What does skipping payments really cost?', 'loan-deferment'],
    ],
    order: 'Start with the loan payment tool to see how term and fees change the true cost. The amortization schedule then shows why early payments are mostly interest, and what an extra payment does about it. The mortgage tool adds what a US homeowner pays on top.',
  },
  investing: {
    heading: 'Investing, Retirement, and Tax Calculators',
    title: 'Investing, Retirement, and Tax Calculators for the US and India',
    description: 'Nineteen personal finance tools: paycheck tax, 401(k), Roth, 529, retirement odds, CAGR, XIRR, CDs, margin, and EPF, SSY, ELSS, and TDS for India.',
    intro: [
      'Most money decisions depend on a few forces that work slowly: compounding, fees, tax, and inflation. They are hard to judge by feel, and easy to see on a chart that covers thirty years.',
      'The tools use the actual rules. The US income tax and 401(k) pages follow the IRS figures for 2026 and 2027. The Indian pages follow the Income-tax Act 2025 and the wage ceiling in force from September 2026. The retirement and lump sum tools show a range of outcomes, not a single comforting number.',
    ],
    choose: [
      ['What is my take-home pay in the US?', 'us-income-tax'],
      ['Am I getting my full 401(k) match?', 'us-401k'],
      ['Should I choose Roth or traditional?', 'roth-vs-traditional'],
      ['How much should I save for college?', 'college-savings-529'],
      ['Will my savings last through retirement?', 'retirement-income'],
      ['Where do I stand financially?', 'net-worth'],
      ['What might a one-time investment grow to?', 'lump-sum-growth'],
      ['What did I earn on money added at different times?', 'xirr'],
      ['What was the average yearly growth?', 'cagr'],
      ['What did I make on this stock after tax?', 'stock-profit-loss'],
      ['What does a split do to my shares?', 'stock-split'],
      ['At what price do I get a margin call?', 'margin-trading'],
      ['What does a CD or fixed deposit pay?', 'certificate-of-deposit'],
      ['Should I build a CD ladder?', 'deposit-schedule-and-ladder'],
      ['What do hedge fund fees leave me with?', 'hedge-fund-fees'],
      ['What will an EPF account hold at retirement?', 'employees-provident-fund'],
      ['What does Sukanya Samriddhi pay at maturity?', 'sukanya-samriddhi-yojana'],
      ['Is an ELSS fund worth it for the tax saving?', 'elss-tax-saver'],
      ['How much TDS must I deduct in India?', 'tds-india'],
    ],
    order: 'If you live in the US, work from the paycheck outward: income tax, the 401(k) match, then Roth or traditional. Use the retirement calculator once those are set, and look at how often the plan fails, not at the average. To judge investments you already hold, use XIRR when money moved in and out, and CAGR when it did not.',
  },
};

export const TOPIC_IDS = Object.keys(TOPICS) as CategoryId[];
export const findTopic = (slug: string): CategoryId | undefined => TOPIC_IDS.find((id) => CATEGORIES[id].slug === slug);
