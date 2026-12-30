import type { Guide } from './types';

export const options: Record<string, Guide> = {
  'black-scholes': {
    idea: `Buying an option is a bet with a limited loss. The buyer of a call pays a premium today for the right to buy a stock at a fixed strike price later. If the stock ends below the strike, the premium is gone and nothing more is lost. Above the strike the payoff grows with every extra dollar, and the buyer is ahead once it exceeds the premium.

Black, Scholes, and Merton answered what that right is worth, and the answer surprised people: you do not need to know where the stock is going. You need to know how much it moves.`,
    how: `The argument is about copying, not predicting. Hold just the right number of shares against an option and small moves in the stock cancel out. A position with no risk must earn the risk-free rate, or someone could make free money. That single condition pins down the price.

The number of shares is delta. As the stock moves, delta changes, so the hedge has to be adjusted. How fast it changes is gamma. The cost of those adjustments depends on how much the stock moves, which is why volatility is in the formula and the expected return is not.

The formula has two parts. The first is today's value of receiving the stock only if the option pays off. The second is the present value of the strike, multiplied by N(d₂), the chance that you pay it. That chance is called risk-neutral because it assumes the stock earns only the risk-free rate.`,
    example: `Take a stock at {in.s} and a three-month call struck at {in.k}, with volatility at {in.sigma} and rates at {in.r}. The call is worth {call} and the put {put}.

The stock has to rise just to reach the strike, yet the call is not cheap. A one-standard-deviation move over the period is about {move}, more than twice the distance to the strike. The risk-neutral chance of finishing in the money is {itm}.`,
    practice: `Nobody on a desk believes the assumptions, and everybody uses the formula. Its real job is translation: it turns a dollar price into an implied volatility, which can be compared across strikes and expiries. Risk systems then use the Greeks to add up thousands of positions into a few numbers a trader can hedge.

The formula is also the control case. Any new pricing engine, from a finite-difference grid to a neural network, is checked against it first.`,
    mistakes: [`Reading N(d₂) as the real chance of a payoff. For a call the real chance is usually higher, because investors expect stocks to earn more than the risk-free rate.`, `Entering a historical volatility and calling the difference from the market price a mispricing. The market is pricing future volatility, plus a premium for bearing the risk.`, `Using it for an American put, or for an American call on a stock about to pay a large dividend. The right to exercise early can be worth something in both cases.`, `Mixing units: volatility and rates are annual, so time has to be in years.`],
  },
  'implied-volatility': {
    idea: `Every input to an option price can be looked up or closely estimated, except volatility. Implied volatility is the value of that missing input that makes the model agree with the market. It is the market's price for uncertainty, stated in a unit you can compare.

A $4 option and a $40 option tell you nothing side by side. An option at 18% volatility and one at 45% tell you a lot.`,
    how: `An option price rises steadily with volatility, so for any price inside the no-arbitrage limits exactly one volatility fits. No general formula gives it, so it has to be searched for. This page traps the answer between two values and halves the gap until it closes. That is slower than Newton's method but harder to break.

The limits matter. Leaving dividends aside, a call cannot be worth less than the stock price minus the discounted strike, or more than the stock itself. A quote outside those limits is stale, mistyped, or an arbitrage, and no volatility will explain it.`,
    example: `A three-month call struck at {in.k} trades at {in.price} with the stock at {in.s}. That implies a volatility of {iv} a year, or a standard deviation of about {daily} a day. By expiry, a one-standard-deviation range for the stock is roughly {lo} to {hi}.

Suppose you expect volatility of {in.realized}. At that level the option is worth {fair}, so a buyer at the market price overpays by {abs.edge} if you are right. The trade that fits your view is to sell the option and hedge the direction away.`,
    practice: `Traders quote and think in volatility. An equity desk watches how implied volatility changes with strike (the skew) and expiry (the term structure). A risk manager marks books to a volatility surface. An analyst reads the at-the-money volatility before earnings to see how large a move is already in the price.

The gap between implied and later realized volatility is a return source in its own right. Implied is higher on average, because sellers of insurance expect to be paid.`,
    mistakes: [`Treating implied volatility as a forecast. It is a price, and prices include a risk premium.`, `Trusting the implied volatility of a short-dated option deep in the money. Its price barely depends on volatility, so a one-cent error can move the answer by several points.`, `Comparing volatilities across strikes without the skew in mind.`, `Assuming that a correct volatility forecast guarantees a profit on a hedged option. The result also depends on where the stock is when the big moves happen.`],
  },
  'american-options': {
    idea: `A European option can be exercised only at expiry. An American option can be exercised on any day up to and including expiry. The extra right can never hurt, so an American option is worth at least as much. The question is when the right is worth using.

The answer comes down to interest and dividends. Exercising a put early gets you the strike in cash now, and cash earns interest. Exercising a call early gets you the dividend. If neither is at stake, wait.`,
    how: `The tree splits the life of the option into small steps. At each step the stock moves up or down by a factor set by its volatility, with probabilities chosen so that the stock, dividends included, earns the risk-free rate on average. At expiry the payoff is known. Working backward, each node is worth the larger of two things: exercising now, or the discounted average of the two nodes that follow.

That comparison is the whole method. The nodes where exercising wins trace out a boundary, and that boundary is the exercise rule. A plain tree jumps around as steps are added, so this page smooths the last step and extrapolates to remove most of the error.`,
    example: `A one-year put struck at {in.k} on a stock at {in.s} is worth {am} with American exercise and {eu} without it. The right to exercise early is worth {prem}.

Exercising today would give {intrinsic}, so the verdict is to hold. Lower the spot price to $70 and the verdict changes. The put is now so deep in the money that the interest on the strike is worth more than keeping the choice open.`,
    practice: `Almost every listed single-stock option in the US is American, so pricing them with Black-Scholes undervalues puts, and calls on stocks that pay large dividends. Holders of in-the-money calls should check the day before each ex-dividend date. Exercising gives up the interest on the strike and the protection of a put at the same strike. It pays only when the dividend is worth more than those two together.

The same backward reasoning prices callable bonds, mortgage prepayment, and the option to abandon a project. Anything with a "stop now or carry on" choice fits.`,
    mistakes: [`Exercising a call early on a stock that pays no dividend. Sell it instead, because the sale price includes time value.`, `Modeling a few large dividends as a smooth yield. The boundary jumps on each ex-date, and a yield hides that.`, `Judging a tree by one step count. Look at the convergence chart: a raw tree oscillates.`, `Forgetting assignment risk on the short side. The holder chooses the day, and you must have the shares or the cash ready.`],
  },
  'volatility-smile': {
    idea: `If Black-Scholes were literally true, every option on the same stock and expiry would imply the same volatility. They do not. Plot implied volatility against strike and you get a curve: a smile in currencies, a downward slope in equities.

The curve is the market correcting the model. It prices large moves, and large falls in stocks above all, as more likely than a bell curve allows.`,
    how: `SVI, short for stochastic volatility inspired, describes the curve with five numbers. One sets its overall height, one the steepness of the wings, one the tilt, one its horizontal position, and one how rounded the bottom is. It describes total variance, meaning volatility squared times time, because that is the quantity that behaves well in the wings.

A curve that looks smooth can still be impossible. The second derivative of the call price with respect to strike, with discounting undone, is the probability density of the price at expiry. A density cannot be negative. The function g(k) checks that. If it dips below zero, some butterfly spread has a negative price and the curve offers free money.`,
    example: `The default is a typical equity index shape. At-the-money volatility is {atm}. Traders compare the 25-delta put and call, the options whose deltas are -0.25 and 0.25. The put trades at {v25p} and the call at {v25c}. The risk reversal, call minus put, is {rr}, so downside protection costs more than upside exposure.

The butterfly is {fly}: the average of those two volatilities, less the at-the-money one. The lowest value of g is {ming}, above zero, so the check finds no butterfly arbitrage. The third preset looks just as harmless and fails.`,
    practice: `A volatility desk fits a curve like this to every expiry, several times a second in liquid names. The fitted surface then prices every option the market does not quote, and feeds the models for exotics. Bad wings show up as bad prices for barriers and variance swaps.

Risk managers read the same curve as a fear gauge. A steepening skew usually means investors are paying up for crash protection relative to upside.`,
    mistakes: [`Calling a smile a forecast of the return distribution. It is risk-neutral, so it mixes probability with how much people hate the outcome.`, `Fitting each expiry without checking the others. At the same strike relative to the forward, total variance must never fall as maturity grows, or a calendar spread is an arbitrage.`, `Extrapolating the wings with a polynomial. Total variance can grow at most linearly in log strike.`, `Hedging with Black-Scholes delta when the skew moves with the spot price.`],
  },
  'exotic-options': {
    idea: `A plain, or vanilla, option held to expiry depends only on where the price ends. Most exotics depend on the journey: the average price, the highest price, or whether a barrier was ever touched. That makes them a better fit for some hedgers and much harder to price.

When there is no formula, simulate. Draw thousands of possible paths, compute the payoff on each, average, and discount. This is Monte Carlo pricing, and most of the work goes into making the average trustworthy.`,
    how: `Each path moves in small steps with a random shock scaled by volatility. Dividends aside, it grows at the risk-free rate on average, as pricing requires. The discounted average payoff converges to the price, but slowly: halving the standard error takes four times as many paths. So good engines reduce the noise instead of adding paths.

This page uses two standard tricks. Antithetic paths pair every set of shocks with its mirror image, so that a lucky draw is usually matched by an unlucky one. The control variate prices a plain option on the same paths. Its true price is known from Black-Scholes, so any error in the simulated value reveals how lucky the paths were, and the exotic's price is corrected for it.`,
    example: `The default is a one-year Asian call struck at {in.k}, which pays on the average price. It comes out at {price}, with a 95% interval from {lo} to {hi}. The plain call with the same strike is worth {vanilla}, so the Asian costs {ratio} of it.

That discount makes sense. An average moves less than the price it averages, so the option on it has less volatility to live on. The control variate removed {reduction} of the remaining variance, the same gain as running more than twice as many paths.`,
    practice: `An airline that buys fuel every week wants an Asian option, because its cost is an average. An investor who is confident the stock will not fall below a level can buy a cheaper knock-out. Structured notes often have one or two of these inside.

On the desk, the price is the easy half. The hedge is the hard half, above all near a barrier, where delta can jump from large to zero on one trade.`,
    mistakes: [`Quoting a simulated price without its standard error.`, `Ignoring how often the barrier is watched. Daily monitoring knocks out less often than continuous monitoring, and the difference is worth real money.`, `Pricing a barrier or digital with a single flat volatility. Both depend heavily on the skew.`, `Changing the random seed between a base case and a bump when computing a Greek. The noise swamps the signal.`],
  },
  'delta-hedging': {
    idea: `Sell an option, hedge away the direction, and what remains is mostly a bet on volatility. You win if the stock moves less than the option price implied. Delta hedging is how the direction is removed: hold enough stock to cancel the option's response to a small move, and keep adjusting.

This page runs the whole trade: sell or buy the option, hedge it day after day along simulated paths, pay the trading costs, and see what is left.`,
    how: `Take a call you have sold. At the start you collect the premium and buy delta shares. At each rebalance you adjust the holding to the new delta. After a rise you buy more shares. After a fall you sell some. A short option therefore makes you buy high and sell low, and each round trip loses an amount that grows with the square of the move. Trading fees come on top.

Against that, the option loses time value every day, which is income for the seller. If realized volatility equals the implied volatility you sold at, the two cancel on average before fees. If the stock moves less, you keep the difference on average. You rebalance only at intervals, so any single path carries some luck.`,
    example: `The seller takes in {prem} at {in.implied} implied volatility, and the stock then moves at {in.realized}. Theory says the edge is worth {theory} before costs. The simulation averages {mean} after them.

The standard deviation is {sd}, somewhat above the rule of thumb of {rule} for {in.rebalances} rebalances. The trade makes money on {win} of the paths. Set realized volatility equal to implied and the edge disappears, while the noise stays.`,
    practice: `This is the daily work of an options market maker. The desk earns the spread and rebalances on a schedule or when delta drifts past a limit. When it is short options it collects theta and pays for gamma. When it is long, the reverse. The attribution at the end of the day splits profit into delta, gamma, theta, and vega, and a trader who cannot explain the remainder has a problem.

The same logic drives the choice of hedging frequency. Hedge more often and the hedging noise falls with the square root of the number of trades, while the cost rises. The best point depends on the size of the spread and on how much noise you can accept.`,
    mistakes: [`Worrying about the stock's drift. Move it from 0% to 20% and the average hardly changes.`, `Reading a high win rate as low risk. One overnight gap can cost a short option more than a year of theta, and this model has no gaps.`, `Ignoring which volatility sets the hedge. It changes how much the final profit depends on the path, not only its size.`, `Leaving out transaction costs when choosing how often to rebalance.`],
  },
  'covered-call': {
    idea: `A covered call sells tomorrow's upside for cash today. You own the stock, you sell someone the right to buy it from you at a fixed price, usually above today's, and you keep the premium whatever happens.

It is often sold as extra income. A better description is an exchange: a certain, small amount now for an uncertain, possibly large amount later.`,
    how: `Below the strike, the option expires worthless and you have the stock plus the premium. Above it, the stock is called away at the strike, so your gain stops there. On the way down the premium is your only cushion.

Put-call parity shows what you really hold. Long stock and short a call pays exactly what a short put at the same strike pays, plus cash. You are being paid to insure someone else against a fall.`,
    example: `You own {in.size} shares at {in.s} and sell a three-month call struck at {in.k}. You collect {prem}. The most you can make is {max}, a return of {called} if the stock is called away. If the price does not move, you earn {static}.

The break-even falls to {be0}. That is the whole protection. If the company fails, you lose {abs.loss}. The chance that the shares are called is {prob}, if the stock is assumed to earn only the risk-free rate.`,
    practice: `Funds that write calls on an index sell this to investors who want steady payouts. It tends to do well when markets drift sideways, and it lags badly in strong rallies. Individual investors use it to set a selling price: if you would be happy to sell at the strike, the premium pays you to wait.

The choice of strike is a choice of how much upside to give up. A lower strike pays more premium and caps the gain sooner.`,
    mistakes: [`Calling the premium income without counting the rallies you miss.`, `Selling calls on a stock you do not want to hold. The premium will not save you from a 40% fall.`, `Annualizing a one-month premium and treating it as a yield you can count on.`, `Ignoring early exercise before an ex-dividend date, when an in-the-money call may be assigned.`],
  },
  'protective-put': {
    idea: `A protective put is insurance on a stock you own. You pay a premium, choose a deductible, and in return your loss stops at a known number however far the stock falls. Unlike a stop-loss order, it works through an overnight gap.

Like all insurance, it costs money in the years when nothing happens. Those are most years.`,
    how: `The put gives you the right to sell at the strike. At expiry, every dollar the stock loses below the strike is a dollar the put gains, so the combined position goes flat. Above the strike, the put expires worthless and you keep the stock's gain or loss, less the premium.

The gap between the stock price and the strike is the deductible. A strike far below the price is cheap and leaves you exposed to the first part of a fall. A strike near the price is expensive and covers almost everything.`,
    example: `You hold {in.size} shares at {in.s} and buy a three-month put struck at {in.k}. It costs {prem}, or {pct} of the position. The worst case is a loss of {abs.loss}, a return of {floor}, even if the stock goes to zero.

The stock now has to pass {be0} before you make money. Renewed all year at the same price, the protection would cost {ann}. Set that beside the return you expect from the stock and decide whether it is worth it.`,
    practice: `Portfolio managers buy index puts before known events, or roll them as a standing hedge when a mandate limits drawdowns. Founders and executives with one large holding use a collar instead: buy a put, sell a call, and let one pay for the other.

Judge the cost against the simplest alternative, which is holding less stock. That costs no premium, but it gives up part of every gain and sets no floor.`,
    mistakes: [`Buying protection after a fall. Implied volatility has usually jumped by then, so the same insurance costs more.`, `Buying the cheapest put available. A strike 30% below the price protects against a disaster and nothing else.`, `Judging the put on its own profit. It is meant to lose money most of the time.`, `Letting it expire and forgetting that the protection ended with it.`],
  },
  'straddle-strangle': {
    idea: `Sometimes you are sure something will happen and have no idea which way. A straddle buys a call and a put with the same strike and expiry, so a big move in either direction pays. A strangle uses a lower strike for the put and a higher one for the call, which costs less and needs a bigger move.

Sell them instead and you take the other side: you collect the premium and win if the market stays quiet.`,
    how: `The combined premium is the hurdle. At expiry the stock has to be above the call strike, or below the put strike, by more than that premium. That gives two break-even prices, one on each side.

A long straddle struck near the stock price starts close to neutral on direction. It has positive gamma, so moves help, and negative theta, so each quiet day hurts. It also has positive vega. If implied volatility rises, the position gains before the stock moves at all. Selling reverses every sign.`,
    example: `At a strike of {in.k}, the three-month straddle costs {prem} for {in.size} units. At expiry it breaks even at {be0} and at {be1}, a move of {move} either way. The risk-neutral chance of finishing beyond one of them is {pop}. That is less than even because the premium is about the average move the model expects, and most moves are smaller than the average.

Waiting is not free. At the start, the position loses {abs.theta} a day from time decay alone. Each point that implied volatility rises adds {vega}.`,
    practice: `Just before an earnings report, analysts read the price of a short-dated straddle as the market's rough estimate of the move. Volatility funds buy straddles where they think realized volatility will exceed implied, and hedge the direction as it appears.

Short straddles look like a steady income strategy for long stretches. The losses arrive all at once, which is why the margin requirement is high.`,
    mistakes: [`Buying a straddle the day before earnings and forgetting the volatility crush. After the news implied volatility drops, and a move of the expected size can still lose.`, `Reading a high probability of profit on a short strangle as safety. The rare loss can be many times the premium.`, `Asking only whether the stock will move. It has to move by more than the premium.`, `Holding a long straddle into the last weeks with the stock still near the strike, where time decay is fastest.`],
  },
};
