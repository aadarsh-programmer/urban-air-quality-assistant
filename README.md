# Urban Air Quality Assistant

A context-aware assistant that answers one question: **should I go outside, and when?** You say who the advice is for, what you plan to do and for how long. It checks live air quality for any city and returns a decision (good to go, go with changes, skip it outdoors, stay in), concrete actions, and the cleanest time slot in the next 24 hours.

**Live demo:** https://aadarsh-programmer.github.io/urban-air-quality-assistant/

## Chosen vertical
> Set this line to the exact vertical name from the challenge portal.

**Persona:** a city resident (commuter, parent, runner, older adult, or someone with asthma) who needs a quick, trustworthy decision about outdoor time in polluted air, not a table of numbers.



1
Changing any profile field re-runs the decision instantly with no new network call.

<img width="1920" height="1080" alt="Screenshot (222)" src="https://github.com/user-attachments/assets/29c6d3cb-dd25-41c2-97e9-6ae66b3362e0" />

## Ai Usage 
I used Ai for css and js local storage and used for debuging errors 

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

```

## Accessibility
Labelled form controls, skip link, `aria-live` status messages, focus moved to the verdict after each search, visible focus rings, 44 px touch targets, light/dark and reduced-motion support, and the chart has a data-table alternative. Colour is never the only signal: the AQI category and verdict are always written out.

## Efficiency
Single small page with no framework or build step. Requests are cached for 10 minutes, stale requests are cancelled, and profile changes reuse the already-fetched data.


## License
MIT
