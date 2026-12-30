import type { Guide } from './types';

export const portfolio: Record<string, Guide> = {
  'efficient-frontier': {
    idea: `Two risky investments can make a safer portfolio than either one alone, as long as they do not move too closely together. Harry Markowitz turned that observation into a method in 1952: for each level of return, find the mix with the least risk. Plot those mixes and you get a curve. The part that starts at the safest mix and rises from there is the efficient frontier.

Every portfolio below the frontier is wasteful. Another mix offers a higher expected return for no more risk.`,
    how: `The inputs are an expected return and a volatility for each asset, and a correlation for each pair. The optimizer searches the weights. Add cash at the risk-free rate and one portfolio stands out, the one where a line from the cash rate just touches the curve. It has the highest Sharpe ratio, which is the expected return above cash divided by volatility. In theory, everyone who shares these forecasts should hold it, mixed with more or less cash.

The weakness is in the inputs. Risk can be estimated reasonably well from history. Expected return cannot. The optimizer does not know that, and it leans hardest on the forecasts that are too high.`,
    example: `With the default views the best mix has an expected return of {tr}, a volatility of {tv}, and a Sharpe ratio of {sharpe}. The minimum-variance mix settles for {mr} at {mv}.

Now look at the equal-weight portfolio, which needed no forecasts at all: a Sharpe ratio of {es}. The gap is small, and it was measured with the very forecasts the optimizer was allowed to use. The last column of the table raises one forecast at a time by a single point and shows that asset's new weight. The jumps are large.`,
    practice: `Practitioners rarely use the raw output. They cap positions, shrink the inputs toward something neutral, or start from market weights, as the Black-Litterman model does. Many give up on return forecasts. They use minimum variance, or risk parity, which gives each asset an equal share of the risk.

The frontier still does two jobs well. It shows what diversification is worth, and it exposes the assumptions behind any proposed allocation.`,
    mistakes: [`Using past average returns as forecasts. For stocks, ten years of data leaves a margin of error wider than the return itself.`, `Reading weights to the decimal. Many different mixes sit almost on the curve.`, `Entering correlations one at a time until the set is impossible. This page will tell you when that happens.`, `Assuming calm-market correlations hold in a crash.`],
  },
  'beta-capm': {
    idea: `Some risks can be spread away by owning many stocks, and nobody will pay you to bear those. What remains is the risk of the market as a whole. Beta measures how much of it a stock carries.

A beta of 1.5 means that when the market falls 10%, the stock tends to fall about 15%. The capital asset pricing model says that this one number sets the return investors should demand.`,
    how: `Take the returns of the stock and the market over the same dates, subtract the risk-free rate from both, and fit a straight line. The slope is beta. The intercept is alpha, the return the market does not explain. The scatter around the line is risk specific to the company.

CAPM then builds a required return: the risk-free rate, plus beta times the premium investors expect for holding stocks. It is the most used formula for the cost of equity, the return shareholders require.`,
    example: `The sample stock has an estimated beta of {beta}, with a 95% interval from {blo} to {bhi}. The market explains {r2} of the variation in its daily returns. At a risk-free rate of {in.rf} and a premium of {in.erp}, the required return is {req}.

Alpha comes out at {alpha} a year, which looks spectacular. This is generated data, so the true figure is known: about 11%. Two years of daily returns leave a standard error of about 15 points on alpha. Beta is far easier to pin down, though the true value here is 1.55, just outside the interval. A 95% interval misses one time in twenty.`,
    practice: `Bankers use beta to set the discount rate in a valuation, usually averaging a group of peers because a single estimate is noisy. Portfolio managers use it to hedge: short index futures worth beta times the position, and most of the market's effect drops out. Allocators use it to check whether a manager's returns are skill or just exposure.

Data providers often show an adjusted beta that moves the estimate a third of the way toward one. Betas do tend to drift in that direction over time.`,
    mistakes: [`Reporting beta without its interval.`, `Calling a low beta safe. A biotech company can have a low beta and still go to zero.`, `Comparing betas measured over different periods or against different indexes.`, `Trusting CAPM as a description of returns. Low-beta stocks have earned more than it predicts for decades.`],
  },
  'risk-adjusted-returns': {
    idea: `A fund that made 20% is not better than one that made 12% until you know what each one risked. Risk-adjusted measures divide the reward by the risk taken, so that a bold strategy and a cautious one can be compared.

There are several because there are several kinds of risk. The skill is in choosing the one that matches your question.`,
    how: `Sharpe divides the excess return by total volatility. Use it for an entire portfolio. Treynor divides by beta, so it ignores risk that would be diversified away. Use it for one piece of a larger whole. Sortino counts only the returns that fall short of a target, here the risk-free rate.

Jensen's alpha asks how much a fund earned beyond what its market exposure explains. M² restates the Sharpe ratio as a return, by scaling the fund to the benchmark's volatility, which makes it easy to explain to a client. The information ratio is the scorecard for a manager paid to beat an index. It divides the average gap to the benchmark by tracking error, the volatility of that gap.`,
    example: `The default portfolio returned an average of {ret} a year with a volatility of {vol}, for a Sharpe ratio of {sharpe}. Scaled to the benchmark's risk it would have made {m2}. Alpha is {alpha} and the information ratio {ir}.

It also fell {abs.dd} from peak to trough along the way. A Sharpe ratio does not show that, and a client remembers it. Two years is also a short time. The Sharpe ratio carries a standard error of about 0.7, so the true figure could be zero.`,
    practice: `Allocators screen funds on Sharpe and drawdown, then look at alpha against the right benchmark to see whether they are paying for skill or for exposure they could buy in an index fund. Trading firms allocate capital between strategies in the same way, with extra credit for low correlation to the rest of the book.`,
    mistakes: [`Comparing Sharpe ratios of a liquid strategy and one that marks its own prices. Smoothed returns look better than they are.`, `Annualizing a few good months.`, `Rewarding a strategy that sells options. Its Sharpe ratio looks excellent until the first large loss.`, `Choosing the benchmark after seeing the results.`],
  },
  'monte-carlo-simulation': {
    idea: `One forecast gives one answer, and it will be wrong. A simulation gives thousands of answers and tells you how often each kind occurs. Instead of asking what the price will be, you ask what range to prepare for.

The model behind it is simple: prices drift upward slowly and shake constantly.`,
    how: `Each path starts at today's price. At every step it grows by a small drift and gets a random push scaled by volatility. Pushes multiply, so prices cannot go below zero, and gains can run further than losses.

That asymmetry has a consequence people miss. The average outcome is higher than the typical one, because a few paths grow very large. The median is what a typical investor gets.

The jump option adds sudden breaks, with the drift adjusted so that the average is unchanged. The tails get fatter while the mean stays put.`,
    example: `Starting from {in.s}, with an expected return of {in.mu} and volatility of {in.sigma}, the median result after {in.t} year is {median} and the average is {mean}. Nine paths in ten end between {p5} and {p95}.

There is a {loss} chance of ending below the start, even with a healthy expected return. The chance of finishing above {in.target} is {end}, but the chance of reaching it in at least one weekly check along the way is {hit}. Watched continuously, the chance is higher still. The two questions are often confused, and the difference matters to anyone with a limit order.`,
    practice: `Simulation is the general tool when no formula exists. Banks use it for exotic options and counterparty exposure, insurers for capital, planners for retirement odds, and project managers for costs and delays.

The number of paths controls precision, not truth. Ten million paths through a wrong model give a very precise wrong answer.`,
    mistakes: [`Quoting the average outcome to a client who will live through one path.`, `Trusting the far tail. Constant volatility and independent steps make crashes look rarer than they are.`, `Estimating the drift from recent returns. It is the least reliable input and it dominates long horizons.`, `Reporting results to more digits than the path count supports.`],
  },
  'two-asset-portfolio': {
    idea: `This is diversification with everything stripped away: two assets, one correlation, one dial. Turn the dial and watch the risk of the mix change while its expected return stays the same.

Diversification is often called the only free lunch in finance, and here you can see how large it is.`,
    how: `The return of the mix is the weighted average of the two returns. The risk is not. Unless the assets move in perfect step, some of their swings cancel, and the volatility of the mix is less than the average.

At a correlation of one there is no benefit. At minus one, some mix has no risk at all. Everything real lies in between. For any correlation there is a mix with the lowest possible risk, and it leans toward the calmer asset.`,
    example: `Put {in.a} in A and {in.b} in B. The weighted average of their volatilities is {avg}. With a correlation of {in.rho}, the portfolio's volatility is only {vol}. The expected return gives up nothing. It is still {ret}.

The lowest-risk mix holds {best} in A. Holding some of the risky asset is safer than holding none of it. For the original mix, the {in.conf} value at risk over {in.days} days is {var}, a loss you should exceed only one time in twenty. Adding the two assets' separate figures gives {sumvar}.`,
    practice: `The classic pair is stocks and bonds. For about two decades from the late 1990s, US stocks and government bonds tended to move in opposite directions, and the mix worked beautifully. By 2022 that had reversed. Both fell hard that year, and many investors learned that correlation is not a constant.

Risk managers use the same arithmetic between desks. The saving from diversification is real, and it is the first thing to stress-test.`,
    mistakes: [`Assuming that correlation stays put. It tends to rise in a crisis, when you need it low.`, `Judging an asset by its own volatility. What matters is what it does to the mix.`, `Adding value at risk across positions. The sum assumes that they all have their bad day together.`, `Counting ten technology stocks as diversification.`],
  },
  'minimum-variance-hedge': {
    idea: `You want to protect a position, but no futures contract exists on exactly what you own. An airline burns jet fuel and hedges with heating oil. A fund holds fifty stocks and hedges with the index. The hedge moves with your exposure, though not in lockstep.

How much of it should you use? One for one is the instinct, and it is usually wrong.`,
    how: `Hedge too little and you leave risk on the table. Hedge too much and you add a new risk, the hedge itself. The best ratio is the correlation times the ratio of the two volatilities. If the future is more volatile than your exposure, you need less of it.

At that ratio, how well the hedge works depends on correlation alone. The share of variance removed is the correlation squared. That falls quickly: a correlation of 0.9 sounds high, and it leaves 19% of the variance behind.`,
    example: `The position is {in.exposure} with a volatility of {before}, and its correlation with the future is {in.rho}. The best hedge ratio is {h}. At this contract size that means selling {n} contracts.

The hedge removes {eff} of the variance and cuts volatility to {vol}. Rounding to whole contracts costs almost nothing, since the best possible figure is {best}. What remains is basis risk, the part of your exposure that the future does not follow, and no number of these contracts can remove it.`,
    practice: `Equity managers often hedge to a lower beta rather than to zero, which trims market exposure for a month without selling shares. Commodity firms estimate the ratio on price changes over the hedging horizon and update it as contracts roll.

Accounting rules require evidence that a hedge works before its gains can be matched with the item it protects. The usual yardstick in the United States is a hedge that offsets 80% to 125% of the item's change in value. That is a different measure from the share of variance removed.`,
    mistakes: [`Estimating the ratio from price levels. Use changes, or two trending series will look like a perfect hedge.`, `Using daily data for a hedge held three months. Daily and quarterly correlations can differ.`, `Forgetting that margin calls on the hedge are due now, while the gain on the exposure is on paper.`, `Expecting the correlation to hold in a shortage, when local prices break away.`],
  },
  raroc: {
    idea: `A bank can always lend more by taking more risk, so interest income is a poor measure of success. Risk-adjusted return on capital asks the better question: after paying for funding, running costs, and the losses you should expect, how much did you earn on the capital that stands behind the loan?

The capital matters because it belongs to shareholders, and they want a return on it.`,
    how: `Start with revenue. Take away the cost of funds, operating costs, and expected loss, which is the chance of default times the share lost times the amount lent. Add what the capital earns while it sits in safe assets. Take away tax. Divide by the economic capital.

Expected loss is a cost, like rent. It happens every year on average, so it belongs in the price. Capital is held for the bad year, when losses are several times the average.`,
    example: `A loan of {in.loan} at {in.rate} has an expected loss of {el} a year and ties up {cap} of capital. After everything it earns {net}, a RAROC of {raroc} against a hurdle of {in.hurdle}.

After charging {in.hurdle} for the use of that capital, the loan adds {eva} of value a year. It would just break even against the hurdle at a rate of about {min}, which tells the banker how much room there is in a negotiation.`,
    practice: `Bankers Trust developed the measure in the late 1970s, and most large banks now price loans with some version of it. It puts a safe loan at a thin margin and a risky loan at a fat one on the same scale.

It also makes a relationship visible. A loan that fails the hurdle may be worth making if the client buys other services, but now somebody has to say so and name the services.`,
    mistakes: [`Setting capital by regulation alone when the true risk is different.`, `Using a boom-time default rate.`, `Ignoring concentration. The tenth loan to the same industry needs more capital than the first.`, `Treating fees collected on day one as if they came every year.`],
  },
};
