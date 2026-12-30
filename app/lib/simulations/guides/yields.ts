import type { Guide } from './types';

export const yields: Record<string, Guide> = {
  'yield-converter': {
    idea: `The money market quotes the same return in several ways, and the numbers do not match. A Treasury bill at {in.rate} and a certificate of deposit at {in.rate} do not pay the same. One is quoted as a discount from face value, the other as interest on what you invested.

This converter puts any quote into the other four conventions, so that you compare returns and not habits.`,
    how: `Everything goes through one number: the return you actually earn over the holding period. Any quote can be turned into that, and that can be turned into any quote.

Three choices create all the differences. What do you divide by, the price you pay or the face value? How many days are in a year, 360 or 365? Does interest compound or not? The bank discount yield divides by face value on a 360-day year without compounding. The effective annual yield divides by price on a 365-day year with compounding. The money market and bond equivalent yields sit in between.`,
    example: `A bill is quoted at a {in.rate} bank discount yield with {in.t} days to run. Over the period you earn {hpy}. As a money market yield that is {mmy}, as a bond equivalent yield {bey}, and as an effective annual yield {eay}.

The effective figure is the highest, because it assumes you can reinvest on the same terms for a year. The quote is the lowest, because it measures the discount against face value, which is more than you put in, and counts only 360 days in the year.`,
    practice: `Corporate treasurers compare bills, commercial paper, repo, and deposits every morning, each quoted in its own way. Converting them to one basis is the first step before any decision.

Use the effective annual yield to choose. Use the quoted convention to trade, because the dealer will not quote anything else.`,
    mistakes: [`Ranking investments by their quoted yields when the conventions differ.`, `Entering a quarterly holding period return as an annual rate.`, `Treating the gap between two conventions as fixed. It widens as rates rise, and most gaps also change with the time to maturity.`],
  },
  'holding-period-yield': {
    idea: `The holding period yield is the plainest measure of return: what you gained, divided by what you paid. It needs no convention, and it leaves out one thing: how long it took.

A 1% return in a month and a 1% return in a year are very different results. Two holding period yields can be compared only when the periods match. The rest of this page puts time back in.`,
    how: `To annualize, decide whether the gain can be reinvested. The effective annual yield assumes it can and compounds it over the year. The money market yield multiplies by the number of periods in a 360-day year and stops there.

The bond equivalent yield finds the six-month rate that compounds to the same result, and doubles it. That is how US bonds are quoted, so it lets you set a bill beside a note.`,
    example: `You earn {in.rate} over {in.t} days. Compounded, that is an effective annual yield of {eay}. Quoted as simple interest on a 360-day year it is {mmy}, and the bond equivalent is {bey}.

As a bank discount yield the same investment would be quoted at {bdy}. Nothing about the investment changed between those four numbers.`,
    practice: `Traders use the holding period yield for the profit on a single position. Portfolio reports chain several of them together into a time-weighted return, which is the fair way to judge a manager who does not control when clients add money.`,
    mistakes: [`Annualizing a very short period. A lucky 2% day compounds into an absurd figure.`, `Leaving out income received along the way.`, `Averaging holding period yields of different lengths.`],
  },
  'effective-annual-yield': {
    idea: `The effective annual yield is what your money would grow by in a full year if you kept reinvesting on the same terms. It puts every investment on the same footing, whatever its length and however it is quoted.

If you learn one conversion, learn this one.`,
    how: `Add one to the return for the holding period, raise that to the number of such periods in a year, and subtract one. A gain of 1.1% over a quarter becomes slightly more than four times 1.1%, because each quarter earns on the ones before it.

Going the other way, take a root to find the return for any shorter period. The page does this for two periods at once, so you can see what the same yield is worth on securities of different lengths.`,
    example: `At an effective yield of {in.rate}, an investment of {in.t} days earns {hpy}. The same return is a bond equivalent yield of {bey}, a money market yield of {mmy}, or a bank discount yield of {bdy}.

Every quoted figure is lower than the effective one. A shopper who compares a bill's discount rate directly with a savings account's APY can end up picking the worse product.`,
    practice: `US banks must disclose the effective rate on savings, where it is called APY. Loans must show an APR, which can include fees but leaves out compounding, so it looks smaller. Both are set by law, and on compounding each happens to flatter the seller.

Analysts use the effective yield when they discount cash flows that arrive at irregular times.`,
    mistakes: [`Assuming that you can reinvest at the same yield. If rates fall, you will not earn it.`, `Dividing an effective yield by twelve to get a monthly rate. Take the twelfth root of the growth factor.`, `Comparing an APY on savings with an APR on a loan.`],
  },
  'bond-equivalent-yield': {
    idea: `Most US bonds pay interest twice a year, and their yields are quoted by a shortcut: take the six-month yield and double it, with no compounding between the halves. The result is called the bond equivalent yield, and it is a little lower than the true annual return.

The convention survives because everyone uses it. What matters is knowing when you are looking at one.`,
    how: `Divide the bond equivalent yield by two to get the six-month return. Compound it twice for the effective annual yield. From there every other convention follows.

For a shorter investment, this page works backward. It annualizes the return, finds the six-month rate that would compound to the same thing, and doubles it. The Treasury's own figure for bills of six months or less skips the compounding and scales the return by days, so it comes out slightly lower.`,
    example: `A yield of {in.rate} means half of that every six months. Compounded, it is {eay}. Over {in.t} days the investor earns {hpy}, which a money market desk would quote as {mmy} and a bill dealer as {bdy}.

The gap between the quoted and the effective figure is small at this level, and it widens quickly as yields rise. A 10% bond equivalent yield is 10.25% effective.`,
    practice: `Anyone comparing US Treasuries with European government bonds needs this step, because most European bonds pay once a year and are quoted on an effective basis. The US bond with the lower quoted yield may be the better one.

Credit spreads have the same trap. Subtract yields only after both are on the same basis.`,
    mistakes: [`Comparing a semiannual yield with an annual one directly.`, `Using the discount rate of a bill as if it were its bond equivalent yield.`, `Compounding a figure that is already effective.`],
  },
  'money-market-yield': {
    idea: `Large bank deposits and repo quote simple interest on the amount invested, over a 360-day year. Commercial paper uses the same year but is usually quoted as a discount. The 360 is a relic of hand calculation. It is also a quiet bonus for lenders, who collect interest for 365 days on a rate stated for 360.

This page converts that quote into the yields used elsewhere.`,
    how: `Multiply the rate by the number of days and divide by 360. That gives the return for the period. Add one, compound over a 365-day year, and you have the effective annual yield.

Compare it with the bank discount yield, which uses the same 360-day year but divides by face value. For a bill bought below face value the money market yield is always higher, because the same gain is divided by a smaller number.`,
    example: `A {in.t}-day deposit at {in.rate} pays {hpy} for the period. The effective annual yield is {eay}, noticeably above the quote. Part of the difference is compounding, and part is the five extra days in the year.

Its bond equivalent is {bey}. If the same return came from a Treasury bill, the bill would be quoted at {bdy}.`,
    practice: `SOFR, the rate under most floating-rate dollar loans and derivatives, also uses a 360-day year. A company that borrows at SOFR plus a margin therefore pays about one part in 72 more over a year than the headline rate suggests, before any compounding.

Money market funds report a seven-day yield, both with and without compounding, so check which one you have before comparing two funds.`,
    mistakes: [`Dividing by 365 when the contract says 360. On a large loan the difference is worth arguing about.`, `Treating the money market yield as compounded.`, `Assuming all currencies use 360. Sterling uses 365.`],
  },
  'bank-discount-yield': {
    idea: `A Treasury bill pays no coupon. You buy it for less than its face value and collect the full amount at maturity. The difference is your interest.

The market quotes that discount as a yearly percentage of face value. This is convenient for the Treasury and misleading for everyone else, because you did not invest the face value. You invested less.`,
    how: `Take the quoted rate, scale it by the days to maturity over 360, and you have the discount as a share of face value. Subtract it to get the price. Then the true return is the discount divided by the price.

Two flaws push the quote down. The denominator is too large, and the year is too short. The first gets worse with longer maturities and higher rates, so a one-year bill is understated more than a one-month bill.`,
    example: `A {in.t}-day bill quoted at {in.rate} returns {hpy} on the money actually paid. That is a money market yield of {mmy}, a bond equivalent yield of {bey}, and an effective annual yield of {eay}.

All three are above the quote. For this reason the Treasury publishes a second figure beside the discount rate, called the coupon equivalent. On bills of six months or less it uses simple interest over a 365-day year, so it sits a little below the bond equivalent yield shown here.`,
    practice: `You need the discount yield to read an auction result or enter a competitive bid, and you need one of the others to decide. Cash managers compare bills with repo on a money market basis. Investors compare them with notes on a bond equivalent basis.

For US taxpayers there is one more step. Interest on bills is free of state income tax, so a bill can beat a bank deposit that pays more.`,
    mistakes: [`Calling the discount rate a yield on investment.`, `Comparing it with the APY on a savings account.`, `Using the formula at long maturities or very high rates, where the implied price can become meaningless.`],
  },
  'purchase-price-yields': {
    idea: `You paid one amount and got back another. Between those two numbers and a count of days lies every yield the money market uses. This page starts from the cash, which is the safest place to start, and works outward.

When a quote confuses you, go back to the cash.`,
    how: `Add up what you received, including any income at the end, divide by what you paid, and subtract one. That is the return for the period. The four annual conventions then follow from the number of days.

The bank discount yield is the odd one out. It treats the final amount as a face value and measures the discount against that.`,
    example: `You pay {in.buy} and receive {in.sell} after {in.t} days, a gain of {gain}. The return for the period is {hpy}. Annualized, it is {eay} effective, {bey} bond equivalent, {mmy} as a money market yield, and {bdy} as a discount.

The range between the lowest and the highest is almost a quarter of a point, from one trade. When someone quotes you a yield, ask which convention it uses.`,
    practice: `Use it to check a statement, to settle what a short investment really earned, or to compare a promotional offer with a Treasury bill. It also works for a merger trade: buy the target below the offer price, and the holding period yield is your reward if the deal closes on time.`,
    mistakes: [`Leaving out fees, which belong in the purchase price.`, `Counting months when the contract counts days.`, `Annualizing a merger spread and forgetting the chance that the deal fails.`],
  },
  'quoted-price-yields': {
    idea: `Treasury bill futures are quoted as 100 minus a yearly discount rate, and this page reads a bill's price the same way. A quote of 95.80 means a rate of 4.20%. It does not mean that you pay 95.80, although it looks as if you do. Bill dealers usually quote the rate itself.

The trick keeps prices moving in the familiar direction: when rates fall, the quote rises, as a bond price would.`,
    how: `Subtract the quote from 100 to recover the discount rate. Multiply it by the days remaining over 360 to get the discount as a share of face value. Take that share off, and what is left is the invoice price.

For the true yields, divide the discount by what you paid, then annualize. Only the bank discount yield divides by face value.`,
    example: `A quote of {in.quote} with {in.days} days left on a bill of {in.face} gives an invoice price of {price}. The discount is {disc}, about 1% of face value. The full 4.20% would come off only if the bill had 360 days to run.

The effective annual yield is {eay}, the bond equivalent {bey}, and the money market yield {mmy}. The bank discount yield is {bdy}, which is just the quote read backward.`,
    practice: `Other short-term interest rate futures use the same notation, but the rate behind it is ordinary interest on the amount invested. A SOFR futures price of 96.00 implies a rate of 4.00%, and each basis point is worth a fixed $25 on the three-month contract. Traders read the strip of quotes as the market's path for the central bank.`,
    mistakes: [`Paying attention to the quote and forgetting to compute the invoice price.`, `Annualizing the full gap between 100 and the quote again.`, `Reading a futures-implied rate as a pure forecast. It carries a risk premium.`],
  },
  'compounding-converter': {
    idea: `"Six percent a year" is an incomplete sentence. Six percent compounded once, monthly, and continuously are three different amounts of money. The rate means nothing until you know how often interest is added.

This page finds the rates that are equal in disguise: different numbers that grow a deposit to the same value.`,
    how: `Divide the nominal rate by the number of periods in a year, add one, raise the result to the number of periods, and subtract one. That is the effective rate. Compound more often and it rises, but with shrinking gains. As the periods become infinitely short, growth approaches the exponential function, and the rate is called continuous.

To convert between frequencies, go through the continuous rate. It is the common currency, and it adds up across time in a way the others do not.`,
    example: `A nominal {in.rate} compounded monthly has an effective rate of {eay}. The same growth can be stated as {f2} semiannually, {f365} daily, or {cont} continuously. After {in.t} years, {in.amount} becomes {fv} under any of them.

Notice how close daily and continuous are. Past daily compounding there is almost nothing left to gain, whatever the advertisement says.`,
    practice: `Many credit cards quote an annual rate and compound daily, so a balance left unpaid for a year at 24% grows by over 27%. US mortgages usually charge interest monthly. US bond yields are quoted on a semiannual basis. Pricing models use continuous rates because the algebra is cleaner.

A common error in financial code sits between two correct formulas: one produces a rate in its own convention, and the next expects a different one.`,
    mistakes: [`Feeding a quoted bond yield into Black-Scholes without converting it to a continuous rate.`, `Comparing an APR with an APY.`, `Dividing an effective annual rate by twelve.`, `Expecting great things from daily compounding. The rate matters far more than the frequency.`],
  },
};
