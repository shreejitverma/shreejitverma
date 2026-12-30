import type { Guide } from './types';

export const credit: Record<string, Guide> = {
  'credit-default-swap': {
    idea: `A credit default swap is insurance on a borrower. The buyer pays a premium, quoted as a yearly rate and paid quarterly. If the borrower defaults, the seller pays the loss. Unlike ordinary insurance, you do not need to own the bond, so people also use it to take a view.

The price of that insurance is one of the most direct readings of credit risk there is. Assume how much lenders would recover, and you can back out the default probability the market is charging for.`,
    how: `At the fair spread, two streams are equal in value. The premiums are paid only while the borrower survives. The protection is paid only at default, and equals one minus the recovery rate on each dollar insured. Find the default intensity, the yearly rate at which default arrives, that balances the two. The probability of default over any period follows from it.

A quick estimate of the intensity works well: divide the spread by one minus the recovery. This is the credit triangle.

Contracts trade with a standard coupon of 100 or 500 basis points so that they can be netted. When the fair spread differs from the coupon, one side pays the other an upfront amount to make up for it.`,
    example: `The name trades at {in.spread} basis points with an assumed recovery of {in.recovery}. That implies a default intensity of {hazard} a year, against {triangle} from the shortcut, and a {in.t}-year default probability of {pd}.

The standard coupon is only {in.coupon} basis points, less than the fair spread, so the buyer pays {points} of notional upfront, or {abs.up}. If spreads widen by one basis point, the buyer gains about {cs01}. If the company defaulted today, the gain would be {jtd}, which is the payout less that upfront cost.`,
    practice: `Banks buy protection to cut their exposure to a borrower without selling the loan. Funds trade the gap between a bond's spread and its CDS spread, called the basis. Risk systems strip default probabilities from CDS curves to compute counterparty charges.

Read the probabilities with care. They are risk-neutral, and they run well above historical default rates, because investors demand payment for losses that arrive in bad times.`,
    mistakes: [`Quoting the implied probability as a forecast.`, `Changing the recovery assumption without noticing that the implied default probability moves with it.`, `Forgetting counterparty risk. The seller of protection may fail in the same crisis.`, `Assuming every bad event triggers the contract. The legal definition decides, and it has surprised people.`],
  },
  'merton-credit-model': {
    idea: `Picture a company with one debt, due in a year. If its assets are worth more than the debt on that day, shareholders repay and keep the rest. If not, they walk away and lenders take what is left. Shareholders hold a call option on the company, with the debt as the strike.

Robert Merton turned this idea into a model of corporate debt in 1974, and it connects two markets. The share price and its volatility contain information about the chance of default.`,
    how: `Asset value and asset volatility cannot be observed, but equity value and equity volatility can. Two equations link the pairs: the option formula, and a relation between the two volatilities. Solve them together and the hidden numbers appear.

Distance to default is then easy to state. How many standard deviations, on a log scale, separate the expected asset value from the debt? At five, the model sees almost no chance of default. At one, it sees a chance of about one in six.

Lenders have in effect sold the shareholders a put: the right to hand over the company instead of repaying. The credit spread is the extra yield they earn for it.`,
    example: `Equity is worth {in.equity}, moves at {in.sigmaE}, and the company owes {in.debt} in {in.t} year. The model finds assets of {V} with a volatility of only {sV}. The equity is so volatile because the company has borrowed heavily: at market value, debt is {lev} of assets.

Distance to default is {dd}. The implied spread is {spread}, far less than lenders would normally ask of a company this indebted. That is a known weakness: when asset value can only move smoothly, a sudden default is almost impossible over a short horizon.`,
    practice: `The commercial descendant, made famous by KMV and now part of Moody's, keeps the distance to default and replaces the bell curve with a table of what happened to thousands of real companies at each distance. That gives a more realistic default rate at short horizons, but not a market price for the risk.

Traders use the link too. When a company's credit spread and share price disagree, some bet that the gap will close. The risk is that the gap comes from the model.`,
    mistakes: [`Applying it to a bank unchanged. Deposits have no single due date, and borrowing that is normal for a bank would be fatal elsewhere.`, `Entering total debt due over thirty years with a one-year horizon.`, `Reading spreads literally at short maturities.`, `Ignoring that equity volatility rises as the share price falls, which makes the inputs move together.`],
  },
  'credit-valuation-adjustment': {
    idea: `A derivative with a positive value is a promise from someone. If they fail, you may get back only part of it. Credit valuation adjustment is the price of that risk: the amount by which a trade is worth less because the other side might not be there to pay.

Before 2008 many banks treated this as a footnote. During the crisis, by the Basel Committee's estimate, about two-thirds of counterparty losses came from these adjustments moving and only a third from actual defaults.`,
    how: `Three ingredients go in. Exposure is what you would expect to be owed at each future date, averaged over all scenarios, with those where you owe them counted as zero. Default probability comes from the counterparty's credit spread. Loss given default is one minus the recovery.

Multiply them period by period, discount, and add up. The mirror image, DVA, uses what you would owe them and your own chance of default. In both, a default counts only if the other party has not failed first. DVA is a benefit in accounting terms, though a strange one to celebrate.

For a swap that starts at the market rate, exposure has a hump. Uncertainty grows with time, but fewer payments remain, and near the end there is little left to lose.`,
    example: `A {in.t}-year swap on {in.notional}, struck at the market rate, is worth nothing on day one, before any adjustment. Yet the CVA on it is {cva}, because the swap may become valuable later. The benefit of your own default risk is {dva}, so the net adjustment is {net}.

Spread over the life of the trade, the CVA is about {run} a year, which a dealer builds into the rate it quotes. Peak exposure at the {in.pfe} level reaches {peak}, nearly a fifth of notional.`,
    practice: `Large banks run a central CVA desk. It charges each trading desk for the counterparty risk it takes on, then hedges the total with credit default swaps and interest rate trades. Regulators require capital against changes in CVA itself.

The best hedge is to avoid the exposure. Daily collateral shrinks it to the few days needed to close out a failed counterparty, and central clearing does the same for standard trades.`,
    mistakes: [`Computing CVA trade by trade when a netting agreement covers the whole relationship.`, `Assuming exposure and default are unrelated. Buying protection on a country from one of its own banks is the classic wrong-way trade.`, `Using historical default rates. Pricing calls for market-implied ones.`, `Booking DVA as a profit you can spend.`],
  },
};
