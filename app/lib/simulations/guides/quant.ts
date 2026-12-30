import type { Guide } from './types';

export const quant: Record<string, Guide> = {
  'market-making': {
    idea: `A market maker posts a price to buy and a slightly higher price to sell, and hopes to trade on both. The spread is the pay. Inventory is the danger: if everyone sells to you, you own a pile of something that may keep falling.

In 2008 Avellaneda and Stoikov published a simple rule for adjusting quotes so that inventory drifts back to zero. The answer is to shade both prices, not to stop trading.`,
    how: `Two ideas do the work. First, a maker who already holds inventory does not value the asset at the mid price. Holding stock is risky, so the maker's own reference price, the reservation price, sits below the mid when long and above it when short. Quotes are centered there. A maker who is long therefore offers at a more attractive price, sells sooner, and bids lower.

Second, the width of the spread balances two forces. Wider quotes earn more per fill and fill less often. The best width depends on how fast order flow dries up as quotes move away from the mid, plus a charge for the risk of holding until the close.`,
    example: `The simulation runs {in.paths} sessions twice, once with inventory-aware quotes and once with fixed symmetric quotes of the same average width. The skewed maker earns {mean} a session with a standard deviation of {msd}. That is {abs.sd} less risk than the symmetric maker carries.

The profit is similar. The difference is what each one is left holding: the typical closing inventory is {q} units for the skewed maker, and the symmetric maker's figure, shown beside it, is far larger.`,
    practice: `Real quoting engines solve the same inventory problem. They add what this model leaves out: signals about where the price is going next, position in the queue, exchange fees and rebates, and limits on inventory across correlated products.

The largest omission is adverse selection. In the model, trades are random. In a real market, the person who hits your bid may know something. A maker watches the price in the seconds after each fill, and widens or steps away when fills are followed by moves against them.`,
    mistakes: [`Judging a strategy on spread captured rather than on profit after the price has moved.`, `Setting risk aversion by taste. It should come from a limit on inventory or on daily loss.`, `Assuming that a tighter spread always wins volume. It also wins the trades you do not want.`, `Reading the profit per unit of risk here as realistic. With no informed traders, fees, or latency, it is flattering.`],
  },
  'optimal-execution': {
    idea: `Sell a million shares at once and you crush the price. Sell them over a month and the market may move against you before you finish. Every large order lives between those two costs.

Almgren and Chriss turned the choice into a trade-off you can draw. Expected cost sits on one axis and uncertainty on the other. Every sensible schedule lies on one curve, called the efficient frontier.`,
    how: `Impact comes in two kinds. Temporary impact is the concession you pay to trade quickly, and it fades. Permanent impact is the part of the price change that stays after you finish. Trading slowly reduces the first. The second depends mostly on the total size.

Waiting has a cost too. Shares you still hold are exposed to volatility. The model charges for that risk in proportion to your risk aversion, and finds the schedule with the lowest total. The solution trades fast at the start and slows down, with a natural speed set by volatility, impact, and risk aversion.`,
    example: `The order is {part} of a day's volume, to be sold over {in.days} days. The optimal schedule sells {first} in the first slice. Expected cost is {cost}, or {cash}, with timing risk of {risk}. About one time in twenty, the cost would be higher than {var}.

The trade half-life is {half} days. Despite the name, that is roughly the time needed to work the order down to a little over a third of its size. It does not depend on how large the order is, which is one of the model's more useful surprises.`,
    practice: `Execution desks use the frontier to agree on urgency with a portfolio manager. A manager with a signal that decays in an hour belongs at the fast end. A pension fund easing into a new long-term allocation belongs near the slow end.

After the trade, transaction cost analysis compares the average fill with the arrival price, the price when the broker received the order. Implementation shortfall is the wider measure. It starts from the price when the manager decided to trade, and adds the cost of delay, fees, and shares never filled.`,
    mistakes: [`Comparing the result with VWAP and calling it cheap. An order that is a big part of the volume moves VWAP with it.`, `Trusting linear impact for very large orders. Measured impact grows closer to the square root of size.`, `Following the schedule blindly when liquidity changes. Volume near the close is several times that at midday.`, `Setting risk aversion to zero because it lowers the expected cost. It also leaves the most time for things to go wrong.`],
  },
  'var-expected-shortfall': {
    idea: `Value at risk answers a plain question: on a bad day, how much could we lose? A one-day 99% VaR of $1 million means that on 99 days in 100 the loss should be smaller. It says nothing about the hundredth day.

Expected shortfall answers the follow-up. When we do have one of those days, how bad is it on average? That is the question that matters to a bank's survival, and it is why bank regulators moved to expected shortfall.`,
    how: `There are three common ways to estimate the tail. Historical simulation sorts past returns and reads off the bad ones, with no assumption about shape. The normal method needs only a mean and a standard deviation, and understates extremes when the real distribution has fat tails. The Student t method adds one parameter for fatter tails.

Longer horizons scale the one-day figure by the square root of time, a shortcut that assumes independent returns, steady volatility, and no drift. Under the Basel market risk rules the horizon depends on how long a risk takes to exit or hedge: 10 days for large-cap share prices, 60 for high-yield credit spreads.

A model that is never tested is a guess, so the page also counts how often actual losses exceeded the forecast. The Kupiec test asks whether the count is too far from the expected number, in either direction, to be luck.`,
    example: `For a {in.position} position, the one-day {in.varLevel} VaR is {var1}. The {in.esLevel} expected shortfall, the average loss on the worst 2.5% of days, is {es1}. The two are close, as they should be when returns are nearly normal. Over a {in.horizon}-day horizon the shortfall becomes {es}.

The backtest checks a different forecast, a normal VaR refitted each day to past returns only. Over {in.window} days it counts {hits} breach, where two or three are expected. The Kupiec p-value is {kupiec}, so the model is not rejected. The built-in sample has no fat tails. Paste real returns and the gap between the methods usually widens.`,
    practice: `VaR sets trading limits, feeds capital requirements, and appears in annual reports. Under the Basel rules known as FRTB, internal models use 97.5% expected shortfall calibrated to a period of stress, while desks still have to pass a VaR backtest and a test that the model explains their daily profit.

On the floor, the useful output is rarely the total. It is the breakdown: which position adds most to the tail, and what would reduce it.`,
    mistakes: [`Calling VaR the maximum loss. It marks where the bad days begin.`, `Adding VaRs across desks. VaR is not additive, and in odd cases the combination can exceed the sum.`, `Using a calm sample. The estimate knows only what it has seen.`, `Scaling a one-day figure to a year. Drift and changes in volatility matter too much over that long.`],
  },
  'garch-volatility': {
    idea: `Markets have moods. Quiet days follow quiet days, and violent days come in clusters. Returns are close to unpredictable, but the size of returns is not.

GARCH turns that observation into a forecast. Tomorrow's variance is a blend of three things: a long-run level, the size of today's surprise, and the forecast that was made for today.`,
    how: `Alpha measures how strongly volatility reacts to a fresh shock. Beta measures how much of the previous variance carries over. Their sum is persistence. Close to 1, a shock takes months to fade. Well below 1, it is gone in days.

The parameters come from maximum likelihood: try values, score how probable they make the observed returns, and keep the best. In stocks, losses raise volatility more than gains of the same size. The GJR version adds a term for that asymmetry, and half of it counts toward persistence.

The forecast then slides from the current level toward the long-run average at a rate set by persistence. That gives a whole term structure, not a single number.`,
    example: `The model puts tomorrow's volatility at {now}, stated as an annual rate, against a long-run level of {long}, so conditions are calmer than usual. Alpha is {a} and beta is {b}. Persistence is {per}, which gives a shock a half-life of {half} days.

Averaged over the next {in.days} trading days, the forecast is {avg}. That is the figure to set beside the implied volatility of an option with the same life. The clustering left after the fit, measured from one day to the next, is {acf}. That is close to zero, so the model has absorbed most of the pattern.`,
    practice: `Risk teams use GARCH to make VaR respond to current conditions instead of averaging over a whole year. Volatility traders use it as a first opinion on whether options look rich. Portfolio managers use it to scale positions, cutting exposure when forecast volatility rises.

It also sets a bar. A more elaborate volatility model has to beat GARCH(1,1) out of sample, and many do not.`,
    mistakes: [`Fitting on a few months of data. The parameters need a few hundred observations at least, and more is better.`, `Reading persistence near 1 as a discovery. It often means a structural break sits in the middle of the sample.`, `Expecting a forecast of direction. There is none.`, `Comparing a one-day forecast with a three-month implied volatility.`],
  },
  'pairs-trading': {
    idea: `Two companies in the same business tend to be priced alike. When the gap between them stretches further than usual, bet that it will close: buy the cheap one, sell the expensive one. If the whole market falls, the two sides should roughly offset.

The strategy rests on one claim, that the gap really does come back. Most of the work is testing that claim honestly.`,
    how: `A regression of one log price on the other gives the hedge ratio, the dollars of B to hold against each dollar of A. What is left over is the spread. If the spread wanders without limit, there is nothing to trade. If each price wanders but the spread keeps returning to its mean, the pair is cointegrated.

The test regresses each day's change in the spread on the previous day's level. A negative coefficient means a stretched spread tends to snap back. Its t-statistic shows whether that could be luck, and its size gives the half-life. Trading rules use the z-score, the spread's distance from its mean in standard deviations. Here you enter at {in.entry}, exit at {in.exit}, and stop out at {in.stop}.

The hedge ratio and bands here are fixed on the first part of the data and traded on the rest, so the profit curve is out of sample.`,
    example: `The hedge ratio is {beta} and the test statistic is {adf}, just past the 5% threshold of about -3.34. The half-life is {half} days. On data the fit never saw, the strategy opens {trades} trades and returns {ret} on gross capital after costs, a Sharpe ratio of {sharpe}.

Do not be impressed. These prices were built to be cointegrated, so the result is flattering. Even so, the slow reversion preset fails the test, because {in.train} of the data is too short a window to detect a slow pull. Real pairs are harder.`,
    practice: `Statistical arbitrage desks run this idea across thousands of names at once, with the pair replaced by a stock against a basket of its peers. The edge per trade is small. It survives through breadth, careful cost control, and quick recognition that a relationship has broken.

The breaks are what matter. A takeover bid, a lost contract, or a change of index membership can move a spread for good, and the z-score will call it a great opportunity all the way down.`,
    mistakes: [`Searching hundreds of pairs and trading the best backtest. Some will look perfect by luck.`, `Confusing correlation with cointegration. Two trending stocks can be highly correlated and drift apart forever.`, `Fitting the hedge ratio on the same data used to measure profit.`, `Leaving out borrow fees. The stock you want to short is often the one that is expensive to borrow.`],
  },
  'kelly-criterion': {
    idea: `Having an edge is not enough. Bet too little and you waste it. Bet too much and you go broke with the odds in your favor. Between those lies a size that makes money grow fastest over the long run, and John Kelly found the formula for it in 1956.

It works because losses and gains are not symmetric. Lose half and you need to double to get back. Growth compounds, so the thing to maximize is the average of the logarithm, not the average of the money.`,
    how: `For a simple bet where a loss costs the whole stake, the answer is your edge divided by the odds. For an investment with roughly normal returns, it is the expected excess return divided by the variance. Both say the same thing: size up with the edge, and down with the risk.

Plot growth against bet size and you get a hill. The peak is full Kelly. Because the top of the hill is flat, giving up some size costs little growth. Past the peak, growth falls while risk keeps rising. For an investment, growth at twice Kelly is zero, and beyond that you lose money in the long run on a bet that favors you. An even-money bet with a small edge behaves almost the same way.`,
    example: `With a {in.prob} chance of winning an even-money bet, full Kelly is {full} of your bankroll. At {in.fraction} of Kelly you stake {used}, and your money grows at {g} per bet.

That keeps {share} of the maximum growth for half the volatility. The chance of ever falling to half of what you started with is about {half}. At full Kelly it is about 50%, which most people find they cannot live with.`,
    practice: `Professional gamblers and some systematic funds size with Kelly directly, and nearly all use a fraction. The reason is that the edge is an estimate. Guess it too high and you get less growth with more risk. Guess it too low and you also lose growth, but you carry less risk.

Even where nobody mentions Kelly, its logic appears. A mean-variance optimizer divides a single asset's expected excess return by its variance, then by risk aversion, which is in effect a fraction of Kelly. Position limits stop a confident trader from sitting on the wrong side of the hill.`,
    mistakes: [`Plugging in a backtested edge as if it were known. Cut it first, then take a fraction.`, `Applying it to each of ten correlated positions separately. Together they behave like one large bet.`, `Forgetting that "long run" can be longer than your career.`, `Treating full Kelly as the cautious choice. It is the most aggressive size that still makes sense.`],
  },
  'black-litterman': {
    idea: `Feed raw return forecasts to a portfolio optimizer and it returns nonsense: huge positions, tiny ones, and wild swings when a forecast moves by a fraction of a percent. Fischer Black and Robert Litterman fixed this at Goldman Sachs by changing the starting point.

Instead of asking you to forecast everything, they ask the market first. Then you say only what you disagree with, and how sure you are.`,
    how: `Step one runs the optimizer backward. If the market portfolio is a sensible portfolio, what expected returns would make it so? Those implied returns are the neutral starting point.

Step two adds views. A view can be absolute ("bonds will return 5%") or relative ("US stocks will beat other developed markets by 2%"). Each carries a confidence level. The model blends views and implied returns the way a statistician combines two noisy measurements, giving more weight to the more certain one.

Step three runs the optimizer forward on the blended returns. Because assets are correlated, a view on one also moves the expected returns of the others. With no limits on positions, though, only the assets named in a view change weight.`,
    example: `The default has two views: that US equity will beat developed markets outside the US by 2% a year, and that bonds will return 2.5%, less than the {in.rf} paid on cash. The blended portfolio has an expected return of {ret} at a volatility of {vol}. Its expected Sharpe ratio is {sharpe}, almost the same as the market had before the views.

Now look at how far the weights moved to get there. The model sells bonds short and holds {cash} of the portfolio in cash. Tracking error is {te}, from two views that sound mild in conversation. That is why desks lower the confidence or cap the positions. Load the preset with no views and the market portfolio comes back exactly.`,
    practice: `Asset allocators use this to turn research opinions into weights that a committee will accept. Every deviation from the benchmark can be traced to a named view, which makes the discussion about the view and not about the optimizer.

Quant managers use the same machinery with signals in place of opinions. Each signal becomes a view, and its confidence comes from its track record.`,
    mistakes: [`Stating a view with high confidence because it feels right. Base confidence on how far off your past forecasts were.`, `Entering a bond view below the cash rate and being surprised by a short position.`, `Agonizing over tau. With confidence set per view, as here, it cancels out.`, `Using it with a covariance matrix from a calm period. The implied returns inherit the error.`],
  },
};
