import type { Guide } from './types';

export const loans: Record<string, Guide> = {
  mortgage: {
    idea: `The mortgage payment you see in an advertisement is not what a home costs each month. Property tax, insurance, and often mortgage insurance come on top. This page adds them all, then asks the two questions that matter: can you afford it, and would a different loan be better?`,
    how: `The loan payment is level, but what it pays for changes. On a 30-year loan, most of it is interest in the first years, because the balance is large. The share going to principal grows slowly, then quickly.

If you put down less than 20% on a conventional loan, the lender will usually make you pay for insurance that protects the lender. You can ask to have it removed when the balance reaches 80% of the home's original value. If your payments are up to date, it must end on its own once the original schedule reaches 78%.

Points are prepaid interest: pay now for a lower rate, and break even after some years. Refinancing is the same bargain in another form, with closing costs in place of points.`,
    example: `A {in.price} home with {in.down} down needs a loan of {loan}. Principal and interest come to {pi}, and the full monthly cost is {all}. Over the whole term the interest adds up to {int}, more than the loan itself.

Housing takes {front} of gross income, and all debts together {back}, inside the usual limits. If rates fall to {in.refi} after {in.when} months, refinancing saves {refi} a month and pays back its costs in {rbe}.`,
    practice: `Lenders look at the two income ratios, your credit score, and the down payment. A common guide is 28% of income for housing and 36% for all debts, though many programs allow more. What a lender will approve and what you can comfortably pay are different numbers.

The right way to compare two loans is over the time you expect to keep them. Most owners sell or refinance long before thirty years are up, so points that take eight years to pay back are often a poor buy.`,
    mistakes: [`Budgeting for principal and interest only.`, `Judging a refinance by the lower payment. Restarting a 30-year clock lowers the payment and can raise the total cost.`, `Forgetting to ask for mortgage insurance to be removed.`, `Using every spare dollar for the down payment and keeping nothing for repairs.`],
  },
  'loan-amortization': {
    idea: `Pay the same amount every month and the loan disappears on schedule. On a long loan the schedule holds a surprise: early on, most of your money goes to interest and the balance hardly moves. Late in the loan the reverse is true.

Once you see why, you also see why a small extra payment at the start is so powerful.`,
    how: `Each month, interest is charged on what you still owe. The rest of your payment reduces the debt. Next month you owe slightly less, so slightly less goes to interest and slightly more to principal. The process feeds itself.

An extra payment skips the queue. All of it goes to principal, and it saves the interest that amount would have cost for every remaining month. A dollar paid in year one saves decades of interest. A dollar paid in the final year saves almost none.`,
    example: `A {in.amount} loan at {in.rate} costs {pay} a month. An extra {in.extra} each month cuts {saved} from the interest and finishes {early} sooner, after {time}.

Even with the extra payments, total interest is {int}, so every dollar borrowed costs another \${ratio}. The two lines on the balance chart start out together and move apart as the years pass. The gap is debt you no longer pay interest on.`,
    practice: `An extra payment earns a guaranteed return equal to the loan's rate. That is a simple test. If the loan costs 6.5%, paying it down beats a savings account at 4%, and it probably loses to an employer's match on retirement savings, which can be 50% or 100%.

Tell the lender that the extra is for principal. Some systems treat it as an early payment of the next installment, which saves much less.`,
    mistakes: [`Overpaying a cheap mortgage while carrying a credit card balance.`, `Draining your emergency fund to prepay. You cannot easily get the money back.`, `Ignoring a prepayment penalty in the contract.`, `Waiting for a large sum. A dollar paid early saves more than a dollar paid late.`],
  },
  'loan-payment': {
    idea: `An equated installment spreads a loan into identical payments that clear the debt exactly at the end. With monthly payments, three inputs decide it: how much, at what rate, for how long.

The payment is what lenders advertise. The total cost and the true rate are what you should compare.`,
    how: `A dollar paid later is worth less than a dollar today, and the loan's rate says by how much. The formula finds the equal payment that makes all the installments together worth the amount borrowed today. A higher rate raises it. A longer term lowers it and raises the total, because you owe money for longer.

Fees complicate the picture. If a lender keeps 5% of the loan as a fee, you receive less but repay the whole amount. The annual percentage rate accounts for that. It is the rate at which those same payments are worth only the cash you really got.`,
    example: `Borrowing {in.amount} at {in.rate} for {in.t} years costs {pay} a month. Over {n} payments you repay {all}, of which {int} is interest.

There is a fee of {in.fee}, so the APR is {apr}, higher than the stated rate. With compounding, the effective cost is {eff} a year. Try a fee of 5% with a three-year term. The APR jumps, since the fee is larger and spread over less time.`,
    practice: `On consumer loans, US lenders must disclose the APR before you sign, so that offers can be compared. In India the same payment is called an EMI, and banks quote it for everything from phones to homes.

The table of rates and terms on this page is the one to use at a dealership. A salesperson who asks what monthly payment you want is offering to stretch the term.`,
    mistakes: [`Shopping by monthly payment.`, `Comparing a stated rate with an APR.`, `Taking a six- or seven-year loan on a car that loses value faster than you repay.`, `Overlooking a "flat" rate, which charges interest on the original amount throughout. The true rate can be nearly double.`],
  },
  'loan-deferment': {
    idea: `A lender offers to let you skip payments for a few months. It feels like a gift. Unless the interest is waived, it is another loan, quietly added to the first.

That does not make it a bad idea. If the choice is between a pause and a default, take the pause. Just know the price.`,
    how: `Unless it is waived, interest does not stop when payments do. Each skipped month adds to what you owe. When payments resume, something has to give. Either the payment rises, or the loan runs longer.

Keeping the payment the same is easier each month and dearer in total, because the added balance is carried to the end. There is a limit as well. If the pause is long enough and the rate high enough, the old payment no longer covers the interest and the loan never ends.`,
    example: `The loan had {b0} left after {in.paid} payments of {p0}. A pause of {in.pause} months adds {acc} of interest, and the balance grows to {b1}.

If the payment stays the same, {m1} of payments are left after the pause. Counting the months off, the loan ends almost a year later than planned, and the pause costs {cost} in all. That is more than the interest that built up during the pause, because the extra balance itself earns interest for the lender for years.`,
    practice: `Student loans in the US are the common case. On subsidized loans the government pays the interest during a deferment, so the pause costs nothing. On unsubsidized loans it builds up. Mortgage forbearance often moves the missed payments to the end of the loan, which is gentler.

If you can afford the interest during the pause, pay it. In this example that is less than half the normal payment, and it cuts the cost of the pause roughly in half.`,
    mistakes: [`Assuming that interest stops.`, `Failing to ask in writing how the missed payments will be collected. Some lenders want them all at once.`, `Pausing early in a long loan, when it costs the most, for convenience and not for need.`, `Stopping automatic payments before the lender has confirmed the pause.`],
  },
  'mortgage-prepayment-psa': {
    idea: `Buy a pool of home loans and you own a strange bond. Every borrower has the right to pay you back early, and they use it at the worst time for you: when rates have fallen and your money can only be reinvested for less.

So nobody knows when the cash will come. The market needed a common way to talk about speed, and the PSA benchmark became its language.`,
    how: `New loans are rarely prepaid, because people have just moved. The benchmark says that prepayments start near zero and rise steadily for thirty months, then hold at a yearly rate of 6%. That is 100 PSA. At 200 PSA the yearly rate is twice as high at every age.

Each month the investor receives interest, the scheduled principal, and any prepaid principal. Average life measures how long a dollar of principal stays outstanding. Faster speeds shorten it.

Whether speed helps you depends on what you paid. Above par, prepayments hurt, since you get back 100 for something that cost more. Below par they help.`,
    example: `At {in.psa} PSA, the pool has an average life of {wal}, although the loans run for thirty years. Prepayments return {pre} of the principal. With a pass-through coupon of {coupon} and a yield of {in.y}, the price is {px} per 100.

The price is above par, so faster prepayment is bad news. Load the preset at 400 PSA and the price falls toward 100. The duration of {dur} assumes the speed stays put, which is the assumption that fails.`,
    practice: `US agency mortgage bonds are one of the largest bond markets in the world. Investors compare them on option-adjusted spread, the extra yield left after the cost of the homeowners' option is taken out. Finding it means running a prepayment model across many interest rate paths.

When rates fall, holders find that their bonds have shortened and buy Treasuries to restore the balance. When rates rise, they sell. At times that hedging has pushed the whole bond market around.`,
    mistakes: [`Treating the PSA speed as a forecast. It is a ruler.`, `Hedging with the fixed-speed duration. The bond usually shortens when rates fall and lengthens when they rise.`, `Forgetting that servicing fees come out before you are paid.`, `Assuming that old pools behave like new ones. Borrowers who ignored three chances to refinance may ignore the fourth.`],
  },
  'securitization-waterfall': {
    idea: `Take a pool of risky loans, and sell claims on it in order of priority. Each claim is called a tranche. The senior tranche is paid first, so it is the safest. The mezzanine comes next. Equity is paid only if money is left, so it carries the most risk and stands to earn the most.

Nothing about the loans has changed. The risk has been sorted. That is useful, and it also makes it easy to misjudge.`,
    how: `Cash runs down like water over steps. Interest from the loans pays the senior coupon, then the mezzanine coupon. Part of what is left fills a reserve account, and the rest goes to equity. At the end, principal and the reserve are paid out in the same order.

Losses climb the other way. Equity takes the first ones, mezzanine the next, and senior only what is left. The thickness of the layers below you is your protection.

There is a second cushion. The loans pay more interest than the tranches cost. This excess spread builds the reserve, which can cover later losses. It also shrinks as loans default.`,
    example: `With defaults at {in.dr} a year, the senior notes earn {s}, the mezzanine {m}, and the equity {e}. Losses after recovery come to {loss} of the pool, and equity plus excess spread absorb them.

The breaking points tell you more. Mezzanine first falls short of full repayment when defaults reach {bm} a year, and senior at {bs}. Look at how steeply the mezzanine line drops on the chart. Up to its breaking point it earns the full coupon. About two points of defaults later, its investors get back less than they put in.`,
    practice: `Auto loans, credit cards, corporate loans, and mortgages are all funded this way. Banks can pass on risk and free up money to lend again. Pension funds get high-grade bonds made from loans they would not buy one by one.

The failure of 2008 was largely about correlation, the tendency of loans to go bad together. Models underestimated how far house prices could fall across the whole country. When they did, defaults rose in every region, and some tranches rated AAA took heavy losses.`,
    mistakes: [`Relying on expected loss. For a tranche the shape of the bad cases is everything.`, `Reading a rating as a guarantee.`, `Stressing the default rate and leaving recoveries unchanged. They get worse together.`, `Forgetting that a thin tranche can go from safe to worthless with a small change in losses.`],
  },
  'hedge-fund-fees': {
    idea: `"Two and twenty" sounds like a small slice. It is 2% of your money every year whatever happens, plus 20% of the gains. If a fund makes {in.ret} a year before fees, that takes about a third of the wealth you would have had after ten years.

The details decide how much: what the fee is charged on, what return must be beaten first, and whether past losses must be recovered.`,
    how: `The management fee is charged on assets and pays the manager to exist. The incentive fee is charged on profit and pays them to perform.

A hurdle sets a minimum return. If it is hard, the manager earns only on the part above it. If it is soft, clearing it unlocks the fee on all of the gains. A high-water mark stops you from paying twice for the same gains: after a loss, the fund must get back to its old peak before incentive fees resume.

The manager shares in the gains and not in the losses. That can reward taking more risk than the investors would choose.`,
    example: `The fund makes {in.ret} before fees and has a hard hurdle of {in.hurdle}. The manager takes {mgmt} for management and {inc} for performance, {fees} in total. Investors earn {net}, and fees take the other {drag}.

The manager's share of the profit is {share}, more than the headline 20%, because the management fee is added on top. Ten such years would leave investors with {ten} of the wealth that the gross return implies.`,
    practice: `Fees have been falling. The industry average is now nearer 1.3% and 16%, and some managers offer "one or thirty": a 1% fee as a floor, or 30% of performance above a benchmark. Many multi-manager firms have gone the other way and pass some or all of their running costs through to investors.

Ask what the return is after fees and above what an index fund would have earned. That is what the fee is for.`,
    mistakes: [`Comparing a fund's gross return with an index.`, `Accepting an incentive fee on returns that came from the market.`, `Overlooking a high-water mark that resets after a year.`, `Ignoring the manager's incentives after a large loss. Far below the mark, there is little reason to be careful.`],
  },
};
