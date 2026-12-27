# DoseLink · P07

Istanbul Okan University · Team 29 · Smart Medication Dispenser

Download [the full project ZIP](P07-DoseLink-Feras.zip), extract it, and open **DoseLink/DoseLink.html** in Chrome. No install or server is required.

1. Select **Get started**, **Continue to sign in**, **Continue as patient**, then **Done**.
2. Tap **+** to add a sample medicine and select one of the three slots.
3. Choose **View dose → Simulate dispensing → I took it**. Review the record under **Plan** or **Profile → Care overview**.

This mobile web demo saves sample data in the current browser. Reminders run while the app is open. The dispenser and caregiver view are simulated locally.

**Device version:** the ESP32 serves the app over its own Wi-Fi network, with no separate backend. Follow the [quick guide](DoseLink%20-%20Quick%20Guide.pdf) to use it. Testing on the real device is still in progress.

[Quick guide](DoseLink%20-%20Quick%20Guide.pdf) · [Figma](https://www.figma.com/design/TlfR2LQh9jZGt740edopzZ/P07-DoseLink-—-Core-Experience?node-id=9-52) · [UI checks](qa/results.md) · [Data tests](docs/data-tests.md) · [Integration notes](docs/integration.md)

The ZIP holds the ready-to-open demo. The source files are in this folder: open `index.html` for the source version. Run `node --test tests/store.test.cjs` for data tests. Run `python qa/check_ui.py` with Chrome and Playwright installed for the browser tests. Rebuild the self-contained demo using `python qa/standalone.py`.
