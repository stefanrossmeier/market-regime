# Monthly horizontal zones — v3 historical landmarks

Monthly zones are descriptive context. They do not change the six-regime model, MACD crossover rules or SMA50 reclaim rules. True daily OHLC comes from retained Yahoo bronze responses; completed monthly candles determine zone anchors. Exact daily wick contacts provide the visible evidence.

## Why the first version looked wrong

The first view split a band every time its metadata or rank changed, leaving gaps. It also plotted wick-based levels on a close-only chart without showing the wicks. For example, an invented daily low of 95 with a close of 100 cannot appear to touch a low-based zone on an unadorned close line. The first detector also rejected new major turns unless they already had three independent monthly encounters, and ranked some stale levels above recent turns.

The revised view draws one continuous band for each selected level. It starts five trading sessions before its first visible contact and extends into the blank right margin. Hollow/filled rings identify exact high/low prices; short stems join those prices to their actual daily closes. Hover shows the date, wick value, contact-confirmation date and zone-known date. The evidence table lists exact contact dates and prices. Historical bands also retain confirmed monthly extrema from nearby anchors: their rings remain visible even when several wicks belong to one independent contact episode. Those extra extrema do not inflate the independent contact count. There are no fabricated contacts at the close or at month end.

## Qualification criteria are additive

A monthly candidate is a strict high/low relative to two complete months before and after it, with at least 5% excursion on both sides. Thus the anchor cannot become a confirmed monthly pivot before the second following month closes. A zone can then qualify by any of these paths:

1. **Repeated tests:** at least three independently separated contacts.
2. **Remarkable swing:** at least a 10% price excursion on the stronger side of the monthly turn. This does not require three contacts.
3. **Temporal dominance:** at least six observed monthly bars dominated on each side of the anchor. This is additional to the other criteria, not a replacement for them, and does not require three contacts.
4. **Recorded high:** the highest monthly high in the available history is a separate reference and may have only one contact. No future right-side data is required to identify the currently known record.

Each zone records which criteria it meets. A one-contact remarkable zone is labelled as a swing reference, not as a three-test zone. When later independent contacts accumulate, it can become a repeated-test zone without inventing earlier evidence.

The current-price map remains sparse: at most four non-record zones plus the recorded high, centers separated by at least 2.5%. Up to six additional historical landmarks are independently selected when their observed dominance radius reaches 24 months on each side, without a current-price ratio or contact-recency gate. The chart clips these to the selected span’s price range, so old areas appear in longer views. Nearby landmark centers are de-duplicated; historical bands use ±1.5% so a shared area can contain closely spaced old extremes. Up to two current-zone slots prioritize the most recent remarkable turns. There is no three-year age cutoff for remarkable turns or dominance-qualified candidates. Other zones need a contact in the past 24 months. Ranking also uses contact count (capped to limit the influence of old clusters), both-side evidence, price excursion, observed dominance, recency and distance from the latest completed monthly close. A contact count alone no longer lets distant stale levels crowd out recent turns.

## Dominance: the temporal analogue

In alpinism, dominance/isolation concerns the distance to higher terrain, whereas prominence concerns vertical relief. See the [Swiss Alpine Club explanation](https://www.sac-cas.ch/de/die-alpen/wie-viele-berge-gibt-es-in-den-schweizer-alpen-von-schartenhoehe-und-dominanz-16172/) and [DAV terminology](https://www.alpenverein.de/artikel/berglexikon_5f6a0b67-2b8c-41e2-a910-5ce0e3988bf6).

This application uses a stated **time-domain analogue**, not a standard or validated financial indicator:

- For a monthly high, expand left/right until a monthly high is equal or higher; for a monthly low, until a monthly low is equal or lower.
- Count dominated monthly bars on each side. The observed dominance radius is `min(leftMonths, rightMonths)`; the full observed span is `leftMonths + 1 + rightMonths`.
- Six months on each side is the initial dominance-only qualification threshold. A gap or missing monthly bar stops the measured reach.
- If no stronger point has yet appeared on the right, show the right boundary as open at the current cutoff. No future months are guessed. A young ATH can therefore have a short observed right reach while still qualifying through its record-high status.
- Store the nearest more-extreme barrier periods, the observed period range and the calculation cutoff. Later data may extend the current observed reach; it cannot change the earlier saved snapshot.

The evidence table shows left/right reach, the observed radius and period span, price excursion and qualification reasons separately. These values describe geometry and history, not a probability of a rebound or a predicted return.

## Contact evidence and tolerance

Bands are fixed at the anchor price ±1%, a documented tolerance for monthly price areas rather than exact-price lines. Daily high/low pivots need three preceding and three following consecutive trading sessions. A pivot is counted only once those following sessions are known. Contacts must lie inside the band, be at least ten sessions apart, and have a five-session departure with the daily range outside the band before a new encounter is counted. Nearby turns without departure are one episode; the closest actual wick represents that episode. A confirmed monthly anchor/record is also retained as genuine evidence even when its daily confirmation would fall outside the monthly cutoff.

Above-side contacts are turning lows (support tests); below-side contacts are turning highs (resistance tests). Repeated tests from both sides add weight. The display never substitutes a closing value for a wick. Adjacent months by themselves no longer hide distinct daily retests or create artificial extra contacts.

## Current-map drawing versus information availability

The selected end date determines the available monthly snapshot. No zone unknown by that date can appear. Unfinished months are excluded. The saved monthly sequence and the daily-contact confirmation filters are causal: appending or changing future bars cannot alter earlier snapshots under unchanged earlier inputs.

To satisfy the requested drawing style, a current zone's **historical evidence** is drawn back to just before its first contact. That pre-confirmation border is dashed and lighter; the solid band begins at `knownFrom`. This retrospective lead-in is not presented as an indication known on the earlier contact date. All contact rings are historical evidence; a filled ring means the zone was already known at that contact, not that the daily pivot could be recognized without waiting its three-session confirmation. Hover exposes both dates.

Current bands have no internal gaps or closing right border. The blank future margin contains no predicted quotes. Older retired maps remain optional. Changing to an earlier end date reconstructs that earlier map; it never uses the current map's later levels or contacts.

## Synthetic source-alignment checks

Tests use invented daily and monthly prices to check that a remarkable trough or high remains visible without three contacts, that the anchor uses its exact wick date, and that qualification waits for the required confirmation. Local historical alignment reports remain in ignored archives rather than being distributed with the code.

## Medallion persistence and limitations

Normal updates write to the configured data directory in the separate data checkout: `silver/<run-id>/sp500-ohlc.json`, `sp500-monthly-ohlc.json` (including exact extrema dates/closes), and `gold/<run-id>/monthly-zones.json`. The configuration is versioned as `monthly-zones-v3`; incompatible saved v1 results are rebuilt from checksummed bronze. `GET /api/zones` supports older runs without another network download.

History starts in 1990. The recorded high is the high of that available history, not independently verified coverage of all earlier dates. Historical quotes are latest-vintage; original release timestamps and later provider corrections remain limitations. The detector is an explicit approximation of discretionary chart drawing, not a proven trading forecast. Weekly and quarterly families remain outside this version.

Tests cover continuous geometry, pre-hit lead-in and known-date separation, actual wick dates/prices, pivot delay, contact separation and plateau de-duplication, synthetic trough fixtures, prominence-only and dominance-only qualification, dominance boundaries/gaps/symmetry, partial months, future-append/correction invariance and preservation of the unchanged regime/warning pipeline.
