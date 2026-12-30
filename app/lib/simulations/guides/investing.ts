import type { Guide } from './types';

export const investing: Record<string, Guide> = {
  'retirement-income': {
    idea: `Retirement planning has two unknowns that matter: what markets will do, and how long you will live. A plan based on average returns ignores the first. It works on paper and fails for a good number of the people who follow it.

This page runs your plan through a thousand random market histories and counts how many times the money lasts.`,
    how: `While you work, savings grow and you add to them. After that, you withdraw enough each year to cover spending beyond your pension or Social Security, adjusted for inflation and tax.

Once withdrawals begin, the order of returns matters as well as the average. Losses in the first few years force you to sell more when prices are low, and the portfolio may never recover. The same returns in the opposite order can leave you with far more. Planners call this sequence risk, and no average can show it.`,
    example: `Start at {in.age} with {in.saved}, save {in.add} this year, and raise that by {in.growth} a year. At {in.retire} you have {nest}, or {nestr} in today's money. At average returns the plan could support {income} of spending a year, more than the {in.spend} you want, and it needs only {need} at retirement.

So the plan looks comfortable, and yet it lasts to {in.until} in only {ok} of the histories. The rest run out because bad years came early or came often.`,
    practice: `The well-known 4% rule came from this kind of work. William Bengen tested US history in 1994 and found that withdrawing 4% at first, then keeping pace with inflation, survived every thirty-year period. It is a starting point, tied to one country's good century.

Many advisers aim for a success rate of 75% to 90%, not 100%. Chasing certainty means living on less than you could for decades. Real people also adjust: they spend a bit less after a bad year, and that alone raises the odds a great deal.`,
    mistakes: [`Planning to the average life expectancy. About half of people live longer.`, `Forgetting tax on withdrawals from a traditional account.`, `Becoming too cautious too early. Thirty years of inflation is a risk as well.`, `Treating a home as a retirement fund without a plan to sell it.`],
  },
  'net-worth': {
    idea: `Add up what you own, subtract what you owe, and the result is your net worth. It is a balance sheet for a household. Income tells you how fast the tap is running. Net worth tells you how much is in the tub.

The single figure is less useful than its direction, and than the mix of things behind it.`,
    how: `Assets differ in how easily they can be used. Cash pays for a broken furnace today. A house does not, unless you sell it or borrow against it. Retirement accounts sit in between, with taxes and penalties.

So the health checks look at composition. How many months could you live on cash? How much of what you own belongs to lenders? How much is tied up in one building?

The projection grows investments and property at different rates, adds your savings, and pays down debt. Early on, saving does most of the work. Later, growth takes over.`,
    example: `Assets of {assets} less debts of {debts} leave {net}. Cash covers {months} of spending. The home provides {home} of equity.

Continue saving {in.save} a year, and in {in.t} years net worth reaches {future}. Raise the return by two points, then raise the savings by a third instead. For the first eight years the extra saving is worth more, and it is the one you control.`,
    practice: `Update it twice a year. More often and you are only watching the market. Lenders ask for the same statement when you apply for a large loan, and divorce lawyers and estate planners start from it too.

For a stricter figure, count traditional retirement accounts after the tax you will owe, and leave out cars and furniture.`,
    mistakes: [`Valuing the house at the best price on the street.`, `Counting a pre-tax retirement account in full.`, `Paying extra on a 3% mortgage while a credit card charges 24%.`, `Comparing yourself with averages. A few very rich households pull them up, so look at the median.`],
  },
  'lump-sum-growth': {
    idea: `Put a sum of money away and leave it alone. What will it be worth? Any calculator will multiply it out at a fixed return. The honest answer is a range, and the range gets wider in dollars every year.

Three quiet forces work against you as well: fees, tax, and inflation.`,
    how: `Returns compound, so luck compounds too. After many years the outcomes fan out, with a long tail on the high side. The median is the result you beat half the time. The average is higher, because a few outcomes are enormous.

A fee is taken every year from the whole balance, so it compounds against you. Tax comes at the end, on the gain. Inflation does not change the number in the account, only what it buys.

You could also invest the money in installments. That lowers the regret of buying just before a fall. On average it costs a little, because the cash sits idle while markets tend to rise.`,
    example: `Invest {in.amount} for {in.t} years in the balanced mix. The median outcome is {median}. One time in ten it is below {lo}, and one time in ten above {hi}.

After tax and in today's money, the median is {real}. That is still a gain, though a much smaller one than the headline. The low fee of {in.fee} costs {fees} on average over the period. Raise it to 1.5%, change nothing else, and the median falls by almost a quarter.`,
    practice: `Someone who inherits money or sells a business faces this choice directly. Research on US, UK, and Australian history finds that investing at once beat spreading it over a year about two thirds of the time. If a sudden fall would make you sell, spread it out. A slightly worse plan that you follow beats a better one you abandon.`,
    mistakes: [`Planning around the average instead of the median.`, `Comparing a future balance with today's prices.`, `Dismissing a 1% fee as small. Over thirty years it takes about a quarter of the final value.`, `Holding cash for years while waiting for a good time to begin.`],
  },
  xirr: {
    idea: `Real money moves on awkward dates. You invest some in January, more in September, take a little out in June, and check the value in December. What did you earn? Dividing the gain by the total ignores time. XIRR does not.

It looks for the yearly rate at which your payments, each growing from its own date, would add up to exactly what you got back.`,
    how: `Give every cash flow a sign: out of your pocket is negative, back into it is positive. Then search for the rate that makes their present values add up to zero, using the exact number of days for each. There is no formula, so the computer tries values until it fits.

The result weights returns by the money at work. Invest most of it just before a good year, and XIRR is high. Two investors in the same fund can have different XIRRs, because they moved their money at different times.`,
    example: `You paid in {paid} over {years} and got back {moic} as much, a gain of {gain}. The XIRR is {xirr} a year.

Compare it with an alternative that earns a steady {in.hurdle}. Grow every flow to the last date at that rate, and what you received is worth {pme} what you paid in. Private equity investors make the same comparison with the actual returns of a stock index, and call it the public market equivalent.`,
    practice: `Fund investors use XIRR for private equity and property, where the manager decides when to call and return cash. For a stock-picking fund that clients enter and leave as they please, the fair measure is the time-weighted return, which removes the effect of their timing.

Excel shows #NUM! when it cannot find a rate, and a better starting guess often helps. The quieter problem is money that changes direction more than once, as it does here. Then several rates can fit, so try a few guesses and see whether they agree.`,
    mistakes: [`Forgetting to enter the current value as a final inflow.`, `Reversing the signs.`, `Annualizing a few weeks. One good month can look like a spectacular year.`, `Judging a deal by its rate alone. A 40% return on a small sum for three months may matter less than 15% on a large one for five years.`],
  },
  cagr: {
    idea: `An investment grew over several years, with ups and downs along the way. The compound annual growth rate replaces that journey with one steady rate that starts and ends at the same points.

That makes different periods comparable. It also hides everything in between, so use it with care.`,
    how: `Divide the end by the start, take the root for the number of years, and subtract one. The root matters. An 85% gain over seven years is not a seventh of 85% a year, because each year builds on the last.

Subtract inflation properly, by dividing the growth factors, and you get real growth. For a quick feel, divide 72 by the rate to estimate the years needed to double.`,
    example: `Growing from {in.start} to {in.end} in {in.t} years is a CAGR of {cagr}. Dividing the total gain by {in.t} gives {avg} a year, which overstates it. After inflation, the gain is {real} a year.

At this pace the money doubles every {double}. The rule of 72 gives nearly the same answer in your head.`,
    practice: `Companies quote it for revenue, analysts for markets, and funds for performance. The first thing to check is the dates. A five-year figure that starts at the bottom of a crash looks heroic, and the same company measured from the previous peak may look ordinary.

When comparing two investments, put a measure of risk beside it. The same CAGR can come from a calm ride or a terrifying one.`,
    mistakes: [`Averaging yearly returns. Up 50% and down 50% averages to zero and leaves you 25% poorer.`, `Using it when money was added or withdrawn. Use XIRR.`, `Projecting it forward as if growth were a law.`, `Computing it from a tiny base, where a small start makes any growth look enormous.`],
  },
  'stock-profit-loss': {
    idea: `You bought at one price and sold at another. The difference is not quite your profit. Commissions, dividends, and tax each have a say, and in the US the calendar has a say in the tax.

What counts is the amount left after all of them.`,
    how: `Your cost basis is what you paid, plus the commission to buy. Proceeds are what you received, less the commission to sell. The gain is the difference, on the shares you sold. The rest of the position has an unrealized gain that is not taxed yet.

The holding period decides the rate. Hold for more than one year and the US taxes the gain at the long-term rate, 15% for most people. Sell a day too early and it is taxed as ordinary income.

Losses are useful. They offset gains, then up to $3,000 of other income a year, and the rest carries forward.`,
    example: `You bought {in.qty} shares at {in.buy} and sold {in.sold} of them at {in.sell}. The gain is {gain}, a return of {pct}. You also received dividends of {in.div} a share on all {in.qty}. The shares were held for more than a year, so the gain and the dividends are taxed at {in.long}. That comes to {tax}, and you keep {net}.

The shares you still own are worth {left} and carry {open} of gain that has not been taxed. Waiting has a value: money you have not yet paid in tax keeps working for you.`,
    practice: `Investors sell losing positions near the end of the year to offset gains, which is called tax-loss harvesting. The wash sale rule is the trap. Buy the same stock within 30 days before or after, and the loss is postponed. Buy it in your IRA, and the loss is gone for good.

If you bought in several lots, you can choose which to sell. Picking the ones with the highest cost gives the smallest gain. Check the dates too, because a small short-term gain can be taxed more than a larger long-term one.`,
    mistakes: [`Selling a week before the holding period turns long-term.`, `Letting tax decide everything. A 15% tax on a gain beats a 40% fall in the stock.`, `Ignoring dividends when judging a holding.`, `Thinking a stock must get back to your purchase price. It does not know what you paid.`],
  },
  'stock-split': {
    idea: `Cut a pizza into sixteen slices in place of eight, and there is no more pizza. A stock split does the same to a company. You own more shares, each worth less, and your stake is unchanged.

Even so, people care, and sometimes for good reasons.`,
    how: `In a 10-for-1 split, every share becomes ten and the price falls to a tenth. Your cost basis is divided the same way, so tax is unaffected. Option contracts are adjusted so that holders are neither better nor worse off.

A reverse split runs the other way, turning many cheap shares into fewer expensive ones. If the numbers do not divide evenly, the company usually pays cash for the fraction, and that is a small taxable sale.`,
    example: `You hold {in.qty} shares at {in.price}. After the split you have {shares} at {price}, still worth {value} in total. Your basis falls to {basis} a share, and the unrealized gain stays at {gain}.

An option with a strike of {in.strike} now has a strike of {strike}, and you hold {contracts} contracts for each one you had. Load the reverse split preset to see how cash for a fraction arises.`,
    practice: `Companies split to keep the price of one share within reach and to make options, which cover a hundred shares, more affordable. Fractional trading has weakened that argument. The announcement still tends to come after a strong run, so it often looks like good news.

Reverse splits are mostly defensive. US exchanges can delist shares that stay below a dollar, and a reverse split buys time.`,
    mistakes: [`Reading a price chart that has not been adjusted. A split looks like a crash.`, `Buying because a split makes the stock "cheaper".`, `Forgetting to adjust earnings and dividends per share for earlier years.`, `Treating a reverse split as a recovery.`],
  },
  'margin-trading': {
    idea: `Borrow half the price of a stock, and a 1% move in the price changes your own money by 2%. That works in both directions, and the loan does not shrink when the stock does. Trading on margin is a mortgage on something whose price changes every second.

The lender protects itself with a rule. If your own share of the position falls too low, you must add money or it will sell you out.`,
    how: `The initial margin is the part you must pay yourself, at least 50% in the US under Regulation T. The maintenance margin is the minimum share you must keep. By rule it is 25% for stock you own and 30% for most short positions, and brokers often ask for more.

As the price falls, the loan stays the same and all of the loss comes out of your share. At one particular price your share reaches the minimum, and the call comes. You can work that price out on the day you buy, but the broker may raise the minimum later.

Selling short is the mirror image. You borrow shares, sell them, and hope to buy them back for less. A rising price is the danger, and it has no ceiling.`,
    example: `You buy {in.qty} shares at {in.price}, half with your own money. The stock rises to {in.close}. Without borrowing you would have earned {plain}. With it, you earn {roe}, after paying {int} in interest.

The margin call would come at {call}. That is a fall of a third, and by then two thirds of your own money would be gone. Load the preset with a 25% fall to see the other side of the same arithmetic.`,
    practice: `Hedge funds borrow through prime brokers, who set margin by the risk of the whole portfolio and can raise it at short notice. Forced selling feeds on itself: prices fall, calls go out, holders sell, and prices fall again. It was visible in 1929, in 1998, and in the collapse of Archegos in 2021.

If you do borrow, borrow far less than the limit. The distance to the margin call is your safety.`,
    mistakes: [`Assuming that the broker will wait. It can sell without asking, and choose what to sell.`, `Ignoring interest on a position held for years.`, `Shorting a heavily shorted stock. Buyers can force the price up and you out.`, `Adding money to meet a call on a position you no longer believe in.`],
  },
  'certificate-of-deposit': {
    idea: `A certificate of deposit is a simple bargain. You promise to leave your money alone for a fixed time, and the bank usually promises a fixed rate. That rate will not fall if market rates do, and it will not rise either.

The Indian version is called a fixed deposit. The bargain is the same, but compounding, penalties, and deposit insurance follow local rules.`,
    how: `Interest is added to the balance at set intervals, daily at many US banks and quarterly at Indian ones, and from then on it earns interest itself. The APY includes that effect, so it is the figure to compare.

The price of breaking the promise is a penalty, usually a number of days of interest. If you leave very early, it can take some of your deposit as well.

The decision is really about rates. Locking in is right if you expect them to fall. A savings account is better if you might need the money or expect them to rise.`,
    example: `A deposit of {in.amount} at {in.rate} for {in.t} months grows to {final}. The interest is {int}, only {extra} more than simple interest would give. At these rates and terms, compounding is a detail. The APY is {apy}.

Withdraw after {in.out} months and you leave with {early}. A savings account would have left you {abs.vs} better off. At that point the penalty has cost more than the higher rate earned.`,
    practice: `Savers use CDs for money with a date attached: a tuition bill, a house deposit. US deposits are insured up to $250,000 per person, per bank, in each ownership category, so larger sums are spread across banks.

Compare with a US Treasury of similar length: a bill for up to a year, a note beyond that. The interest is free of state income tax, which often tips the balance in states that have one. A brokered CD, bought through an investment account, is a third choice. You can sell it before maturity if there is a buyer, at a price that depends on rates.`,
    mistakes: [`Letting it renew automatically at a poor rate.`, `Comparing the stated rate of one with the APY of another.`, `Locking up an emergency fund.`, `Overlooking a call feature that lets the bank repay you early if rates fall.`],
  },
  'deposit-schedule-and-ladder': {
    idea: `One long deposit usually pays more, but it locks up everything. Several short ones keep the money close, but you face a new rate each time. A ladder does some of both: split the money across several terms, and roll each one into the longest term when it matures.

After the first few years you own only long deposits, and one of them comes due every year.`,
    how: `Say you make five equal deposits, for one to five years. When the one-year deposit matures, put it into a new five-year one. A year later the two-year deposit matures, and you do the same. The steps keep moving.

You are no longer betting on the level of rates on a single day. If they rise, a fifth of the money gets the new rate every year. If they fall, most of it is still earning the old one.`,
    example: `Spread {in.amount} across the {in.rungs} rungs, and after five years the ladder is worth {ladder}. A single long deposit would reach {single}, a difference of {abs.diff}. That is what the ladder's flexibility costs here when rates stand still.

Now set rates to rise by half a point a year. The ladder beats the long deposit, and rolling a one-year deposit beats both. Set them to fall by the same amount, and the order reverses. The ladder comes second each time, which is the point of it when you cannot tell which way rates will go.`,
    practice: `Retirees match the rungs to years in which they will need the cash. Company treasurers ladder Treasury bills to cover payrolls. Bond investors do it with individual bonds, which avoids having to sell at a bad price.

A ladder is also good for behavior. It gives you a yearly appointment with your money and removes the urge to guess where rates are going.`,
    mistakes: [`Building one with so many rungs that the amounts are not worth the trouble.`, `Breaking the pattern to chase a promotional rate.`, `Using a ladder when the curve is steeply inverted and short terms pay the most, without thinking about why.`, `Forgetting that interest is taxed every year, even if you do not withdraw it.`],
  },
};
