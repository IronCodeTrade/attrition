# AI-Powered Workflow Story: how Attrition was built

Attrition was built by one person working with an AI coding assistant, with PyCharm 2026.3 as the quality gate for the Python data pipeline. This file is the "Best AI-Powered Workflow Story" bonus entry.

## The loop we used

1. **Read the brief with the agent.** The agent read the Category 2 blueprint, the official rules and the GRID starter repository's `AGENTS.md`. Out of that came three hard constraints: answer the two judge questions (repeating pick/ban tendencies, and Fearless shift in Games 3–5), show the evidence behind every insight, and never commit or redistribute GRID data.
2. **Pick a legal open data backbone.** Leaguepedia's Cargo API (CC BY-SA 3.0) has the full pick/ban order, roles, players and objectives for every pro game. The public demo can ship that data. The GRID feed is added as an optional local layer.
3. **Generate, then verify in the IDE.** The agent wrote the pipeline (`fetch_leaguepedia.py`, `build_dataset.py`, `grid_macro.py`). After each change it ran PyCharm's headless inspector (`inspect.sh`) with the project's committed profile (`.idea/inspectionProfiles/Project_Default.xml`) and its Python SDK. Each finding went back into the next edit.
4. **Test the claims that matter.** Unit tests (`tests/test_pipeline.py`, run with the "4. Pipeline tests" run configuration) check that the win model's features use only past games, that Elo is zero-sum and that champion win rates are shrunk.
5. **Ship and look at it.** The agent built the React app, took full-page screenshots of every screen with Playwright, reviewed them and fixed layout problems (overflowing columns, a misleading void-grub statistic) before recording the demo.

## What PyCharm caught that the AI missed

- **A real crash.** In `build_dataset.py`, a loop variable named `champ` shadowed the helper function `champ()` that cleans skipped bans. Python then raised `TypeError: 'str' object is not callable`, and the web app was silently left on a stale dataset. PyCharm flagged it as "Local variable 'champ' might be referenced before assignment" on the first inspection run. The fix was a rename. We confirmed it by re-running the pipeline and the tests.
- **Type and scope problems in the GRID parser.** PyCharm found lambdas that shadowed loop variables, possibly-`None` values being indexed, and a rollback ID that could be `None`. After the fixes the parser returns typed, empty-safe results.
- **SDK setup lesson.** PyCharm 2026.3 rejects a Python SDK without "additional data". Once the venv SDK was registered properly, the inspector went from 205 false "unresolved reference" warnings to a clean signal.

## Evidence in the repository

- `.idea/` is committed: module file, Python SDK name, inspection profile, VCS mapping and five run configurations (fetch, build, GRID layer, tests, web dev server).
- The git history shows the pipeline and the fixes in order.

## What AI did well, and where humans stayed in charge

- **Fast and good at:** scaffolding typed code, the draft-order engine, the CSS design system, and the recording/assembly scripts for the demo video.
- **Needed checks:** data licences (GRID is local-only by design), honest model claims (we report held-out AUC rather than "accuracy" on training data), and naming. IDE inspections plus tests were the guard rails.
