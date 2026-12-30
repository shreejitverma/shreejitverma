import type { Guide } from './types';

export const banking: Record<string, Guide> = {
  'dcf-valuation': {
    idea: `A business is worth the cash it will hand to its owners, adjusted for the wait and the risk. A discounted cash flow model writes that sentence as a spreadsheet: forecast the cash, discount it, add it up.

The arithmetic is easy. The value of the exercise is that every opinion about the company has to become a number that someone can challenge.`,
    how: `Forecast operating profit, take away the tax it would bear with no debt, add back depreciation, and subtract capital spending and the growth in working capital. What remains is free cash flow, available to lenders and shareholders alike. Discount it at the weighted average cost of capital.

You cannot forecast forever, so after several years a terminal value stands in for the rest. It comes either from a constant growth rate or from a multiple of EBITDA. Each implies the other, and checking one against the other catches many mistakes.

The total is the enterprise value. Subtract net debt and other claims, divide by diluted shares, and you have a value per share.`,
    example: `With the default forecast, enterprise value is {ev} and equity value {eq}, or {share} per share against a market price of {in.price}. The terminal value makes up {tvs} of the total, and it implies an exit multiple of {im}.

Then turn the question around. To justify today's price, revenue growth would need another {rev} in every year, on top of the {in.g1} assumed for the first and {in.gN} for the last. That is a claim you can test against the company's history, its market, and its competitors. A price target alone gives you nothing to test.`,
    practice: `Bankers use a DCF to anchor a fairness opinion, next to trading comparables and past deals. Equity analysts use it to work out what the market already believes. Companies use it to judge acquisitions.

In every case the output is a range. The grid of values across discount rates and growth rates belongs on the page, and the single number in bold is just its middle.`,
    mistakes: [`Assuming the company can outgrow the economy forever. Eventually it would be the economy.`, `Adding back stock compensation as if it cost nothing.`, `Setting capital spending below depreciation forever while the company keeps growing.`, `Tuning the discount rate until the answer matches the price. At that point the model is decoration.`],
  },
  'lbo-model': {
    idea: `Buy a company mostly with borrowed money, use its own cash to repay the debt, and sell it in five years. If the price holds, the debt you repaid has become your equity. That is a leveraged buyout.

It resembles buying a house to rent. The tenant pays down the mortgage, and the owner put in only the deposit.`,
    how: `Returns come from three sources. The company earns more, so it is worth more. The debt falls, so more of the value is yours. Or the next buyer pays a higher multiple than you did. The first two can be planned. The third is luck, and a careful sponsor assumes it away.

The model tracks cash each year: EBITDA, less interest, tax, capital spending, and the growth in working capital. What is left, above a minimum cash balance, pays down the term loan. That is the cash sweep. US tax law caps the interest most large companies can deduct at roughly 30% of EBITDA. Above the cap, a company pays tax on money that has already gone to its lenders.

Lenders set the ceiling. They look at debt against EBITDA and at how many times earnings cover the interest.`,
    example: `The sponsor pays {in.entry} times EBITDA, borrows {lev0} EBITDA, and puts in {eq}. By exit, net debt has fallen to {levN} EBITDA. The investment returns {moic} the money put in, an IRR of {irr}.

That is a shade under the usual 20% target, and the highest price that would meet it is {max} EBITDA. So the deal turns on a small difference in price. The bridge chart shows that most of the gain comes from earnings growth and debt repayment, with nothing from the multiple.`,
    practice: `Private equity firms build this before every bid, and the first use is to find the maximum price. Investment banks run it for companies that are for sale, to see what a financial buyer could afford. They often treat that price as a low estimate, since a buyer in the same industry can also count on cost savings.

Lenders run it with a recession in year two. They want to know whether the company can still pay its interest, and how much of the loan they would recover if it could not.`,
    mistakes: [`Assuming a higher exit multiple to make the numbers work.`, `Chasing IRR with a quick exit. A high IRR over one year can be a small amount of money.`, `Leaving out fees, which come straight from equity.`, `Testing only the base case. Earnings and exit multiples tend to fall together, and the debt does not shrink with them.`],
  },
  'merger-model': {
    idea: `When one public company buys another, the first question on the call is always the same: is it accretive? In plain words, will the buyer's earnings per share go up or down?

It is a useful question and a limited one. A deal can raise earnings per share and destroy value, and many have.`,
    how: `Add the two companies' net incomes. Add synergies, the savings and extra sales from combining. Subtract what the deal costs: interest on new debt, interest lost on cash spent, and the yearly amortization of acquired intangibles. Take each of these after tax. Divide by the buyer's shares plus any new ones issued to pay for the deal.

There is a shortcut. Compare the earnings yield you are buying, which is the target's profit over the price, with the cost of the money you pay with. Debt costs its after-tax interest, and cash costs the after-tax interest it was earning. Stock costs the buyer's own earnings yield. If you buy a higher yield than you pay, the deal is accretive before synergies, fees, and amortization.`,
    example: `The buyer pays a {in.premium} premium, {price} in all, or {tpe} earnings, while its own shares trade at {ape}. It pays {in.stock} in stock. The rest, plus {in.fees} of fees, comes from {in.cash} of cash and {debt} of new debt.

Combined earnings per share are {eps} against {eps0} alone, so the deal is accretive by {acc}. Without synergies it would be dilutive: it needs {be} a year to break even. Capitalized at 10%, the synergies are worth {syv} the premium. Nearly all of the value created goes to the seller.`,
    practice: `Bankers show accretion grids by price and by payment mix, because the board will ask about both. Investors look harder at the return on invested capital: the target's operating profit after tax, with synergies, divided by everything paid for it, including the target's own debt.

Paying in stock also sends a message. It suggests the buyer thinks its own shares are fully priced, and the market often reads it that way.`,
    mistakes: [`Treating accretion as proof of a good deal. Cheap debt can make an overpriced one accretive.`, `Counting the full run rate of synergies in the first year.`, `Forgetting integration costs, which are certain and come first.`, `Ignoring who owns the result. In a stock deal the buyer's shareholders give up a share of the synergies too.`],
  },
  'comparable-companies': {
    idea: `What is a house worth? Look at what the neighbors sold for. Comparable company analysis does the same with businesses. Find similar ones, see what the market pays for each dollar of their earnings, and apply that to yours.

It is quick, it uses live prices, and it assumes that the market has the neighbors right.`,
    how: `A multiple is a price divided by a measure of performance. Enterprise value belongs with revenue and EBITDA, because all investors share in those. Equity value belongs with net income, which is what remains for shareholders. Mixing the two is the classic error.

Collect the multiples, take the median, and multiply by your company's figures. For an enterprise value multiple, subtract net debt before dividing by the share count.

The football field puts each method on one chart as a horizontal bar. Where the bars overlap, you have a range that several approaches agree on.`,
    example: `The peers trade at a median of {e} EBITDA and {p} earnings. The company trades at {ce} and {cp}, a discount on both. The peers' median for revenue is {s}. The values from the three medians average {mid} per share, {abs.up} above today's price.

That gap is a question, not an answer. The scatter chart shows that faster growers in this group trade at higher multiples. If the company grows more slowly than its peers, the discount may be exactly right.`,
    practice: `Every pitch book has this page. Analysts choose peers by business model and size, clean out one-off items, and line up fiscal years. The choice of peers does more to the answer than anything else, so expect to defend each one.

The DCF is the odd one out. It starts from the company's own cash flows and not from what others are paying, unless its terminal value borrows a multiple.`,
    mistakes: [`Choosing peers to reach a target price.`, `Using enterprise value over net income, or equity value over EBITDA.`, `Mixing trailing figures for some companies with forecasts for others.`, `Forgetting that a whole sector can be overpriced. Relative value says nothing about that.`],
  },
  wacc: {
    idea: `A company uses other people's money, and it is not free. Lenders want interest. Shareholders want a return that makes the risk worth taking. The weighted average cost of capital blends the two into the rate that a project of similar risk has to beat.

It is the most argued-over number in a valuation, since a small change moves the answer a lot.`,
    how: `The cost of debt is what the company would pay to borrow today, less the tax saved on interest. The cost of equity has to be estimated, and the usual route is the capital asset pricing model (CAPM): a risk-free rate, plus beta times a premium for owning stocks. Beta measures how strongly the shares move with the market. Some practitioners then add an allowance for small companies.

A company's own beta is noisy, so practitioners borrow from peers. Each peer's beta includes the effect of its own debt. Strip that out to get the beta of the business alone, take the median, and add back the debt your company plans to carry.

Then weight the two costs by the market values of debt and equity, using the mix you expect over the long run.`,
    example: `The peers have a median unlevered beta of {asset}. At the target of {in.leverage} debt, that becomes {beta}. The cost of equity is {ke}, and debt costs {kd} after tax. Blended, the WACC is {wacc}.

The chart explains why debt does not make capital steadily cheaper. More debt adds a cheap source, but it makes the equity riskier and the debt dearer. The curve falls a little, flattens, and turns up.`,
    practice: `Corporate finance teams set one rate for the company, or better, one for each division, because a utility arm and a software arm do not carry the same risk. Regulators set the prices that utilities may charge from an allowed WACC.

In a valuation, show a range half a point either side. The {wacc} here is the middle of that range, and it rests on an estimated beta and an estimated premium.`,
    mistakes: [`Weighting by book values.`, `Discounting a risky new venture at the parent's rate.`, `Pairing a short-term Treasury yield with cash flows that run for decades.`, `Adding extra percentage points for risks that belong in the cash flows.`],
  },
  'three-statement-model': {
    idea: `The income statement says whether a company made money. The cash flow statement says whether money arrived. The balance sheet says what it owns and owes at the end. They describe one set of events, so they have to agree.

A three-statement model links them. Change one assumption, and all three move together. If they do not balance, something is wrong.`,
    how: `Three links hold it together. Net income flows to the cash flow statement and adds to equity. Capital spending and depreciation change fixed assets. The closing cash from the cash flow statement becomes the cash on the balance sheet.

Working capital is where growth bites. More sales mean more unpaid invoices and more stock on the shelf, and both use cash before any profit shows up in the bank. Suppliers who wait for payment give some of it back.

When cash runs short, the model draws on a revolving credit line, and repays it when cash returns. That line is the pressure gauge of the plan.`,
    example: `Revenue grows at {in.g} from {in.rev}. By the fifth year net income is {ni}, and free cash flow over the five years adds up to {fcf}. The highest balance on the revolver is {peak}, so the plan never borrows for day-to-day cash.

Now load the fast-growth preset. Profit more than triples, and the company still has to borrow. It is spending twice as large a share of sales on capacity, while unpaid invoices and stock grow too. Even with no dividends, the revolver fills. Profitable companies have failed in just that position.

The last line of the balance sheet table must read zero in every year.`,
    practice: `It is the foundation under almost every other model in banking. A buyout adds a debt schedule, a merger adds a second company, and a DCF takes its operating forecast from here. Lenders use it to set covenants, and finance teams use it for budgets.

Interviewers use it as well. Know what happens to all three statements when depreciation rises by ten, and be able to explain why cash goes up. The answer is the tax it saves.`,
    mistakes: [`Forcing the balance with a plug. The imbalance was telling you where the error is.`, `Holding working capital flat while sales double.`, `Creating a loop between interest and cash without a switch to break it.`, `Forecasting capital spending as a percentage of sales with no thought for capacity.`],
  },
  'ipo-pricing': {
    idea: `In an initial public offering, a company sells shares to the public for the first time. The company and its banks agree on the price the night before trading starts. If the stock jumps the next morning, everyone celebrates, although the shares have just been sold for less than the market would pay.

The jump is called underpricing, and the amount is called money left on the table.`,
    how: `Bankers estimate a fair value, then take off a discount to attract investors who know less than the seller does. New shares raise money for the company. Shares sold by early holders do not, since that money goes to them.

The greenshoe steadies the first weeks. The banks sell up to 15% more shares than the deal calls for. If the price rises, they exercise an option to get those shares from the company. If it falls, they buy them in the market instead, which supports the price and closes their short position at a profit.`,
    example: `Fair value is {fair} a share, and the deal is priced at {offer}. The company nets {net}, the early holders who sold receive {sell}, and the banks earn {fees}. After a first-day rise of {in.pop}, the company is valued at {cap}.

Investors who got shares at the offer price are ahead by {left} at the close. That is about three times what the banks were paid, and a higher offer price would have given some of it to the sellers. Existing holders are diluted by {dil}, but they still own most of a company whose price just went up, which is why few of them complain.`,
    practice: `The average first-day return on US listings has been about 19% since 1980, with wild swings. It was about 7% in the 1980s and about 65% in 1999 and 2000.

Companies have tried other routes. In a direct listing there is no offer price set by banks. Shares, usually those of existing holders, start trading at whatever price the exchange's opening auction finds. In an auction IPO, investors' bids set the offer price. Both aim to leave less on the table, and neither has replaced the traditional deal.`,
    mistakes: [`Calling a 60% jump a success for the company.`, `Counting money from selling shareholders as money raised.`, `Forgetting the lock-up. When it ends, a wave of shares can reach the market.`, `Assuming that you can buy at the offer price. The best deals are rationed, and you get plenty of the bad ones.`],
  },
  'cap-table': {
    idea: `A capitalization table answers two questions: who owns what, and who gets paid first. Founders tend to watch the first. The second decides how much they take home.

Each funding round adds money and new owners. Ownership shrinks while, with luck, the value of what is left grows.`,
    how: `A round has a pre-money value and an amount raised, and investors own the raise divided by the sum of the two. The option pool is usually topped up before they invest, so existing holders bear that dilution, and the effective price is lower than the headline.

Investors hold preferred shares. In a sale, the usual terms give them a choice. They can take their money back first, which is the liquidation preference, or convert to common stock and share what the others leave. They choose whichever pays more. In a large exit everyone converts and the percentages rule. In a small one the preferences come out first, and common holders share what is left.`,
    example: `After three rounds that raised {raised}, the founders own {own}. The company sells for {in.exit}. The founders receive {founder}, or {take} of the total, less than their stake suggests, because the last investors take their preference instead of converting.

Try an exit of 25 million, which is below the amount raised. The preferences absorb everything and the founders get nothing, despite owning more than a third of the shares.`,
    practice: `Startup lawyers and investors model this before signing, because the terms interact. A participating preference lets investors take their money back and then share in the rest as well. A preference of two times doubles the first claim. In a weak market these terms appear in place of a lower headline valuation.

Employees should ask for the total preferences before they value an option grant. A percentage alone says very little.`,
    mistakes: [`Celebrating the valuation and skipping the terms.`, `Multiplying your percentage by the exit price.`, `Forgetting the next pool top-up. It is coming.`, `Raising so much that only a very large exit makes the founders any money.`],
  },
};
