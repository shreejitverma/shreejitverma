import type { Guide } from './types';

export const statistics: Record<string, Guide> = {
  'z-test': {
    idea: `You measured something, and it differs from what you expected. Is the difference real, or is it the kind of wobble that any sample shows? A z-test answers by comparing the difference with the wobble you would expect from chance alone.

It applies when you know the spread of the population, or when the sample is so large that your estimate of it is as good as knowing. That covers most A/B tests.`,
    how: `Start by assuming that nothing is going on. Under that assumption, sample averages scatter around the expected value, and the size of the scatter is the standard error. It shrinks with the square root of the sample size, so four times the data only halves it.

Divide your difference by the standard error. The result, z, counts how many standard errors away you are. The p-value translates that into a probability: if nothing were going on, how often would a result at least this extreme turn up?`,
    example: `A sample of {in.n1} has a mean of {in.x1} where {in.h0} was expected. The standard error is {se}, so z is {z}. With a two-sided test at the 5% level the cutoff is {crit}, and the p-value is {p}.

That is strong evidence of a difference. The 95% confidence interval says how large it might be: the true mean plausibly lies between {lo} and {hi}. The lower end is not far above {in.h0}. A significant difference can still be too small to care about.`,
    practice: `Web companies run thousands of these every year to compare two versions of a page. Quality engineers use them to catch a drifting process. Risk teams test whether the number of losses beyond VaR is higher than it should be.

The discipline matters more than the formula. Decide the sample size and the threshold before you look, and test once.`,
    mistakes: [`Saying "there is a {p} chance that the null hypothesis is true". The p-value assumes it is true.`, `Checking every day and stopping when the result looks good. That finds a winner in pure noise far more often than 5% of the time.`, `Reading "not significant" as "no effect". The sample may have been too small.`, `Running twenty tests and reporting the one that worked.`],
  },
  't-test': {
    idea: `The z-test assumes you know how variable the data is. Usually you do not, and you estimate it from the same small sample. That adds uncertainty of its own, and pretending otherwise makes you too confident.

William Gosset met this problem while testing barley at the Guinness brewery. His solution, published in 1908 under the name Student, was a distribution with fatter tails.`,
    how: `The recipe is the same as in the z-test: difference divided by standard error. What changes is the yardstick. The t-distribution depends on the degrees of freedom, roughly the sample size less one. With few observations the tails are fat and the bar is high. With a hundred, it is almost the normal curve.

There are three common forms. One sample against a fixed value. Paired, for before and after on the same subjects, which removes the lasting differences between subjects and is usually more sensitive. And two independent groups, where Welch's version is the safe choice, since it does not assume that both groups are equally variable.`,
    example: `Suppose a strategy returned {in.x1}% a month on average with a standard deviation of {in.s1}%, over {in.n1} months. The t-statistic is {t}, and the cutoff is {crit} with {df} degrees of freedom. The p-value is {p}.

The average looks good, and the test is not impressed. The interval runs from {lo}% to {hi}%, so zero is a perfectly plausible value. Two years of monthly data cannot settle the matter.`,
    practice: `Test whether returns above the risk-free rate average zero, and the t-statistic is the annual Sharpe ratio times the square root of the number of years. A Sharpe ratio of 0.5 takes sixteen years to reach t = 2.

In finance research the usual cutoff of 2 is now considered too low, because so many strategies have been tried on the same data. Several authors suggest 3.`,
    mistakes: [`Using an unpaired test on paired data and throwing away most of the signal.`, `Assuming equal variances by default.`, `Applying it to returns that tend to repeat from one period to the next. The effective sample is smaller than the count.`, `Reporting the p-value without the size of the effect.`],
  },
  'chi-square-test': {
    idea: `Some data comes as counts in boxes: upgrades and downgrades by sector, defaults by region, clicks by version. The question is whether the pattern across the boxes means something, or whether chance could have dealt it.

The chi-square test compares the counts you have with the counts you would expect if nothing were going on.`,
    how: `For each box, work out the expected count. If rows and columns are unrelated, it is the row total times the column total, divided by the grand total. Take the gap between observed and expected, square it, and divide by the expected count. Large gaps in small boxes count for the most. Add everything up.

A total larger than chance usually produces is evidence that the rows and columns are related. The test does not say how strongly. Cramér's V does, on a scale from zero to one.

The same distribution also tests whether a variance equals a claimed value, as long as the data is close to normal.`,
    example: `Rating changes in two groups give a statistic of {chi2} with {df} degrees of freedom. The cutoff at the 5% level is {crit}, so the result falls just short, with a p-value of {p}.

This is a good case for judgment. A p-value slightly above the line is not much weaker evidence than one slightly below it. The association is modest anyway, with Cramér's V at {v}. The contribution column shows that downgrades account for most of it.`,
    practice: `Credit teams use it to check whether a scorecard's default rates match its predictions in each band. Auditors use it to compare leading digits with Benford's law, the pattern that many natural sets of figures follow. A poor match is a reason to look closer, not proof of fraud. Marketers use it for tables with more than two outcomes.`,
    mistakes: [`Running it on percentages. It needs raw counts, because 60% of ten people is not the same evidence as 60% of ten thousand.`, `Using it when expected counts fall below five. Merge categories, or use an exact test.`, `Counting the same person twice.`, `Reading significance as cause.`],
  },
  'f-test': {
    idea: `Averages get the attention, but often the question is about spread. Has volatility changed since last quarter? Is one machine less consistent than another? The F-test compares two variances by taking their ratio.

The same ratio answers a second question that looks unrelated: whether several groups have different averages. That is analysis of variance, or ANOVA.`,
    how: `If two samples come from equally variable populations, the ratio of their variances should be near one. How far it can stray by chance depends on both sample sizes, so the F-distribution takes two degrees-of-freedom figures, one for each sample.

ANOVA puts the ratio to another use. Measure the variation between group averages and the variation within the groups. If all the groups share one true mean, both estimate the same thing, and the ratio is near one. If the means differ, the variation between groups is too large, and the ratio climbs.`,
    example: `One sample has a standard deviation of {in.s1} from {in.n1} observations, the other {in.s2} from {in.n2}. The test here is one-sided: it asks only whether the first is more variable. The variance ratio is {f}, against a cutoff of {crit}. The p-value is {p}, which is good evidence that it is.

The first standard deviation is about one and a half times the second, while its variance is more than twice as large. Squaring widens the gap, which is worth remembering when someone reports a change in variance.`,
    practice: `Quant researchers use the first form to test for a change in regime. Factor researchers use the second to ask whether average returns differ across groups of stocks. The F-statistic at the top of every regression printout is the same idea: does the model explain more than noise would?`,
    mistakes: [`Trusting the variance test on fat-tailed data such as returns. It rejects far too often. Levene's test is safer.`, `Stopping at a significant ANOVA. It says that some group differs, not which one.`, `Running many pairwise t-tests in place of ANOVA without correcting for their number.`, `Putting the larger variance on top and still using a one-sided cutoff.`],
  },
  'normal-and-t-distributions': {
    idea: `The bell curve tends to appear when many small, independent influences add up. Heights, measurement errors, and the averages of large samples roughly follow it. It is so convenient that people use it for everything, including things it does not fit.

The Student t looks similar in the middle and very different at the edges. For market returns, the edges are where the money is lost.`,
    how: `Two numbers describe a normal distribution: its center and its spread. Turn any value into a count of standard deviations from the center, and one table gives every probability. About 68% lies within one, 95% within two, and 99.7% within three.

The t-distribution has a third number, the degrees of freedom, which controls the tails. Lower means fatter. At 4, extreme values are vastly more common than under the normal. Above 100, the two are hard to tell apart except far out in the tails.

The percentile lookup runs the question backward: which value is exceeded only 1% of the time? That is the calculation behind value at risk.`,
    example: `Between {in.a} and {in.b} standard deviations lies {inside} of a normal distribution, which is why 1.96 appears in so many formulas. That leaves {below} on each side. The 99th percentile sits at {q}.

Now take a daily loss of six standard deviations. The normal expects one in about four million years. A t with 4 degrees of freedom expects one every seven or eight years, and markets look far more like that. The tail table compares the two in scale units. One standard deviation of this t is about 1.41 of them.`,
    practice: `Risk managers fit a t-distribution to returns to get a more honest tail. Pollsters and engineers rely on the normal, with good reason, because averages of large samples really are close to it.

When someone calls a market event a ten-sigma move, ask which model they used. A normal distribution says such a day should never happen, so its tails are probably too thin or its volatility estimate too low.`,
    mistakes: [`Assuming that data is normal because the histogram has a hump. Look at the extremes.`, `Confusing the scale of a t-distribution with its standard deviation. The second is larger.`, `Multiplying the chances of several extreme losses as if they were independent. They tend to arrive together.`, `Quoting a standard deviation for a distribution with 2 or fewer degrees of freedom. No finite one exists.`],
  },
  'probability-distributions': {
    idea: `Four distributions cover a surprising share of everyday questions about chance. One coin flip is Bernoulli. A count of successes in many flips is binomial. When arrivals come independently at a steady rate, the count in an hour is Poisson, and the waiting time until the next one is exponential.

They are one family. Learn how they connect and you need to remember very little.`,
    how: `Add up many Bernoulli trials and you get a binomial. Let the trials become very many and the chance very small, with the expected count fixed, and it turns into a Poisson. Look at the gaps between Poisson arrivals, and they are exponential.

The Poisson has an unusual signature: its variance equals its mean. If your counts vary much more than that, the events cluster or the rate itself is changing. The exponential has one too. It has no memory, so having waited an hour tells you nothing about the next minute.`,
    example: `In {in.n} trials with a {in.p} chance each, you expect {mean} successes, give or take {sd}. The chance of exactly {in.k} is {pmf}, and of {in.k} or fewer, {cdf}.

Load the preset with 100 loans and a 2% default rate. Four defaults or more is not rare at all, even though the average is two. Then load the VaR preset. A sound 99% model still has five or more exceptions about one year in nine. Five is also where the Basel rules start to raise a bank's capital charge.`,
    practice: `Credit portfolios start from the binomial, then add correlation, because defaults come in waves. Exchanges and call centers size their systems with the Poisson. Order arrival models use exponential gaps, then add clustering, since trades trigger other trades.

In each case the simple model is the baseline. Comparing it with real counts shows how much clustering it misses.`,
    mistakes: [`Using the binomial when trials influence each other.`, `Rounding small probabilities to never. A one-in-a-thousand event, tried a thousand times, happens 63% of the time.`, `Expecting a "due" event. Independent trials do not remember.`, `Mixing up the rate and the average waiting time. Each is one divided by the other.`],
  },
  'multiple-regression': {
    idea: `Many things move a stock at once: the market, its industry, interest rates. Look at them one at a time and you will credit one with the work of another. Multiple regression measures each while holding the others still.

It is the workhorse of empirical finance. Factor models, hedge ratios, and risk attribution all rest on it.`,
    how: `The method finds the coefficients that make the sum of squared errors as small as possible. Each coefficient says how much the outcome changes when that variable rises by one unit and the rest stay put.

Each comes with a standard error. The ratio of the two is a t-statistic, and that tells you whether the data can distinguish the effect from zero.

Then come the checks. R-squared says how much variation is explained. The variance inflation factor warns when two predictors carry the same information. Durbin-Watson warns when each error is related to the one before it, which makes the usual standard errors unreliable.`,
    example: `The sample regresses one stock's daily returns on the market and three other stocks over {obs} days. The predictors explain {r2} of the variation, or {adj} after a penalty for the number of variables. The F-statistic is {f}, so the model as a whole is far beyond chance.

Durbin-Watson comes out at {dw}, the value you expect when one day's error says nothing about the next. Look at the coefficients table next. Only the market matters much. The other stocks look related only because they share it.

Now load the levels preset, which takes another stock and uses prices in place of returns. The fit looks just as good, and Durbin-Watson collapses to almost zero. Each error is nearly a copy of the last, so the p-values that call several coefficients significant cannot be trusted.`,
    practice: `A portfolio manager regresses a fund on market, size, value, and momentum factors to see what it is really exposed to. A trader uses the coefficients as hedge ratios. An economist uses the intervals to argue about cause, which is harder and needs more than a regression.`,
    mistakes: [`Regressing one trending price on another. Two random walks often give a high R-squared.`, `Adding variables until R-squared looks good.`, `Dropping variables because they are insignificant, then reporting the final p-values as if you had known all along.`, `Reading a coefficient as a cause.`],
  },
};
