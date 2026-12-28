# Urban Air Quality Assistant

A context-aware assistant that answers one question: **should I go outside, and when?** You say who the advice is for, what you plan to do and for how long. It checks live air quality for any city and returns a decision (good to go, go with changes, skip it outdoors, stay in), concrete actions, and the cleanest time slot in the next 24 hours.

**Live demo:** https://aadarsh-programmer.github.io/urban-air-quality-assistant/

  Demo <img width="1920" height="1080" alt="Screenshot (222)" src="https://github.com/user-attachments/assets/219f6999-3ed2-4ee8-b2a4-467b96f031e7" />

 ## AI USAGE I used ai for creating css 
 
**Vertical:** Urban Air Quality Assistant (Challenge 06)

**Persona:** a city resident (commuter, parent, runner, older adult, or someone with asthma) who needs a quick, trustworthy decision about outdoor time in polluted air, not a table of numbers.

## Approach and logic
The decision engine is pure functions in `src/logic.js`, separated from the UI and network code.

1. **Context in:** `group` (healthy adult, child, older adult, pregnant, asthma/heart/lung), `activity` (rest, walk, commute, run) and `minutes` (30, 60, 120).
2. **Personalised risk score** = current US AQI + exertion points (rest 0, walk or commute +10, hard exercise +30) + sensitivity (+40 for child, older adult, pregnant or condition) + long exposure (+10 for 2 hours).
3. **Verdict from the score:** up to 100 *Good to go*; up to 150 *Go, with changes*; up to 220 *Better to skip it outdoors*; above 220 *Stay indoors*.
4. **Actions** are chosen from the verdict, the activity and the person (for example "Move the workout indoors", an N95 mask only when AQI is 150 or more, or 100 or more for sensitive groups, and a reminder to carry reliever medicine).
5. **Best time:** a sliding window finds the cleanest block of the chosen duration within waking hours (5 am to 10 pm) in the hourly forecast.
6. **Pollutants** (PM2.5, PM10, NO₂, O₃, SO₂, CO) are shown against WHO 2021 24-hour guidelines.

Changing any profile field re-runs the decision instantly with no new network call.

## How it works
```
index.html      page structure, Content Security Policy
styles.css      theme (light/dark), AQI colours, responsive layout
src/logic.js    levels, profiles, scoring, verdicts, best-window search, input validation
src/api.js      Open-Meteo geocoding and air quality, 10-minute cache, request cancellation
src/app.js      form handling and rendering (textContent only, never innerHTML)
tests/          unit tests for the decision logic (node:test, no dependencies)
```
Data comes from the free [Open-Meteo Air Quality](https://open-meteo.com/en/docs/air-quality-api) and [Geocoding](https://open-meteo.com/en/docs/geocoding-api) APIs. No API key is needed.

## Run and test
```bash
python3 -m http.server 8000     # then open http://localhost:8000
npm test                        # runs the unit tests (Node 18+)
```
Deploy: GitHub Pages, branch `main`, folder `/ (root)`.

## Security
- Strict CSP: scripts only from this origin, network calls only to the two Open-Meteo hosts, no inline scripts or styles.
- All dynamic text is written with `textContent`; API data can never inject markup.
- City input is validated (length and character set) and coordinates are range-checked before any request.
- No secrets, no cookies, no tracking. Only a non-sensitive profile choice is kept in `localStorage`, with failures handled.

## Accessibility
Labelled form controls, skip link, `aria-live` status messages, focus moved to the verdict after each search, visible focus rings, 44 px touch targets, light/dark and reduced-motion support, and the chart has a data-table alternative. Colour is never the only signal: the AQI category and verdict are always written out.

## Efficiency
Single small page with no framework or build step. Requests are cached for 10 minutes, stale requests are cancelled, and profile changes reuse the already-fetched data.

## Assumptions
- The scoring weights and verdict thresholds are simple, transparent heuristics built on the US EPA AQI bands, not a clinical model.
- The US AQI scale is used everywhere, even where national scales differ (for example India's CPCB AQI).
- Values are modelled (CAMS) rather than measured at a nearby sensor, so they can differ from local monitors.
- Waking hours are taken as 5 am to 10 pm local time.
- Guidance is general and not medical advice.

## License
MIT
