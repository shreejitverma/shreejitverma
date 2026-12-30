import type { Guide } from './types';

export const regional: Record<string, Guide> = {
  'us-income-tax': {
    idea: `Federal income tax, Social Security, Medicare, and usually a state tax each take a share of a US paycheck. Many people believe that a raise can push them into a higher bracket and leave them with less.

It cannot, because brackets work like a staircase. Only the income on each step is taxed at that step's rate.`,
    how: `Start with wages and other ordinary income. Subtract pre-tax contributions, such as a traditional 401(k), and the standard deduction (or itemized deductions, if larger). What is left fills the brackets from the bottom up.

Long-term gains and qualified dividends sit on top of that and have lower rates of 0%, 15%, and 20%. The income beneath them decides which one applies.

Payroll taxes are separate. Social Security takes 6.2% of wages up to a yearly limit, and Medicare 1.45% of all of them. A 401(k) contribution does not reduce these. Above $200,000, or $250,000 for a married couple, wages owe an extra 0.9% for Medicare, and investment income can owe a further 3.8%.`,
    example: `In {in.year} a single person has {in.wages} in wages, {in.other} in interest, and {in.gains} in long-term gains. Before tax, {in.pretax} goes into a 401(k) and {in.cafeteria} to health insurance. Federal income tax is {fed}, payroll taxes are {fica}, and state tax is {st}. Take-home is {home}.

The top bracket is {bracket}, but the effective federal rate is {feff}, because most of the income was taxed on lower steps or not at all. The next dollar of wages is taxed at {next}, which tells you what a bonus is worth. A 401(k) contribution saves less, only the {bracket} federal and {in.state} state parts, because payroll tax is still due.`,
    practice: `Use the marginal rate, the tax on the next dollar, to judge extra work, and its income tax part to judge a deduction. Use the effective rate, the average, to plan a budget. A low-income year, for study or a career break, is a good time to realize gains, since some may be taxed at 0%.

A large refund usually means you lent the government money for free. A large bill may bring a penalty. Adjusting your W-4, the form that sets your withholding, usually fixes either one.`,
    mistakes: [`Multiplying all income by the top bracket.`, `Thinking a bonus is taxed at a higher rate. Only the withholding differs. It is often a flat 22%, and any gap is settled on your return.`, `Forgetting that a self-employed person pays both halves of the payroll tax.`, `Using an old year's figures. They change every January.`],
  },
  'us-401k': {
    idea: `If your employer matches retirement contributions, part of your salary is waiting for you to claim it. Put in enough to get the full match, and you earn an instant return that no investment can promise.

After that, a 401(k) is a tax shelter with a low-effort habit built in.`,
    how: `You choose a percentage of pay. The employer adds a share of it, up to a cap: "50% up to 6%" means that if you contribute 6% of salary, they add 3%. The money grows without yearly tax. You pay when you withdraw, or, in a Roth 401(k), when you contribute.

The IRS limits what you can put in, with extra room from age 50 and more still from 60 to 63. It also limits the pay that a match can be based on, which only affects very high salaries.

Two slow forces do the rest: compounding over decades, and fees over the same decades.`,
    example: `At {in.age} you have {in.balance} saved and earn {in.salary}. Contributing {in.pctOwn} puts in {mine} this year and the employer adds {match}. With yearly raises, and a return of {in.ret} before fees, the balance at {in.retire} is {bal}, or {real} in today's money. Withdrawing 4% of it would provide {inc} a year, worth a little under half as much in today's money.

Fees of {in.fee} cost {fees} along the way. Load the preset for missing the match to see how much a few percent of pay is worth by retirement.`,
    practice: `A sensible order for spare money is: the full match, then high-interest debt, then an emergency fund, then an IRA, and then the rest of the 401(k). Raise your contribution by one point with each raise and you will never miss it.

When you leave a job, roll the account over to the new plan or an IRA. Cashing it out costs decades of growth, income tax on the pre-tax money, and usually a 10% penalty if you are under 59½.`,
    mistakes: [`Contributing less than the match requires.`, `Hitting the yearly limit in September when the employer matches each paycheck. Some plans make it up at year end and some do not.`, `Rolling a 401(k) into an IRA and leaving it in cash. It is not invested until you choose something.`, `Leaving before the match has vested without checking the date.`],
  },
  'roth-vs-traditional': {
    idea: `Both accounts let investments grow without yearly tax. The difference is when you settle up. A traditional account saves tax now and pays it on the way out. A Roth pays now and owes nothing later.

Give both the same pre-tax money and the same tax rate at each end, and they finish level. So the choice is mostly a forecast of your own tax rate.`,
    how: `Multiplication does not care about order. Take a quarter off before growth or after it, and the result is the same. That is why equal rates mean a tie, as long as all the money grows untaxed.

One detail breaks the tie. The contribution limit is the same dollar amount for both, and a dollar in a Roth has already been taxed, so the Roth holds more real savings. To compare fairly, assume that the traditional saver invests the yearly tax saving in an ordinary account. If they spend it, the Roth wins at any future tax rate above zero.`,
    example: `Contribute {in.amount} a year for {in.t} years. Your rate is {in.now} today and you expect {in.later} in retirement. The Roth ends at {roth}. The traditional account, with its tax savings of {save} a year invested on the side, ends at {trad}.

They tie if your future rate is {tie}. That is lower than today's rate, because the side account is taxed along the way. A small gap like this one is no reason to agonize.`,
    practice: `Early in a career, when income is low, a Roth is usually right. In peak earning years, a traditional account usually is. Many people hold both, which lets them manage their tax bracket in retirement by choosing where each withdrawal comes from.

Roth accounts have other advantages: no required withdrawals during your lifetime, and heirs usually receive the money free of income tax. High earners cannot contribute to a Roth IRA directly, but a Roth 401(k) has no income limit.`,
    mistakes: [`Comparing your top bracket today with your top bracket in retirement. Withdrawals first fill the low brackets that your other income leaves empty, so estimate the average rate on the withdrawals.`, `Choosing traditional and spending the refund.`, `Assuming that tax rates must rise.`, `Forgetting state tax, above all if you plan to move.`],
  },
  'college-savings-529': {
    idea: `College is one of the largest bills a family can plan for, and it comes on a known date. A 529 plan is an account for that bill. The money grows free of federal tax, and stays free of it if you spend it on qualified education costs.

You do not need to save all of it. Starting early matters more than hitting the target.`,
    how: `The page grows today's cost at its own inflation rate to the year your child starts, and adds up the years of study. On the other side it grows what you have and what you add each month. The gap between the two is what income, aid, or loans must cover.

The tax advantage has two parts. Growth is untaxed at the federal level. Many states also give a deduction for contributions, often only for their own plan.

As the date approaches, the money should move toward safer investments. There is no time left to recover from a fall.`,
    example: `Start with {in.balance} when the child is {in.age} and add {in.monthly} a month. At {in.ret} a year the plan holds {have} at age {in.start}. Four years are expected to cost {total}, and you would need {need} on the first day to pay for them, since the rest keeps growing. The plan covers {cover}.

Covering everything would take {month} a month. Compared with a taxable account, the plan avoids {fed} of tax on growth, and the state deduction adds {state} over the years.`,
    practice: `Covering {cover}, as here, already beats the common target of a third. For a dependent student, the federal aid formula counts a 529 as the parents' money. That weighs far less against you than ordinary savings in the child's own name.

If the money is not needed, you can change the beneficiary to a sibling or a first cousin. Since 2024 a plan open for fifteen years can also move up to $35,000 into the child's Roth IRA. The yearly IRA limit applies, so that takes several years.`,
    mistakes: [`Saving for college before your own retirement. There are loans for one and none for the other.`, `Staying fully in stocks when the child is seventeen.`, `Choosing a high-fee plan sold by an adviser when your state offers a cheap one directly.`, `Withdrawing in a different calendar year from the bill.`],
  },
  'sukanya-samriddhi-yojana': {
    idea: `The Indian government created this account in 2015 to encourage families to save for daughters. It pays more than almost any other safe option, and there is no tax on the interest or the final amount. Under the old tax regime the deposit is deductible too.

In exchange, the money is committed. It belongs to one girl, for one long stretch of time.`,
    how: `Open it before she turns ten. Deposit between ₹250 and ₹1.5 lakh each year for fifteen years. Then stop. The balance keeps earning interest for six more years and matures twenty-one years after opening.

Those last six years do a surprising amount of the work, because the balance is at its largest. Once she turns eighteen or passes the tenth standard, up to half of the previous year's balance can be withdrawn for education. The account can also be closed around her marriage, if she is at least eighteen.

The interest rate is not fixed. The government resets it every quarter, and the new rate applies to the whole balance.`,
    example: `Deposits of {in.deposit} a year add up to {paid}. At a steady {in.rate}, the account matures at {mat}, or {mult} the amount paid in. Interest provides {int} of it. She will be {age}.

In today's money, at {in.inflation} inflation, that is {real}. This is the figure to compare with the cost of a degree, and a sober reminder that a safe return is only a few points above rising prices.`,
    practice: `Families often hold it beside an equity fund. The scheme gives safety, and the fund gives growth that may outpace education costs over fifteen years. Used alone, it may fall short for an expensive course.

Deposit in the first five days of April. Interest is worked out on the lowest balance between the fifth and the end of each month, so an early deposit earns for the full year.`,
    mistakes: [`Missing the yearly minimum. To restore the account you pay the missed minimum and a ₹50 penalty for each year.`, `Assuming that today's rate will last for twenty-one years.`, `Counting on the deduction under the new tax regime. It is available only under the old one.`, `Opening more than one account for the same girl.`],
  },
  'employees-provident-fund': {
    idea: `Every month millions of employees in India put 12% of basic pay into the provident fund, and the employer matches it. By retirement it is often one of a family's largest assets.

Many calculators add up both 12% shares. For members of the pension scheme that is too much, because part of the employer's share goes there.`,
    how: `Your 12% goes in full to the provident fund. If you belong to the pension scheme (EPS), 8.33% of your wage, counted only up to a ceiling, comes out of the employer's 12% to pay for it. The rest joins your fund.

The ceiling was ₹15,000 for years and rose to ₹25,000 in September 2026. New members with pay above it stay outside EPS, and the full 12% goes to their fund. EPS pays a monthly pension from 58, normally after ten years of service, and builds no balance of your own.

Interest is credited once a year, at a rate the government declares. It has not been below 8% since the late 1970s.`,
    example: `A pension scheme member aged {in.age} has {in.balance} in the fund and a basic wage of {in.wage} a month. Both sides contribute on the full wage, so {month} a month goes in. With raises of {in.raise} a year and interest at {in.rate}, the balance at {in.retire} is {bal}.

Of that, you contributed {mine}, the employer added {er}, and interest supplied {int}, well over half. Another {eps} went to the pension scheme. In today's money the balance is {real}, about a fifth of the headline, after three decades of inflation.`,
    practice: `The fund is one of the best fixed-income investments open to an Indian employee, so many add a voluntary contribution (VPF) at the same rate. Watch the limit: interest on your own contributions above ₹2.5 lakh a year is taxable.

When you change jobs, transfer the balance. Withdrawing before five years of service is usually taxed, and it restarts the clock on compounding.`,
    mistakes: [`Withdrawing at every job change.`, `Counting the full employer share in your balance when part of it funds the pension.`, `Forgetting old accounts under earlier employers. Merge them.`, `Holding nothing else. Over thirty years, shares have a better chance of outgrowing rising costs.`],
  },
  'elss-tax-saver': {
    idea: `An equity-linked savings scheme is an Indian mutual fund that invests in shares and earns you a tax deduction. The money is locked in for three years, the shortest wait among the options that qualify.

The deduction belongs to the old tax regime. Under the new one, it is just an equity fund with a lock.`,
    how: `Contributions count toward the ₹1.5 lakh limit in section 123, which replaced section 80C in April 2026. The saving is your slab rate times whatever fits in that limit, plus the 4% cess, an extra charge on the tax itself.

Then the fund rises and falls with the market like any other. When you sell, your long-term gains on all shares and equity funds are added up, and the part above ₹1.25 lakh a year is taxed at 12.5% plus cess.

If you invest monthly, each installment has its own lock. The one from March 2027 opens in March 2030, whatever happens to the others.`,
    example: `Investing {in.amount} a month for {in.t} years puts in {paid}. At an expected {in.ret} a year it grows to {final}. If you could sell it all that day, the tax, with cess, would be {tax}, which leaves {net}. In practice the last three years of installments are still locked. The first units unlock on {first}, and the last on {last}.

The deduction saves {saved} for each full year, {all} in total. Counting that as part of the return raises it to {irr}.`,
    practice: `Compare it with PPF, the public provident fund, which is safe, tax-free, and runs for fifteen years. ELSS has a higher expected return and a real chance of loss after three years. Let the time you have decide. Use it for goals at least seven years away, and treat the lock as a minimum.

Once units unlock, you can sell enough each year to use the ₹1.25 lakh allowance and reinvest the money. That lowers the tax at the end. Reinvesting in ELSS starts a new lock.`,
    mistakes: [`Buying in a rush in March with whatever fund is advertised.`, `Selling on the day the lock ends.`, `Holding six different ELSS funds that own the same shares.`, `Choosing the old regime only for this deduction. Compute the total tax both ways first.`],
  },
  'tds-india': {
    idea: `India collects much of its income tax before the income is received. The payer holds back a percentage, sends it to the government, and gives the recipient a certificate. That is tax deducted at source.

Companies, firms, and individuals with a large business or practice must do this when they pay contractors, landlords, or professionals. Other individuals do it only on big bills, such as rent above ₹50,000 a month or a home costing ₹50 lakh or more. The penalty for mistakes falls on the payer.`,
    how: `If the duty is yours, three facts decide each case. What is the payment for? Each type has a rate. How much has been paid this year? Most have a limit, below which nothing is deducted. Who is being paid? Individuals and companies sometimes have different rates, and a recipient who gives no PAN (tax number) usually faces at least 20%.

Many limits apply to the total for the year. Once you cross one, tax is usually due on everything paid so far, including earlier payments. A few types, such as large purchases of goods, are taxed only on the excess.

The Income-tax Act of 2025 gathered most of these rules into section 393 from April 2026. The rates hardly changed. The section numbers did.`,
    example: `Your company pays a professional {in.amount}, with nothing earlier in the year. The yearly limit is {limit}, so the payment is over it, and the rate is {rate}. You hold back {tds} and pay {net}.

Try two payments of ₹30,000 instead. On the first, nothing is deducted. On the second the total passes the limit, and the deduction covers both.`,
    practice: `Deduct when you credit the amount or pay it, whichever comes first. Deposit it by the seventh of the next month, or by 30 April for March. Then file the quarterly return and issue the certificate. Individuals reporting a home purchase or a big personal bill use Form 141 instead, within 30 days of the month's end. The recipient sees the credit in Form 168, which replaced Form 26AS, and sets it against the final tax bill.

Leave out GST that is shown separately on the invoice. A recipient whose tax will be low can apply for a lower rate.`,
    mistakes: [`Using section numbers and forms from the 1961 Act for amounts first credited or paid on or after 1 April 2026.`, `Checking each invoice against the limit and never the total for the year.`, `Deducting late, which costs 1% a month, or depositing late, which costs 1.5%.`],
  },
};
