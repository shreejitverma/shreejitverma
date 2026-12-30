// Links from one guide to another where the text already names the subject:
// "the capital asset pricing model" in the WACC guide leads to the CAPM page.
// A reader who does not know the term is one click from its explanation, and
// search engines learn how the pages relate.
//
// Phrases are specific on purpose. A common word ("risk", "yield") would
// scatter links that help nobody.

const PHRASES: [phrase: string, slug: string][] = [
  ['Black-Scholes', 'black-scholes'], ['implied volatility', 'implied-volatility'], ['American option', 'american-options'],
  ['volatility surface', 'volatility-smile'], ['skew', 'volatility-smile'], ['Delta hedging', 'delta-hedging'], ['covered call', 'covered-call'],
  ['straddle', 'straddle-strangle'], ['market maker', 'market-making'], ['implementation shortfall', 'optimal-execution'],
  ['expected shortfall', 'var-expected-shortfall'], ['value at risk', 'var-expected-shortfall'], ['GARCH', 'garch-volatility'], ['cointegrated', 'pairs-trading'],
  ['Kelly', 'kelly-criterion'], ['Monte Carlo', 'monte-carlo-simulation'], ['Black-Litterman', 'black-litterman'],
  ['minimum variance', 'efficient-frontier'], ['capital asset pricing model', 'beta-capm'], ['CAPM', 'beta-capm'], ['Sharpe ratio', 'risk-adjusted-returns'],
  ['hedge ratio', 'minimum-variance-hedge'], ['DV01', 'bond-valuation'], ['duration', 'bond-valuation'], ['zero curve', 'yield-curve-bootstrap'],
  ['swaption', 'caps-floors-swaptions'], ['Vasicek', 'short-rate-models'], ['Ho-Lee', 'interest-rate-tree'], ['futures contract', 'forward-futures-pricing'],
  ['futures contracts', 'forward-futures-pricing'], ['index futures', 'forward-futures-pricing'], ['Treasury bill futures', 'forward-futures-pricing'],
  ['covered interest parity', 'interest-rate-parity'], ['bank discount yield', 'bank-discount-yield'], ['bond equivalent yield', 'bond-equivalent-yield'],
  ['effective annual yield', 'effective-annual-yield'], ['holding period yield', 'holding-period-yield'], ['money market yield', 'money-market-yield'],
  ['APY', 'compounding-converter'], ['discounted cash flow', 'dcf-valuation'], ['DCF', 'dcf-valuation'], ['leveraged buyout', 'lbo-model'], ['buyout', 'lbo-model'],
  ['merger', 'merger-model'], ['comparable company', 'comparable-companies'], ['trading comparables', 'comparable-companies'], ['weighted average cost of capital', 'wacc'],
  ['cost of equity', 'wacc'], ['three-statement', 'three-statement-model'], ['initial public offering', 'ipo-pricing'], ['liquidation preference', 'cap-table'],
  ['credit default swap', 'credit-default-swap'], ['default probability', 'credit-default-swap'], ['distance to default', 'merton-credit-model'],
  ['Credit valuation adjustment', 'credit-valuation-adjustment'], ['prepayment', 'mortgage-prepayment-psa'], ['securitization', 'securitization-waterfall'],
  ['economic capital', 'raroc'], ['Net present value', 'capital-budgeting'], ['internal rate of return', 'capital-budgeting'], ['net debt to EBITDA', 'ratio-analysis'],
  ['return on equity', 'dupont-analysis'], ['dividend discount', 'dividend-discount-model'], ['return on invested capital', 'economic-value-added'],
  ['tax shield', 'modigliani-miller'], ['treasury stock method', 'earnings-per-share'], ['free cash flow', 'net-cash-flow'], ['LIFO', 'inventory-valuation'],
  ['MACRS', 'depreciation'], ['t-statistic', 't-test'], ['z-test', 'z-test'], ['F-test', 'f-test'], ['Student t', 'normal-and-t-distributions'],
  ['bell curve', 'normal-and-t-distributions'], ['binomial', 'probability-distributions'], ['regression', 'multiple-regression'], ['refinance', 'mortgage'],
  ['APR', 'loan-payment'], ['incentive fee', 'hedge-fund-fees'], ['XIRR', 'xirr'],
  ['margin call', 'margin-trading'], ['401(k)', 'us-401k'], ['Roth', 'roth-vs-traditional'], ['529 plan', 'college-savings-529'],
  ['certificate of deposit', 'certificate-of-deposit'], ['ladder', 'deposit-schedule-and-ladder'], ['PPF', 'elss-tax-saver'],
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const FIND = new RegExp(`(?<![\\w-])(${[...PHRASES].sort((a, b) => b[0].length - a[0].length).map(([p]) => escape(p)).join('|')})(?![\\w-])`, 'gi');
const TARGET = new Map(PHRASES.map(([phrase, slug]) => [phrase.toLowerCase(), slug]));

export type Segment = string | { text: string; slug: string };

// A linker for one page. It links each target once, at its first mention, up
// to `limit` links, and never links a page to itself.
export function createLinker(self: string, limit = 7): (text: string) => Segment[] {
  const used = new Set([self]);
  return (text) => {
    const out: Segment[] = [];
    let last = 0;
    for (const match of text.matchAll(FIND)) {
      const slug = TARGET.get(match[0].toLowerCase())!;
      if (used.has(slug) || used.size > limit) continue;
      used.add(slug);
      if (match.index > last) out.push(text.slice(last, match.index));
      out.push({ text: match[0], slug });
      last = match.index + match[0].length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  };
}
