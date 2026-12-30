// What each simulation is called in search results. `catalog.ts` holds the
// short names used inside the site; people search for the job ("bond price
// calculator"), so the page title and heading use that wording instead.
//
// Rules: the part before the colon is the page's <h1>. Every description is
// written for its page and names what sets it apart; a shared ending on a
// hundred pages is boilerplate, which search engines rewrite or ignore. Keep
// it under 160 characters, or results cut it off.

export const SEARCH: Record<string, [title: string, description: string]> = {
  // Options
  'black-scholes': ['Black-Scholes Calculator: Option Price and Greeks', 'Price European calls and puts and see delta, gamma, vega, theta, and rho at once. Charts show how the price, delta, and gamma change with the stock price.'],
  'implied-volatility': ['Implied Volatility Calculator: From Option Price to IV', 'Enter an option price to get its implied volatility, the expected daily move, and the value of the option under your own volatility forecast.'],
  'american-options': ['American Option Calculator: Binomial Tree Pricing', 'Price American calls and puts on a binomial tree. See the early exercise boundary, the premium over a European option, and when to exercise.'],
  'volatility-smile': ['Volatility Smile Calculator: SVI Model and Arbitrage Check', 'Shape an SVI volatility smile, test it for butterfly arbitrage, and read the risk reversal, the butterfly, and the implied return distribution.'],
  'exotic-options': ['Exotic Option Calculator: Asian, Barrier, Lookback, Digital', 'Monte Carlo prices with a confidence interval for Asian, barrier, lookback, and digital options, compared with the plain option.'],
  'delta-hedging': ['Delta Hedging Simulator: P&L of a Hedged Option', 'Sell or buy an option, hedge it along simulated paths, and see how implied against realized volatility, costs, and timing decide the profit.'],
  'covered-call': ['Covered Call Calculator: Income, Break-Even, Max Profit', 'Work out the premium, the return if called, the break-even, and the chance of assignment before you sell a call against your shares.'],
  'protective-put': ['Protective Put Calculator: Cost and Floor of a Hedge', 'See what it costs to insure a stock with a put, the most you can lose, the new break-even, and the yearly cost if you keep renewing it.'],
  'straddle-strangle': ['Straddle and Strangle Calculator: Break-Evens and P&L', 'Find both break-even prices, the probability of profit, and the daily time decay of a long or short straddle or strangle.'],
  // Quant trading and risk
  'market-making': ['Market Making Simulator: Avellaneda-Stoikov Model', 'Quote both sides of a market with inventory-aware spreads. Compare profit, risk, and closing inventory with plain symmetric quotes.'],
  'optimal-execution': ['Optimal Execution Calculator: Almgren-Chriss Schedule', 'Split a large order into the best schedule between market impact and timing risk, with expected cost in basis points and the efficient frontier.'],
  'var-expected-shortfall': ['VaR Calculator: Value at Risk and Expected Shortfall', 'Historical, normal, and Student t VaR and expected shortfall side by side, FRTB liquidity horizons, and a Kupiec backtest. Use your own returns.'],
  'garch-volatility': ['GARCH Calculator: Fit and Forecast Volatility Online', 'Fit GARCH(1,1) or GJR-GARCH to returns by maximum likelihood, then read alpha, beta, persistence, half-life, and a volatility forecast.'],
  'pairs-trading': ['Pairs Trading Simulator: Cointegration Test and Backtest', 'Test two price series for cointegration, get the hedge ratio and half-life, and backtest a z-score strategy out of sample with trading costs.'],
  'kelly-criterion': ['Kelly Criterion Calculator: Optimal Bet and Position Size', 'Find the Kelly fraction for a bet or an investment, the growth it gives, and how half Kelly changes the risk of losing half your money.'],
  'monte-carlo-simulation': ['Monte Carlo Stock Simulator: Price Paths and Odds', 'Simulate thousands of stock price paths with drift, volatility, and optional jumps. Get percentiles and the odds of reaching a target price.'],
  // Portfolio
  'black-litterman': ['Black-Litterman Calculator: Combine Market and Your Views', 'Start from market-implied returns, add your own views with a confidence level, and get portfolio weights, tracking error, and Sharpe ratio.'],
  'efficient-frontier': ['Efficient Frontier Calculator: Optimal Portfolio Weights', 'Plot the efficient frontier for your assets and find the maximum Sharpe and minimum variance portfolios, with the effect of forecast errors.'],
  'beta-capm': ['Beta Calculator: CAPM Expected Return and Alpha', 'Estimate a stock’s beta from returns with its confidence interval, then the CAPM required return and alpha. Paste your own prices.'],
  'risk-adjusted-returns': ['Sharpe Ratio Calculator: Sortino, Treynor, Alpha, M2', 'Compare a portfolio with its benchmark on Sharpe, Sortino, Treynor, Jensen’s alpha, M2, information ratio, and maximum drawdown.'],
  'two-asset-portfolio': ['Two-Asset Portfolio Calculator: Risk, Return, Correlation', 'See how correlation changes the volatility of a two-asset mix, find the minimum variance weights, and measure the value at risk.'],
  'minimum-variance-hedge': ['Hedge Ratio Calculator: Futures Contracts to Hedge', 'Turn volatility and correlation into the minimum variance hedge ratio, the number of futures contracts, and how much risk the hedge removes.'],
  // Rates
  'bond-valuation': ['Bond Price Calculator: Yield, Duration, Convexity, DV01', 'Clean and dirty price, yield to maturity and to call, modified duration, convexity, and DV01 for any coupon bond, with a price-yield chart.'],
  'yield-curve-bootstrap': ['Yield Curve Bootstrapping Calculator: Zero and Forward Rates', 'Turn par yields into discount factors, zero rates, and forward rates, and see why the forward curve shows every kink.'],
  'interest-rate-swap': ['Interest Rate Swap Calculator: Value, Par Rate, DV01', 'Value a fixed-for-floating SOFR swap from a zero curve. Get the par swap rate, DV01, annuity, and every cash flow of both legs.'],
  'caps-floors-swaptions': ['Swaption, Cap, and Floor Calculator: Black-76 and Bachelier', 'Price caps, floors, and swaptions with normal or lognormal volatility, with forward DV01, vega, and the value in basis points.'],
  'short-rate-models': ['Vasicek and CIR Model Simulator: Short Rate Paths', 'Simulate mean-reverting interest rates and get the zero curve, the spread of rates at the horizon, and the probability of negative rates.'],
  'interest-rate-tree': ['Interest Rate Tree Calculator: Binomial Short Rates', 'Build a recombining short-rate tree with drift and decaying volatility, and read the rate, mean, and spread at every step.'],
  // Money markets and FX
  'forward-futures-pricing': ['Futures Price Calculator: Cost of Carry and Arbitrage', 'Find the fair futures price from spot, financing, dividends, storage, and convenience yield, plus the arbitrage profit and margin calls.'],
  'currency-forward': ['FX Forward Calculator: Forward Rate and Forward Points', 'Turn a spot rate and two interest rates into an outright forward and points in pips, using the day count each currency really uses.'],
  'interest-rate-parity': ['Interest Rate Parity Calculator: Covered Arbitrage Profit', 'Check whether a quoted FX forward matches covered interest parity, and follow the arbitrage step by step when it does not.'],
  'yield-converter': ['Money Market Yield Converter: HPY, EAY, BEY, MMY, BDY', 'Enter any one of five yield quotes and get the other four, so that a T-bill, a CD, and a repo rate can be compared on the same basis.'],
  'holding-period-yield': ['Holding Period Yield Calculator: Annualize Any Return', 'Turn the return over any number of days into an effective annual, bond equivalent, money market, and bank discount yield.'],
  'effective-annual-yield': ['Effective Annual Yield Calculator: EAY to Other Yields', 'Convert an effective annual yield or APY into the holding period return and the yields quoted for bills, bonds, and deposits.'],
  'bond-equivalent-yield': ['Bond Equivalent Yield Calculator: BEY to Annual Yield', 'Convert a semiannual bond equivalent yield into an effective annual yield, a money market yield, and a T-bill discount rate.'],
  'money-market-yield': ['Money Market Yield Calculator: Actual/360 Conversion', 'Convert a simple actual/360 rate, as used for deposits, repo, and SOFR, into effective annual and bond equivalent yields.'],
  'bank-discount-yield': ['T-Bill Yield Calculator: Bank Discount Rate to True Yield', 'Convert a Treasury bill’s bank discount rate into the return you really earn, and see why the quoted rate always looks lower.'],
  'purchase-price-yields': ['Yield Calculator From Purchase Price and Days Held', 'Enter what you paid, what you received, and the days between to get five yield measures, from holding period to effective annual.'],
  'quoted-price-yields': ['T-Bill Price Calculator: Index Quote to Invoice Price', 'Turn a price quoted as 100 minus the discount rate into the invoice price of the bill, the discount in dollars, and its true yield.'],
  'compounding-converter': ['Compounding Calculator: APR to APY at Any Frequency', 'Convert a rate between annual, semiannual, monthly, daily, and continuous compounding, and see its growth against simple interest.'],
  // Investment banking
  'dcf-valuation': ['DCF Calculator: Discounted Cash Flow Valuation Model', 'Forecast free cash flow, set a terminal value, and get enterprise value and value per share, plus the growth today’s price assumes.'],
  'lbo-model': ['LBO Calculator: Leveraged Buyout Model With IRR and MOIC', 'Model sources and uses, two debt tranches, and a cash sweep. Get sponsor IRR, MOIC, the value bridge, and the highest price that works.'],
  'merger-model': ['Merger Model Calculator: Accretion and Dilution Analysis', 'Combine two companies and see EPS accretion or dilution, the synergies needed to break even, pro forma ownership, and price sensitivity.'],
  'comparable-companies': ['Comparable Company Analysis: Multiples and Football Field', 'Enter peer companies to get EV/EBITDA, EV/revenue, and P/E medians, the value per share each implies, and a football field chart.'],
  wacc: ['WACC Calculator: Cost of Capital With Relevered Beta', 'Unlever peer betas, relever at your target debt, and get the cost of equity, after-tax cost of debt, and WACC at every leverage level.'],
  'three-statement-model': ['Three-Statement Model: Linked Income, Balance, Cash Flow', 'Change growth, margins, or working capital and watch the income statement, balance sheet, cash flow, and revolver move together.'],
  'ipo-pricing': ['IPO Calculator: Proceeds, Greenshoe, Money Left on Table', 'Work out net proceeds, underwriting fees, dilution, and the first-day gain that goes to new investors, with the greenshoe included.'],
  'cap-table': ['Cap Table Calculator: Dilution and Exit Waterfall', 'Model funding rounds, option pools, and liquidation preferences to see what founders and each investor receive at any exit price.'],
  // Credit
  'credit-default-swap': ['CDS Calculator: Default Probability From Credit Spread', 'Turn a CDS spread and a recovery rate into hazard rates and default probabilities, the upfront payment, CS01, and jump to default.'],
  'merton-credit-model': ['Merton Model Calculator: Distance to Default', 'Use equity value, volatility, and debt to solve for asset value, distance to default, default probability, and the credit spread.'],
  'credit-valuation-adjustment': ['CVA Calculator: Counterparty Credit Risk on a Swap', 'Simulate the exposure of an interest rate swap and price CVA and DVA, with expected exposure, PFE, and the running spread.'],
  'mortgage-prepayment-psa': ['MBS Calculator: PSA Prepayment, WAL, and Price', 'Project mortgage pool cash flows at any PSA speed. Get average life, price, and duration, and compare life and price at different speeds.'],
  'securitization-waterfall': ['Securitization Waterfall Model: Senior, Mezzanine, Equity', 'Run a loan pool through three tranches. Get the IRR of each, and the default rate at which the senior and mezzanine first take a loss.'],
  raroc: ['RAROC Calculator: Risk-Adjusted Return on a Loan', 'Charge a loan for funding, costs, expected loss, and capital, then see its RAROC, economic profit, and the lowest rate that clears the hurdle.'],
  // Corporate finance
  'capital-budgeting': ['NPV and IRR Calculator: Compare Projects on a Budget', 'Get NPV, IRR, MIRR, payback, and profitability index for up to ten projects, and the set that adds the most value within a budget.'],
  'ratio-analysis': ['Financial Ratio Calculator: 28 Ratios With Trends', 'Enter two years of statements to get profitability, liquidity, solvency, and activity ratios, and see which improved.'],
  'dupont-analysis': ['DuPont Analysis Calculator: Three- and Five-Step ROE', 'Split return on equity into margin, turnover, and leverage, with the tax and interest burdens, to see where the return comes from.'],
  'dividend-discount-model': ['Dividend Discount Model Calculator: Multi-Stage DDM', 'Value a stock from its dividends through up to three growth stages and a terminal rate, with a grid of growth and return assumptions.'],
  'gordon-growth-model': ['Gordon Growth Model Calculator: Constant-Growth DDM', 'Value a stock from its dividend, growth, and required return, or work backward to the growth rate its market price assumes.'],
  pvgo: ['PVGO Calculator: Present Value of Growth Opportunities', 'Split a share price into the value of today’s earnings and the growth being paid for, and test whether that growth creates value.'],
  'economic-value-added': ['EVA Calculator: Economic Value Added and ROIC Spread', 'Subtract the full cost of capital from operating profit after tax to see whether a business creates value, now and over time.'],
  'modigliani-miller': ['Modigliani-Miller Calculator: Capital Structure and Value', 'Compare firm value, cost of equity, and WACC at any debt level with no taxes, with taxes, and with the cost of financial distress.'],
  'earnings-per-share': ['EPS Calculator: Basic and Diluted Earnings per Share', 'Weighted average shares, options by the treasury stock method, and convertibles by the if-converted method, tested for dilution in order.'],
  'altman-z-score': ['Altman Z-Score Calculator: Bankruptcy Risk', 'Score a public, private, or service company with the right version of the Z-score, and see which of its ratios drives the result.'],
  'piotroski-f-score': ['Piotroski F-Score Calculator: Nine Tests of Quality', 'Check two years of figures against Piotroski’s nine signals of profitability, balance sheet strength, and efficiency.'],
  'net-cash-flow': ['Cash Flow Calculator: Statement and Free Cash Flow', 'Go from net income to operating, investing, and financing cash flow, free cash flow, and months of runway for a young company.'],
  'inventory-valuation': ['FIFO and LIFO Calculator: Inventory Cost and COGS', 'Compare cost of goods sold, closing inventory, gross profit, and tax under FIFO, LIFO, and average cost for the same purchases.'],
  'net-realizable-value': ['Net Realizable Value Calculator: Inventory Write-Down', 'Compare cost with what sound and damaged units will really bring in, and find the write-down and the value to carry on the books.'],
  depreciation: ['Depreciation Calculator: Straight Line, MACRS, and Bonus', 'Build a yearly schedule under five book methods or MACRS with bonus depreciation, and see what the tax savings are worth today.'],
  'market-concentration-hhi': ['HHI Calculator: Herfindahl Index and Merger Test', 'Enter market shares to get the HHI, the change from a merger, and whether it crosses the 2023 US Merger Guidelines thresholds.'],
  // Statistics
  'z-test': ['Z-Test Calculator: Means, Proportions, and A/B Tests', 'Run one- and two-sample z-tests for means or proportions, with the p-value, confidence interval, and rejection region on a chart.'],
  't-test': ['T-Test Calculator: One-Sample, Paired, and Welch', 'Get the t-statistic, p-value, degrees of freedom, confidence interval, and effect size from summary figures.'],
  'chi-square-test': ['Chi-Square Calculator: Independence and Goodness of Fit', 'Test a contingency table, a set of expected counts, or a variance, and see which cells contribute most to the result.'],
  'f-test': ['F-Test Calculator: Compare Variances and One-Way ANOVA', 'Compare the variances of two samples or the means of several groups, with the F-statistic, critical value, and p-value.'],
  'normal-and-t-distributions': ['Normal Distribution Calculator: Z-Scores and Student t', 'Find probabilities and percentiles for the normal and t distributions, with the area shaded and the tails compared.'],
  'probability-distributions': ['Binomial and Poisson Calculator: Probability Distributions', 'Exact and cumulative probabilities for Bernoulli, binomial, Poisson, and exponential distributions, with charts.'],
  'multiple-regression': ['Multiple Regression Calculator: OLS With Diagnostics', 'Regress one series on several others. Get coefficients, t-statistics, R-squared, VIF, and Durbin-Watson, on your data or a sample.'],
  // Loans
  mortgage: ['US Mortgage Calculator: PITI, PMI, Points, Refinancing', 'The full monthly payment with property tax, insurance, and PMI, plus debt-to-income ratios and whether points or a refinance pay off.'],
  'loan-amortization': ['Loan Amortization Calculator With Extra Payments', 'See every payment split into interest and principal, and how much time and interest an extra monthly payment saves.'],
  'loan-payment': ['Loan Payment Calculator: EMI, Total Interest, and APR', 'Find the installment on a car, personal, or home loan, the total interest, and the true APR once fees are counted.'],
  'loan-deferment': ['Loan Deferment Calculator: The Real Cost of a Pause', 'See how interest grows while payments stop, and compare a longer loan with a higher payment once they start again.'],
  // Investing and tax
  'hedge-fund-fees': ['Hedge Fund Fee Calculator: 2 and 20, Hurdle, High-Water Mark', 'Split a fund’s return into management fee, incentive fee, and what investors keep, under hard or soft hurdles.'],
  'retirement-income': ['Retirement Calculator: Will Your Savings Last?', 'Test a savings and spending plan against a thousand simulated markets, and see how often the money lasts to the age you choose.'],
  'net-worth': ['Net Worth Calculator: Assets, Debts, and Projection', 'Add up what you own and owe, check your cash cushion and debt ratios, and project your net worth over the years ahead.'],
  'lump-sum-growth': ['Lump Sum Investment Calculator: Range of Outcomes', 'See the likely range for a one-time investment after fees, the median after tax and inflation, and how investing in installments compares.'],
  xirr: ['XIRR Calculator: Annual Return on Irregular Cash Flows', 'Enter dated deposits and withdrawals to get the XIRR, the money multiple, and how it compares with a benchmark return.'],
  cagr: ['CAGR Calculator: Compound Annual Growth Rate', 'Get the yearly growth rate between two values, after inflation if you like, with the doubling time and the simple average for contrast.'],
  'stock-profit-loss': ['Stock Profit Calculator: Gain After Tax and Fees', 'Work out the profit on a trade after commissions, dividends, and US capital gains tax, and the gain left in unsold shares.'],
  'stock-split': ['Stock Split Calculator: Shares, Price, and Cost Basis', 'See your shares, price, cost basis, and option contracts after a forward or reverse split, including cash for a fraction.'],
  'margin-trading': ['Margin Call Calculator: Leverage, Interest, Trigger Price', 'Find the price that triggers a margin call on a long or short position, and what borrowing does to your return.'],
  'certificate-of-deposit': ['CD Calculator: APY, Maturity Value, Early Withdrawal', 'Work out what a CD or fixed deposit pays at maturity, its APY, and whether breaking it early beats a savings account.'],
  'deposit-schedule-and-ladder': ['CD Ladder Calculator: Yearly Schedule and Comparison', 'Build a CD ladder, see what matures each year, and compare it with one long deposit if rates rise, fall, or stay flat.'],
  'us-income-tax': ['US Paycheck and Income Tax Calculator for 2026 and 2027', 'Federal brackets, FICA, state tax, and capital gains in one place. See take-home pay, the effective rate, and tax on the next dollar.'],
  'us-401k': ['401(k) Calculator: Employer Match and IRS Limits', 'Project a 401(k) to retirement under the IRS limits for 2026 and 2027, and see what missing the match or paying high fees costs.'],
  'roth-vs-traditional': ['Roth vs Traditional Calculator: IRA and 401(k)', 'Compare after-tax value at retirement and find the future tax rate at which a Roth and a traditional account come out even.'],
  'college-savings-529': ['529 Plan Calculator: College Cost and Monthly Savings', 'Project the cost of college and your 529 balance, the monthly amount that closes the gap, and the tax the plan saves.'],
  'sukanya-samriddhi-yojana': ['Sukanya Samriddhi Yojana Calculator: SSY Maturity Value', 'Work out the maturity amount, interest, and yearly schedule of an SSY account at the current rate, and its value in today’s rupees.'],
  'employees-provident-fund': ['EPF Calculator: Provident Fund Balance at Retirement', 'Project an EPF balance with raises, the EPS pension split under the 2026 wage ceiling, and voluntary contributions.'],
  'elss-tax-saver': ['ELSS Calculator: SIP Returns, Tax Saved, and Lock-In', 'Project a monthly or one-time ELSS investment, the deduction it earns, the tax on gains, and when the first and last units unlock.'],
  'tds-india': ['TDS Calculator: Rates and Limits Under Section 393', 'Check whether tax must be deducted on a payment in India, at what rate, and how much, under the Income-tax Act 2025.'],
};

export const searchTitle = (slug: string): string => SEARCH[slug][0];
export const searchDescription = (slug: string): string => SEARCH[slug][1];
// "Black-Scholes Calculator: Option Price and Greeks" -> "Black-Scholes Calculator"
export const pageHeading = (slug: string): string => searchTitle(slug).split(': ')[0];
