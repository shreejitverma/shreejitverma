import type { Guide } from './types';

export const corporate: Record<string, Guide> = {
  'capital-budgeting': {
    idea: `A company has more ideas than money. Capital budgeting decides which ones deserve it. The rule is short: take the projects whose future cash is worth more today than they cost, and if you cannot do them all, take the set that adds the most.

Net present value measures exactly that. The other measures are popular because they are easier to explain, and they sometimes give the wrong answer.`,
    how: `NPV discounts each year's cash flow at the return investors could earn elsewhere for the same risk, and subtracts the cost. A positive result means the project beats the alternative.

The internal rate of return is the discount rate that brings NPV to zero. It is handy for comparing with a hurdle rate, but it ignores size, so a tiny project can win. Reading it as the yearly return on the whole investment also assumes that early cash is reinvested at the same high rate. The modified version, MIRR, reinvests that cash at the project's discount rate instead.

With a fixed budget, ranking is not enough. A pair of smaller projects may beat the best single one, so this page tests every combination.`,
    example: `There are {in.projects} projects and {in.budget} to spend. The best plan funds {count} of them, uses {spent}, and creates {value} of value.

Look at what it leaves out. Automation and the IT refresh pay back fastest, in three years or less, while the two funded projects need almost four. A manager who ranked by payback would start with the wrong pair. The IT refresh only returns its cost, with nothing for the wait, so its NPV is negative. IRR happens to pick the right two here, but it will not always.`,
    practice: `Large companies run a version of this every year. The arithmetic is the easy part. People who sponsor a project tend to be optimistic about it, so finance teams keep a record of how past forecasts turned out and adjust.

Flexibility has value that a plain NPV misses. The right to expand if things go well, or stop if they do not, is an option. The table has a column for it, and it should be used sparingly.`,
    mistakes: [`Counting money already spent. It is gone either way.`, `Forgetting working capital and the disruption to existing products.`, `Using one discount rate for a safe cost-saving project and a risky new market.`, `Rejecting everything beyond a three-year payback. It protects cash and kills good long projects.`],
  },
  'ratio-analysis': {
    idea: `A balance sheet with a hundred numbers says little until you compare them. Ratios do the comparing. They strip out size, so a small company can be set beside a giant, and this year beside last year.

No single ratio gives a verdict. A pattern of several moving together tells a story, and your job is to find out whether the story is true.`,
    how: `Four questions organize them. Is the company profitable? Margins and returns answer that. Can it pay its bills this year? Liquidity ratios, such as the current ratio, compare short-term assets with short-term debts. Can it carry its debt over the long run? Solvency ratios compare debt with equity and with earnings. Does it use its assets well? Activity ratios count how many days cash is tied up in stock and unpaid invoices.

Returns and turnover ratios here use the average of the opening and closing balances, because a year of sales was not earned on the closing figure. Ratios about what is owed today, such as net debt to EBITDA, use the closing balance. EBITDA is earnings before interest, tax, depreciation, and amortization.`,
    example: `Return on equity is {return-on-equity}, and return on invested capital, which ignores how the company is financed, is {return-on-invested-capital}. The operating margin is {operating-margin}, and earnings cover interest {interest-coverage-ebit-}.

It takes {cash-conversion-cycle-days-} days to turn cash spent on stock back into cash from customers. Net debt is {net-debt-ebitda} EBITDA, which is modest. Most of the ratios improved on last year. Return on equity slipped, but only because the company now carries less debt per dollar of equity. The return on its assets rose. Rising sales with rising days of inventory would be a worse sign.`,
    practice: `Lenders write ratios into loan agreements. Break the limit on debt to EBITDA, fail to fix it in time, and the bank can demand its money back. Rating agencies publish the ranges they expect for each grade. Equity analysts look for the turn: a margin that stops rising, or receivables that grow faster than sales.

Compare within an industry. A supermarket lives happily with a current ratio below one, because customers pay before suppliers do. The same figure at a machine maker would be alarming.`,
    mistakes: [`Judging one year alone.`, `Admiring a high return on equity that comes from heavy borrowing.`, `Trusting year-end figures from a seasonal business, or from one that tidies up in the last week.`, `Comparing companies that use different accounting rules for leases or inventory without adjusting.`],
  },
  'dupont-analysis': {
    idea: `Return on equity is the number shareholders care about, and it can be reached in very different ways. A luxury brand earns a lot on each sale. A supermarket earns a little on a great many. A bank earns about 1% on its assets, but holds ten dollars or more of them for each dollar of equity.

The DuPont method, named after the company that used it a century ago, splits the figure so you can see which way it was done.`,
    how: `Multiply three things: profit per dollar of sales, sales per dollar of assets, and assets per dollar of equity. The middle terms cancel and return on equity remains.

The five-step version splits the margin further. The tax burden is the share of pre-tax profit kept after tax. The interest burden is the share of operating profit kept after interest. What remains is the operating margin, which belongs to the business itself.

This separates the causes. Margin and turnover come from running the company. The interest burden and assets per dollar of equity, called the equity multiplier, come from financing it.`,
    example: `The company earns {roe} on equity. The net margin is {npm}, assets turn over {turn} a year, and assets are {lev} equity.

The return on assets is {roa}, after interest. Shareholders put up less than half of the money behind those assets, so the return on their share is {lev} as large. A return built this way rises faster in good years and falls harder in bad ones. Double the interest expense and see how far the return on equity falls.`,
    practice: `Analysts use it to test a claim. If management says returns improved because of efficiency, the operating margin or turnover should have risen. If only the multiplier rose, the company is running on less equity, usually because of new debt or share buybacks.

Banks run a version with their own drivers, and retailers push it down to individual stores and products, where margin and turnover are managed by different people.`,
    mistakes: [`Praising a rising return on equity without checking the equity multiplier.`, `Reading the burden ratios in a year of losses. Look at the margins instead.`, `Comparing multipliers across industries.`, `Using closing balances after a large acquisition in December.`],
  },
  'dividend-discount-model': {
    idea: `When you buy a share and never sell, all you will ever receive is dividends. So the share is worth the present value of those dividends, and nothing else. If you do sell, the buyer is paying for the dividends that come after.

Growth companies pay little now and more later, so this model lets growth pass through stages before it settles down.`,
    how: `Forecast dividends through each stage and discount them at the return shareholders require. After the last stage, growth continues at a steady rate forever, and a simple formula gives the value of everything beyond that point. Discount that back and add.

Two inputs dominate: the required return and the final growth rate. What matters is the gap between them. If the gap is five points, each dollar of the first steady-stage dividend is worth twenty dollars when that stage begins. Shrink the gap to four, and it is worth twenty-five.`,
    example: `The current dividend is {in.d0}, growing quickly at first and then at {in.terminal} forever, with a required return of {in.ke}. The share is worth {value}, against a market price of {in.price}.

Of that, {pvd} comes from the first ten years of dividends and {pvt}, or {share}, from the terminal stage. So nearly two thirds of the answer lies beyond the years anyone can forecast with confidence. The grid shows what half a point on either rate does to it.`,
    practice: `The model fits companies whose dividends follow their earnings: utilities, consumer staples, large banks. Insurance and bank analysts use a close relative that starts from book value and discounts returns above the cost of equity.

Applied to a whole index, it is a tool for estimating what the market expects to earn, by solving for the return that makes the model match today's level.`,
    mistakes: [`Using it for a company that pays no dividend, or that returns cash through buybacks. Discount total payout or free cash flow instead.`, `Letting final growth approach the required return. The value heads for infinity.`, `Growing dividends faster than earnings without checking how much of the profit is left.`, `Presenting the result without the sensitivity grid.`],
  },
  'gordon-growth-model': {
    idea: `One line of algebra values a share: next year's dividend, divided by the required return less the growth rate. Myron Gordon popularized it in the 1950s, and it is still the first thing people write on a whiteboard.

It is too simple to give a price you should trust, but just right for understanding what a price means.`,
    how: `Take a stream of payments that grows at a constant rate forever. Their present values add up to a finite number, as long as growth is below the discount rate. The formula is that sum.

Turn it around and it becomes more useful. Given the market price and the return you require, solve for the growth rate the price assumes. Or start from a growth rate and solve for the return: next year's dividend yield plus growth. That last identity is worth remembering, since it explains most of the long-run return on stocks.`,
    example: `A dividend of {in.d0} growing at {in.g} with a required return of {in.ke} gives a value of {value}. The stock trades at {in.price}, so the model says it is cheap.

But read it the other way. The market price implies growth of {ig}, less than half a point below your assumption. Can you really tell the two apart? If your {in.g} is right, buying at this price returns {ir} a year. And a quarter of a point more growth would raise the value by {sens}.`,
    practice: `The formula hides inside other models. Every DCF with a perpetual growth rate uses it for the terminal value. In property, the cap rate is the same idea: the required return less the growth in rental income. Strategists apply it to an index to argue about whether the market is expensive.

It also explains why shares of steady companies tend to fall when interest rates rise. Investors ask for a higher return, and if dividend growth does not rise with it, the gap widens. When the gap is small to begin with, that matters a lot.`,
    mistakes: [`Using today's dividend where next year's belongs.`, `Assuming growth above the long-run growth of the economy.`, `Applying it to a young company whose growth will slow. Use the multi-stage model.`, `Treating a small gap between return and growth as precise. The result is unstable there.`],
  },
  pvgo: {
    idea: `A share price pays for two things: the business as it stands, and the bets it has yet to make. This page separates them. The first part is easy to value. The second is what is left over, and it is where the optimism lives.

It turns "is this stock expensive?" into a better question: "do I believe in this much growth?"`,
    how: `Imagine the company stops growing and pays out all its earnings forever. That is worth next year's earnings divided by the cost of equity. Subtract it from the price, and the remainder is the present value of growth opportunities.

Growth is not valuable by itself. To grow, a company has to reinvest earnings that shareholders could have had in cash. If the new investment earns more than the cost of equity, value is created. If it earns exactly the cost, growth adds nothing. If it earns less, growing makes shareholders poorer.`,
    example: `At a price of {in.price} and expected earnings of {in.eps}, the stock trades at {pe} earnings. With no growth it would be worth {base}, or {pe0} earnings. The other {pvgo}, {share} of the price, is a payment for the future.

Reinvesting at these rates implies growth of {g}, above the {in.ke} cost of equity. No company can keep that up forever, so these inputs can describe only the next stretch of years. The useful question is how long it lasts.`,
    practice: `Growth investors use this to see how much has to go right. A stock with 90% of its value in future opportunities depends on cash that is many years away. Its price tends to swing with sentiment and to suffer when interest rates rise.

Value investors look at the other end. When the price is below the no-growth value, the market expects earnings to shrink or new investment to waste money. Sometimes it is right, and sometimes the stock is a bargain.`,
    mistakes: [`Assuming that a high price-to-earnings ratio means overpriced.`, `Using depressed earnings, which makes the growth share look huge.`, `Believing that all growth is good. Check the return on new investment first.`, `Forgetting that earnings with no investment would decline in most businesses.`],
  },
  'economic-value-added': {
    idea: `An income statement charges a company for its debt and stays silent about its equity. A business can report a healthy profit while earning less than its shareholders could get elsewhere. Economic value added sends the bill for all of the capital.

If anything is left after that, the company created value. If the result is negative, it destroyed some.`,
    how: `Start with operating profit after tax. Multiply all invested capital by its cost, debt and equity together. Subtract. The same result comes from the spread between the return on invested capital and the cost of capital, multiplied by the amount invested.

That second form shows the levers. Earn more on existing capital. Invest where new money will earn more than it costs. Take capital out where it cannot.

Discount all future EVA and add today's capital, and you get the same value as a DCF. The difference is that you can see which years create it.`,
    example: `Operating profit after tax is {nopat} on capital of {in.capital}. At a cost of {in.wacc} the capital charge is {charge}, which leaves {eva}. The business earns {roic}, a spread of {spread}.

If the spread holds for {in.years} years while capital grows {in.growth} a year, the extra value is worth {mva} today and the whole business {ev}. Load the preset to see the opposite case, in which a profitable company earns less than its capital costs.`,
    practice: `Stern Stewart sold the idea to large companies in the 1990s, many of which tied bonuses to it. Its strength is behavior: managers who are charged for capital stop hoarding inventory and idle factories.

Its weakness is behavior too. New capital is charged from the start and often earns nothing at first, so a manager can lift this year's EVA by putting off a good project. Good schemes measure the change over several years and pay part of the bonus later.`,
    mistakes: [`Growing a division whose new investments earn less than they cost. Profit can rise while value falls.`, `Using book capital that has been written down, which flatters the return.`, `Judging a young business on a single year.`, `Charging research to one year when it pays off over many. That punishes the divisions that invest.`],
  },
  'modigliani-miller': {
    idea: `Does it matter whether a company is funded by debt or by shares? Franco Modigliani and Merton Miller gave a startling answer in 1958: in a perfect market, no. How you slice a pizza does not change its size.

Their result is useful because the real world does not match it. Every reason that debt does matter shows up as a broken assumption: taxes, bankruptcy costs, and people behaving badly.`,
    how: `Without taxes, cheap debt looks like a bargain, but it makes the remaining equity riskier. Shareholders then want a higher return, and the increase exactly cancels the saving. The total cost of capital does not move.

Add corporate tax and the picture shifts. Interest is deductible, so each dollar of debt reduces the tax bill, and the government in effect shares the cost. Taken literally, that means a company should be funded almost entirely by debt.

Few companies come close, because debt also brings the danger of distress: customers leave, suppliers want cash, and good people resign. The trade-off theory sets the tax saving against that cost and finds a peak between them.`,
    example: `Without debt the firm is worth {vu}. With {in.debt} of debt, the tax saving adds {shield} and expected distress takes away {distress}, so the value is {vl}. The cost of equity has risen to {re} while the overall cost of capital has slipped to {wacc}.

Value peaks at about {opt} of debt. Look at how flat the top of the curve is. Being somewhat below the best point costs very little, while going far beyond it costs a great deal.`,
    practice: `The evidence fits the theory loosely. Companies with steady cash flow and solid assets borrow more. Those with volatile income and intangible assets borrow less. Many finance chiefs say they value flexibility and a credit rating over the last bit of tax saving.

In the US, the case for debt has weakened. The federal corporate rate has been 21% since 2018, down from 35%, and larger companies face a cap on the interest they can deduct.`,
    mistakes: [`Saying that debt is cheaper than equity and stopping there.`, `Taking the no-tax result as a description of reality instead of a benchmark.`, `Counting the tax saving in a year with no taxable profit.`, `Measuring distress cost only by legal fees. Most of it comes before any filing.`],
  },
  'earnings-per-share': {
    idea: `Net income belongs to all the shareholders. Earnings per share tells you how much belongs to each share, and it is the number that moves the stock on results day.

Two versions are reported. Basic counts the shares that exist. Diluted counts the shares that would exist if every option and convertible that could reduce your slice were used.`,
    how: `Shares are issued and bought back during the year, so the count is weighted by how long each lot was outstanding. A split changes nothing economic, so all earlier counts are restated.

For options, the treasury stock method assumes that holders exercise and the company uses their cash to buy back shares at the average price. Only the net increase counts. For a convertible bond, assume it became shares at the start of the year, and add back the interest, after tax, that would not have been paid.

Anything that would raise the figure is left out. To get this right, test the most dilutive security first.`,
    example: `Net income is {in.income}, of which {avail} is left for common shareholders after preferred dividends. On a weighted {wavg} shares, basic earnings are {basic} a share.

After options and the convertible bond, the count rises to {dshares} and diluted earnings are {diluted}, a dilution of {dilution}. The convertible preferred stays out, because converting it would raise the figure. At the average share price the stock trades at {pe} diluted earnings. Always use the diluted figure for that ratio.`,
    practice: `Analysts forecast this number to the cent, and management knows it. Buybacks shrink the denominator, so earnings per share can grow while profit does not. A repurchase at a high price can look good here and still be a poor use of money.

Deal teams count a target's diluted shares in a similar way, but on the day of the deal and at the offer price, since holders of in-the-money options must be paid too.`,
    mistakes: [`Dividing by the closing share count.`, `Forgetting to subtract preferred dividends.`, `Including out-of-the-money options.`, `Comparing growth in earnings per share across companies without checking who bought back stock.`],
  },
  'altman-z-score': {
    idea: `Companies rarely fail without warning. In 1968 Edward Altman compared a group that went bankrupt with a group that did not, and found that five ordinary ratios, weighted and added together, separated them well.

The score works like a smoke alarm. It cannot prove there is a fire, but it tells you which buildings to check first.`,
    how: `Each ratio looks at a different weakness. Working capital measures the cushion for this year. Retained earnings measure age and past profit, since young firms fail more often. Operating profit over assets measures earning power and carries the most weight. Equity over liabilities measures how far value can fall before debts exceed assets. Sales over assets measures how hard the assets work.

The original version needs a share price and was fitted to manufacturers. A second version, for private firms, uses the book value of equity. A third, for service companies, also uses book value and drops the sales ratio, which varies too much between industries. Each has its own weights and cutoffs.`,
    example: `The company scores {z}, just inside the gray zone. Working capital, retained earnings, and operating profit are {x1}, {x2}, and {x3} of assets. The market values its equity at {x4} times its liabilities, and that ratio supplies almost a third of the score.

It is also the part that moves fastest. A share price can halve in a month, while the accounts are updated once a quarter. Halve the market value here and the score drops by almost half a point. The company stays in the gray zone, because the other four ratios hold it up. A weaker company would not have that cushion.`,
    practice: `Credit analysts and auditors use it to rank a portfolio, then spend their time on the lowest scores. Suppliers check it before giving a customer ninety days to pay. Investors use it to avoid cheap stocks that are cheap for a reason.

The trend is more useful than the level. A steady fall over three years deserves a call to the company, whatever zone it is in.`,
    mistakes: [`Scoring a bank or an insurer. The model was never meant for them.`, `Using the public-company version with book values.`, `Reading the gray zone as safe.`, `Ignoring buybacks, which can make retained earnings negative at a perfectly healthy company.`],
  },
  'piotroski-f-score': {
    idea: `In a study published in 2000, Joseph Piotroski found that cheap stocks as a group had beaten the market, while most of them individually had not. A few big winners carried many losers. He asked whether plain accounting data could tell them apart, and it could.

His score has nine yes-or-no questions. Each one looks for a sign of strength or improvement. Add up the answers.`,
    how: `Four questions cover profit: is it positive, is cash flow positive, did the return on assets rise, and is cash flow above reported earnings? Three cover the balance sheet: did long-term debt fall relative to assets, did the current ratio rise, and did the share count stay flat or fall? Two cover efficiency: did the gross margin rise, and did each dollar of assets produce more sales?

Most of them measure change and not level. A mediocre company that is improving scores better than a good one that is slipping. That is the point, because the market is slow to notice improvement in stocks nobody follows.`,
    example: `The default company scores {score} of 9: {prof} of 4 on profit, {bs} of 3 on the balance sheet, and {eff} of 2 on efficiency. The table lists the evidence for each and names the one signal it missed.

Try lowering operating cash flow to just below net income. Only one point is lost, because every question counts the same. Give that one more thought than the score does. Earnings that never become cash have a way of disappearing.`,
    practice: `The score was designed for the fifth of the market that is cheapest relative to book value. Use it there, as a filter after a valuation screen. In the original study it helped most among small and medium-sized companies that no analyst followed.

It is popular with systematic investors because it needs only two annual reports and no judgment. Some funds use a modified version that grades each signal instead of passing or failing it.`,
    mistakes: [`Using it alone. A high score at a high price is not a bargain.`, `Applying it to banks, where debt and margins mean something else.`, `Ignoring how small some improvements are. A margin that rises by a hundredth of a point still passes.`, `Trading on it every month. The data changes once a year.`],
  },
  'net-cash-flow': {
    idea: `Profit is an opinion and cash is a fact. The income statement decides when to count a sale. The cash flow statement only records what moved through the bank.

It sorts the movements into three groups: running the business, investing in it, and dealing with the people who fund it. The pattern across the three shows where a company is in its life.`,
    how: `Begin with net income and undo everything that was not cash. Depreciation was charged but not paid, so add it back. Stock compensation is the same. If customers owe more than last year, some sales have not been paid for, so subtract the increase. Extra inventory uses cash too. Unpaid supplier bills save it.

Then subtract what was spent on equipment and acquisitions, and add what asset sales brought in. Add new debt and new shares. Subtract repayments, buybacks, and dividends. The total is the change in cash.

Free cash flow stops partway: cash from operations, less capital spending. Add back after-tax interest to get the amount available to lenders and shareholders together, called free cash flow to the firm. Add net borrowing instead to get the shareholders' part.`,
    example: `Operations bring in {cfo}, against net income of {in.ni}, a conversion of {conv}. Investment uses {abs.cfi}, and lenders and shareholders receive {abs.cff} net. Cash rises by {net} to {close}.

After {in.capex} of capital spending, with {in.interest} of interest added back, free cash flow to the firm is {fcff}, or {margin} of revenue. A company that pays for its own growth and still returns money is in a comfortable place. Load the startup preset for the opposite pattern, in which investors pay for everything and the clock is running.`,
    practice: `Credit analysts start here, because debts are paid with cash. Equity analysts compare cash conversion over several years. A company whose profit keeps outrunning its cash may be growing fast, collecting slowly, or counting sales it should not.

For a young company the useful figure is runway: cash on hand, divided by what it burns each month.`,
    mistakes: [`Celebrating a cash increase that came from borrowing.`, `Treating a delay in paying suppliers as an improvement. It reverses.`, `Ignoring stock compensation because no cash left. Shareholders pay through dilution.`, `Judging capital spending by one year. Look at the average over a cycle.`],
  },
  'inventory-valuation': {
    idea: `A shop buys the same item at three different prices during the year and then sells some. Which cost goes with the sale? The goods are identical, so the answer is a convention, and the choice changes reported profit, tax, and the value left on the shelf.

When prices are stable nobody notices. When they move, the choice is worth real money.`,
    how: `First in, first out charges the oldest cost to each sale. In a period of rising prices it shows higher profit, and an inventory value close to today's cost. Last in, first out charges the newest cost, so profit and tax are lower, while the balance sheet carries old prices that may be decades out of date. The weighted average usually sits between the two.

Whichever you choose, one identity holds. The cost of everything available equals the cost of what was sold plus the cost of what remains.`,
    example: `After selling {in.sold} units, FIFO reports a cost of {cogs}, a gross profit of {gp}, and {close} left in stock. LIFO would charge {reserve} more to cost and postpone {taxd} of tax. The average cost is {avg} a unit.

Costs rose during the year, so FIFO looks more profitable. The cash collected from customers was the same. LIFO would have left more of it in the bank, by sending less to the government.`,
    practice: `US rules allow LIFO and international rules do not. An American public company that uses it discloses how far its inventory sits below current cost, a gap called the LIFO reserve. To compare it with a European rival, an analyst adds the reserve to inventory and takes the year's increase in it off the cost of goods sold.

Watch for a fall in the quantity held at a company on LIFO. It starts to sell from very old layers, and if those were cheap, profit jumps for a reason that has nothing to do with this year's trading.`,
    mistakes: [`Comparing gross margins of a LIFO company and a FIFO one.`, `Thinking FIFO is better because profit is higher. The tax bill is higher too.`, `Leaving inbound freight out of the cost of a unit. Delivery to the customer is a separate expense.`, `Reading a jump in profit as better trading when only the accounting method changed.`],
  },
  'net-realizable-value': {
    idea: `Inventory sits in the books at what it cost. If it can no longer be sold for that much, the books are wrong and have to be corrected now, not when the sale happens.

Net realizable value is what you would really collect: the expected selling price, less whatever it takes to finish and sell the goods.`,
    how: `Work it out per unit and for each kind separately. For a sound unit, take the selling expense off the price. For a damaged one, take off the repair as well. Compare each result with what the unit cost. Where realizable value is lower, reduce the carrying amount to match and charge the difference to this year's profit.

Keep the groups apart. If you average them, the expected gain on the good units hides the loss on the bad ones.`,
    example: `There are {in.units} units with a cost of {in.cost} each, and {bad} of them are defective. Sound units would bring {ug} and defective ones {ub}. Altogether the stock would realize {nrv}, more than its cost of {book}, so at first glance there is no problem.

Taken group by group, there is. The defective units are worth less than they cost, and must be written down by {down}. The inventory goes into the balance sheet at {carry}.`,
    practice: `Retailers do this for fashion that missed its season, and electronics makers for last year's model. Auditors test it by looking at sales after the year-end: if goods sold below cost in January, they were probably impaired in December already, unless something changed in between.

A write-down lowers profit now and raises the margin later, when the goods sell from a reduced cost. Analysts check for that when a margin recovers suspiciously fast.`,
    mistakes: [`Testing the total instead of each group.`, `Using the list price instead of what customers will pay.`, `Leaving out commission and delivery.`, `Under US rules, writing the value back up when the market recovers. International rules require it, up to the original cost.`],
  },
  depreciation: {
    idea: `A machine that lasts seven years should not be charged to one. Depreciation spreads its cost over the years that use it. No cash moves when it is recorded. The cash left when the machine was bought.

So why does the method matter? Because tax authorities accept depreciation as an expense, and an earlier expense means a later tax bill.`,
    how: `Straight line charges the same amount each year. Declining balance methods charge a fixed share of what is left, so the early years carry more. Units of production follows actual use, which suits a truck or a mine.

US tax law has its own system. MACRS puts each asset in a class, ignores salvage value, and uses a published table, usually with a half-year in the first and last years. Bonus depreciation goes further and allows a large share, now 100% for most qualifying assets, in the first year.

In the books, no method goes below salvage value. MACRS writes off the full cost. Beyond that, what differs is the timing, and timing has a value.`,
    example: `A {in.cost} machine with a salvage value of {in.salvage} loses {first} a year on a straight line over {in.life} years. The tax it saves is worth {shield} today.

Switch the method to MACRS and the saving is worth more. Most of that gain comes from ignoring salvage value, and it would be taxed back if the machine were sold for that much. Then add the full bonus. The total written off stays the same, yet the present value rises again. This increase is pure timing, in effect an interest-free loan from the tax office.`,
    practice: `US companies keep two sets of schedules, both legal. Investors usually see straight line, which gives smooth earnings. The IRS sees MACRS. When the tax schedule runs ahead, the tax postponed appears on the balance sheet as a deferred tax liability.

In a project evaluation, use the tax schedule, because it determines the cash. In a comparison of companies, check the useful lives. Stretching them from five years to seven lifts profit without selling anything more.`,
    mistakes: [`Thinking that depreciation sets aside money to replace the asset.`, `Adding back depreciation and then forgetting to subtract capital spending.`, `Using book depreciation to compute cash taxes.`, `Depreciating below salvage value in the company's own books.`],
  },
  'market-concentration-hhi': {
    idea: `A market with twenty equal sellers behaves differently from one with three. The Herfindahl-Hirschman index puts that difference into a number. Square each firm's market share and add them up.

Squaring gives big firms more weight, as it should. One firm with half the market is more worrying than five firms with a tenth each.`,
    how: `With shares in percent, the index runs from near zero to 10,000 for a monopoly. Ten thousand divided by the index gives the number of equal-sized firms that would produce the same result, which is easier to picture.

When two firms merge, the index rises by exactly twice the product of their shares. The US agencies look at both the level and the rise. Under the 2023 guidelines a merger is presumed harmful if it leaves the index above 1,800 with a rise of more than 100, or if it creates a firm with over 30% of the market and the same rise.`,
    example: `Before the merger the index is {pre}, the same concentration as {eq} equal firms. Combining the two chosen firms adds {delta} and takes it to {post}. The merged firm would hold {share}.

The deal crosses both lines, so the agencies would presume harm and the companies would have to argue otherwise. Under the 2010 thresholds, still printed in many textbooks, the same deal would have drawn questions but no presumption of harm.`,
    practice: `Antitrust lawyers compute this in the first hour of a deal, and spend the next year arguing about the definition of the market. Are the rivals national or local? Does online count? The answer decides the shares, and the shares decide the index.

Strategists use it as well. Concentrated industries tend to have fatter margins, and an industry that is consolidating may be about to get them.`,
    mistakes: [`Using the old limits of 1,500 and 2,500.`, `Measuring a national market when customers shop within ten miles.`, `Treating the result as a legal decision. It starts the discussion.`, `Leaving out the fringe of small firms. They add little to the index, but they change everyone else's share.`],
  },
};
