import type { Guide } from './types';

export const rates: Record<string, Guide> = {
  'bond-valuation': {
    idea: `A bond is a list of dated payments. Its price is what those payments are worth today, and that depends on the yield investors demand. When yields rise, the same fixed payments are worth less, so the price falls. Most bond math elaborates on that sentence.

Duration tells you how far the price falls, in percent. DV01 turns that into money, for a move of one basis point, which is 0.01%.`,
    how: `Each coupon is discounted at the yield for the time until it arrives, and the principal is discounted from maturity. Between coupon dates the buyer owes the seller the interest earned so far. The quoted "clean" price leaves this accrued interest out, and the invoice price includes it.

Modified duration estimates the percentage price change for a one-point move in yield. It draws a straight line where the true relation is a curve, and convexity is the correction. For an ordinary bond convexity is good news: the price rises more when yields fall than it drops when yields rise.

A callable bond gives the issuer a choice, so the yield to worst takes the lower of the yield to maturity and the yield to the call.`,
    example: `A {in.t}-year bond with a {in.coupon} coupon, priced to yield {in.y}, costs {clean} per {in.face}. The coupon is higher than the yield, so it trades above par. Its modified duration is {mod}, meaning that a rise of one point in yield costs about 8% of its value.

On a holding of {in.holding}, each basis point is worth {dv01}. That is the number to hedge. The current yield of {current} ignores the fact that the premium disappears by maturity, which is why it overstates the return.`,
    practice: `Bond desks think in DV01. A trader who buys $10 million of a corporate bond sells enough Treasuries or futures contracts to match its DV01, which removes most of the interest rate risk and leaves the credit spread. Pension funds use the same measure in the other direction. The value of what they owe rises when yields fall, so they buy long bonds until the two DV01s match.

Portfolio managers express views in duration. Longer than the benchmark is a bet that yields fall. Convexity is something they pay for when they expect large moves.`,
    mistakes: [`Buying a bond for its coupon. A high coupon at a high premium can yield less than a low coupon at a discount.`, `Quoting only the yield to maturity on a callable bond that trades above its call price. If the issuer redeems it early, you earn the yield to call instead.`, `Using duration for a two-point shock and skipping convexity.`, `Matching dollar amounts instead of DV01 in a hedge.`],
  },
  'yield-curve-bootstrap': {
    idea: `The yield on a 10-year Treasury is one number standing in for many. It covers a payment in six months, one in a year, and so on out to ten years, and each of those dates has a rate of its own. To value anything with a different pattern of payments, you need the separate rates.

Bootstrapping recovers them. Start with the shortest bond, which has one payment, solve for its rate, and use it to unlock the next.`,
    how: `A bond trading at par is worth exactly its face value. For the first maturity there is one unknown, so the discount factor follows directly. For the second, the first coupon can already be valued, which leaves one unknown again. Repeat to the end of the curve.

Three curves come out. Discount factors are the price today of one dollar on each date. Zero rates are the yields on single payments. Forward rates are what the curve implies for borrowing between two future dates. Compare what a dollar grows to over ten years with what it grows to over five, and the extra growth gives the rate for years five to ten.`,
    example: `The {in.par}-point curve dips out to two years and then climbs, so the ten-year yield is {slope} above the two-year. The 30-year zero rate comes out at {z}, above the par yield, and a dollar due in 30 years is worth {df} dollars today.

The rate for five years starting five years from now is {fwd}. Look at the forward line on the chart, where it peaks at {maxf} and then drops. Nothing happened in the market there. It is the corner where straight-line interpolation changes slope, and forwards magnify every corner.`,
    practice: `Rates desks build their curves before they price anything, so an error here spreads to every trade. A Treasury curve is fitted to government bonds. A swap desk builds its own from futures contracts and swaps. Both use smoother interpolation than the straight lines on this page.

Economists watch the shape. An inverted curve, with short yields above long ones, has come before most US recessions, although the delay varies from months to years.`,
    mistakes: [`Discounting every cash flow at the ten-year yield.`, `Reading forward rates as forecasts. They include a premium for tying up money.`, `Ignoring jagged forwards. They usually mean a bad input or crude interpolation, and a trade that starts or ends near the jump will be mispriced.`, `Putting a semiannual rate into a formula that expects a continuous one.`],
  },
  'interest-rate-swap': {
    idea: `A swap trades one stream of interest for another. One side pays a fixed rate, the other pays whatever the floating rate turns out to be, both on the same notional amount. The notional never changes hands.

It exists because people have the wrong kind of debt. A company that borrowed at a floating rate and wants certainty can pay fixed on a swap and turn its loan into a fixed one, without asking the bank to rewrite it.`,
    how: `Value the two legs and subtract. The fixed leg is a set of known payments, so discount them. The floating leg looks harder, because future rates are unknown, but it has a shortcut: a floating-rate note that pays the market rate is always worth par on a reset date. Per dollar of notional, the principal is worth the final discount factor, so the interest is worth one minus that.

The par swap rate is the fixed rate that makes the two legs equal. A swap agreed at that rate is worth zero on day one. After that its value moves with rates, much like a bond: paying fixed is similar to being short a bond.`,
    example: `You pay {in.fixed} fixed for {in.tenor} years on {in.notional}. The par rate on this curve is {par}, a little lower, so you are paying slightly too much. The swap is worth {npv} to you.

Its DV01 is {dv01}. A rise of one basis point in rates earns you about that much, because the payments you have fixed become a better deal. The annuity factor of {annuity} turns a rate gap into dollars: the gap, times the annuity, times the notional gives the value.`,
    practice: `Swaps are among the largest markets in the world by notional. Banks use them to match the duration of assets and liabilities, companies to fix their funding costs, and funds to take positions on rates with little cash.

Since the end of LIBOR, most dollar swaps reference SOFR, an overnight rate compounded over each period. Most trade through a clearing house, which collects margin every day and takes most of the counterparty risk out.`,
    mistakes: [`Confusing notional with risk. The DV01 is the exposure.`, `Thinking a swap at zero value costs nothing. The dealer's margin is inside the rate.`, `Forgetting that a swap ends early only at its market value. Borrowers who fixed before rates fell have had to pay to get out.`, `Describing "receive fixed" as the safe side. It loses when rates rise.`],
  },
  'caps-floors-swaptions': {
    idea: `These are options on interest rates. A cap pays out when rates rise above a level, so it insures a borrower. A floor pays when they fall below, so it insures a lender. A swaption gives the right to enter a swap at a rate agreed today.

They are priced like stock options with one difference that matters: rates can be close to zero, or below it.`,
    how: `A cap is a strip of small options, one for each quarter. Each pays the excess of the rate over the strike for that quarter, and nothing if the rate is lower. A swaption is a single option on the swap rate. Its payoff is spread over the life of the swap, so it is multiplied by the annuity, the value today of one dollar a year over that life.

Two models dominate. Black-76 assumes percentage moves, so volatility is quoted as a percentage of the rate. The Bachelier, or normal, model assumes absolute moves, so volatility is quoted in basis points. Traders prefer the second for rates: a move of 90 basis points a year means the same thing at 1% and at 5%, and negative rates cause no trouble.`,
    example: `The default is a payer swaption: the right, in {in.expiry} year, to pay {in.strike} fixed for {in.tenor} years on {in.notional}. The forward rate is {in.forward}, just below the strike, so at that rate there would be no payoff: the intrinsic value is {intrinsic}.

The option still costs {price}, or {bp} of notional, and all of it is time value. A rise of one basis point in the forward rate adds {delta}, and one more basis point of volatility adds {vega}. For daily moves, divide the annual volatility by 16: at {in.normalVol} basis points a year, a typical day is about six.`,
    practice: `Mortgage investors buy swaptions because homeowners hold an option to refinance, and the hedge needs an option too. Companies buy caps on floating-rate loans, and lenders often require one. Hedge funds trade volatility through straddles of payer and receiver swaptions.

Desks do not use a single volatility. They keep a cube indexed by expiry, underlying length, and strike, and interpolate across it.`,
    mistakes: [`Comparing a lognormal volatility with a normal one. Multiply the first by the forward rate for a rough match.`, `Taking the volatility quoted for one cap and using it on a cap with another strike or length.`, `Buying a cap far above current rates because it is cheap, then finding it protects against little.`, `Forgetting the annuity. A swaption's payoff covers every payment on the swap, even when it settles in one sum.`],
  },
  'short-rate-models': {
    idea: `A stock can double and stay there. Interest rates do not behave like that. They wander, but they get pulled back toward some normal level by central banks and the economy. Short-rate models put that pull into an equation.

From one random short-term rate they derive the price of every default-free bond. That is their appeal: all maturities, and the options on them, are priced from the same source and cannot contradict each other.`,
    how: `Each instant, the rate moves toward its long-run level at a speed called kappa, and receives a random shock. In the Vasicek model the volatility of that shock is constant, so rates can go negative. In Cox-Ingersoll-Ross the volatility shrinks as the rate falls, which keeps the rate at or above zero.

The price of a bond that pays one dollar at maturity is the average of the discount factor over every possible path, with probabilities adjusted for risk. Both models are simple enough for that average to have an exact formula, so the zero curve comes from algebra and not from simulation. The paths on the page are there to show the behavior behind it.`,
    example: `Starting at {in.r0} with a long-run level of {in.theta}, the expected rate in ten years is {mean}, almost all the way home. On average, half of any gap closes in {half}.

The uncertainty does not grow without limit, as it would for a stock. It settles at about {sd}. The ten-year zero rate is {z10}, above the long-run level because the path starts higher. The chance of a negative rate at the horizon is {neg}. Double the volatility and it becomes a real possibility.`,
    practice: `Neither model can match today's market curve exactly, so trading desks use Hull-White, which is Vasicek with a drift that varies in time to fit the curve. It remains a workhorse for Bermudan swaptions and callable bonds, where the short rate has to be followed through many decision dates.

The simple versions still earn their place in risk scenarios, insurance liability models, and any setting where a plausible long-run distribution matters more than an exact fit.`,
    mistakes: [`Estimating kappa from a few years of data. Mean reversion is slow, and short samples overstate it badly.`, `Mixing real-world and risk-neutral parameters. The two drifts differ by a risk premium.`, `Calling negative rates a bug. Several countries had them for years.`, `Using a one-factor model for a product that depends on the slope of the curve. With one factor, every rate moves together.`],
  },
  'interest-rate-tree': {
    idea: `A tree replaces an infinity of possible futures with a handful you can draw. At each step the short rate goes up or down, and because an up followed by a down lands in the same place as a down followed by an up, the number of nodes stays small.

This version adds a feature seen in real markets: uncertainty about the near future is larger, step for step, than uncertainty about the far future.`,
    how: `Three inputs shape the tree. The drift shifts the center up or down with time. The initial volatility sets how fast the branches spread. The decay parameter alpha shrinks each new shock, so the standard deviation grows quickly at first and then levels off.

Setting alpha to zero gives the Ho-Lee structure, where shocks never fade. With alpha above zero, distant rates vary less than Ho-Lee suggests, which has an effect similar to mean reversion.`,
    example: `The rate starts at {in.r0} and drifts up {in.drift} basis points a year. After {horizon}, the expected rate is {mean}, with a standard deviation of {sd}. The highest node is {high} and the lowest is {low}.

Those extremes are unlikely. Reaching the top takes an up move at every one of the {in.periods} steps, a chance of one in 64. Most of the probability sits in the middle rows.`,
    practice: `Trees price anything with a decision in it. For a callable bond, walk backward from maturity and at each node ask whether the issuer would call. For a Bermudan swaption, ask whether the holder would exercise. Simulation struggles with those questions, because it runs forward in time while decisions depend on what comes later.

Some textbooks number these models from simple to complex and call this one Model 3. The page stops at the tree itself. A production model would also fit the drift to today's curve and then work backward through the nodes to a price. The nodes here are few enough to check by hand.`,
    mistakes: [`Taking too few steps. A six-step tree shows the idea and would misprice a real option.`, `Reading the extreme nodes as likely scenarios.`, `Ignoring negative nodes. Decide whether your product can handle them before you choose a normal model.`, `Pricing from a tree that has not been calibrated to the current curve. It will not even price a plain bond correctly.`],
  },
  'forward-futures-pricing': {
    idea: `The fair futures price is not a forecast. It is the cost of buying the thing today and carrying it to the delivery date. If the futures price were higher than that, you could buy the asset, sell the future, and lock in a profit. Enough people do this to keep the two in line.

So a futures price above today's price does not mean the market expects a rise. It usually means that money costs something.`,
    how: `Start with the spot price and add the cost of financing the purchase. Subtract whatever the asset pays you while you hold it: dividends on an index, interest on a currency. For a commodity, add storage, and subtract the convenience yield, the benefit of having the physical goods at hand. That benefit is inferred from prices and never paid in cash, so commodity futures are tied to spot more loosely.

If the total is positive, longer contracts cost more, which is called contango. If holding the goods is valuable enough, longer contracts cost less, which is backwardation.

A future also settles every day. Gains and losses move through a margin account, and if the balance falls below the maintenance level, you top it up at once or lose the position.`,
    example: `An index stands at {in.s}. Financing costs {in.r} and dividends pay {in.q}, so the net carry is {carry} a year. The fair price for a contract half a year out is {fair}. The market quotes {in.market}, which is {gap} too high.

That gap is worth {arb} per contract to someone who can buy the shares and sell the future. Put another way, the quoted price implies a financing rate of {implied}. If you can borrow for less, the trade pays, before costs.

The margin account is a separate example: a buyer of {in.contracts} contracts. They control {notional} of index on a small deposit, which is leverage of {lev}. On this simulated path the account needed {calls} top-ups.`,
    practice: `Index arbitrage desks watch this relationship all day and trade baskets when it slips. They watch the implied financing rate more than the price gap. It tends to rise when banks are short of room on their balance sheets, as at year-end.

Hedgers live with the margin account. A producer who sells futures against oil in the ground gains on the oil and loses on the futures when prices rise, but only the loss is due in cash that day. Sound hedges have failed for lack of cash to meet the calls.`,
    mistakes: [`Reading contango as a bullish forecast.`, `Forgetting dividends. Around the main payment season they move fair value visibly.`, `Rolling a long commodity position in steep contango and wondering why the return trails the spot price.`, `Sizing by initial margin. The exposure is the full contract value.`],
  },
  'currency-forward': {
    idea: `A currency forward fixes today the exchange rate for a deal that settles later. An exporter who will receive euros in six months can know now how many dollars they will become.

The forward rate differs from the spot rate, and people often read that difference as a prediction. It is arithmetic: the gap between the two countries' interest rates sets it.`,
    how: `You hold euros and want dollars in six months. You can invest the euros and agree today to sell the proceeds forward. Or you can sell the euros now and invest the dollars. Both routes must end with the same number of dollars, or there is a free profit. The forward rate is the number that makes them equal.

Dealers use simple interest and a day count. Dollars, euros, and yen count the actual days over a 360-day year. Sterling, rupees, and Canadian dollars use 365. The result is quoted as forward points, the difference from spot, counted in pips. For most pairs a pip is 0.0001. The points hardly move when spot does, so a dealer can quote them while spot jumps around.`,
    example: `Spot is {in.rate} dollars per euro. Dollars earn {in.rp} and euros {in.rb}. For the {days} days between the two dates, the forward comes to {out}, which is {pips} pips above spot.

The euro is worth more forward because it pays less interest. That is an annualized premium of {ann}, close to the rate gap. A company that sells euros forward locks in {out} dollars for each one, whatever spot does in between.`,
    practice: `Corporate treasurers hedge invoices this way, and importers fix costs before they set prices. Fund managers who own foreign shares sell the currency forward and renew the hedge as it expires, paying or earning the rate gap as they go. A US investor hedging euros or yen has earned that gap in recent years, because dollar rates were higher.

In currencies with capital controls, a non-deliverable forward settles the difference in cash, usually dollars. Its price can stray from this formula, because the arbitrage cannot be done freely.`,
    mistakes: [`Calling the forward a forecast of spot. As a predictor it does poorly.`, `Turning the pair around. In EUR/USD the euro is the base, and swapping the two rates flips the sign of the points.`, `Using a 365-day count for dollars. On large amounts the error is visible.`, `Hedging a sale that may not happen. If the deal falls through, you are left with a naked currency position.`],
  },
  'interest-rate-parity': {
    idea: `Why not borrow where rates are low and lend where they are high? Because the exchange rate can move against you. And if you lock in the exchange rate with a forward, the forward price takes back exactly what you hoped to gain.

That is covered interest parity. It is one of the most reliable relationships in finance, and its exceptions are instructive.`,
    how: `The trade can run in two directions. In one, you borrow at home, convert at spot, invest abroad, and sell the proceeds forward. In the other, you borrow abroad, convert, invest at home, and buy back the foreign currency forward to repay the loan. If the forward rate does not offset the interest gap, one of these loops makes a riskless profit. Banks run that loop until the profit is gone.

The result is simple: the currency with the higher interest rate must be cheaper in the forward market, by roughly the rate difference.`,
    example: `Spot is {in.spot}, the domestic rate is {in.rd}, and the foreign rate is {in.rf}. The fair one-year forward is {f}, a premium of {prem} on the foreign currency.

Suppose the market quotes {in.market}. Borrow {in.notional} at home, convert it, invest it abroad, and sell the proceeds forward at the quoted rate. After repaying the loan, {profit} is left with no risk. The profit is less than one percent of the amount borrowed, which is why this game belongs to institutions with very low costs.`,
    practice: `Before the financial crisis, deviations in the major currencies were usually small and brief. In 2007 a gap opened that has persisted, in varying size. It is called the cross-currency basis. Closing it takes room on a bank's balance sheet, and regulation has made that room expensive. The basis widens at quarter-end, when banks shrink their books for reporting.

Investors who skip the forward and hold the high-yielding currency anyway are running the carry trade. On average it has paid. It also collapses suddenly in crises, when everyone unwinds at once.`,
    mistakes: [`Confusing covered parity, which arbitrage enforces, with uncovered parity, a theory about expected spot rates that fits the data badly.`, `Reversing domestic and foreign in the formula.`, `Counting a forward premium as a gain. It pays you back the interest you gave up.`, `Leaving out the bid-ask spread. It eats most apparent arbitrages.`],
  },
};
