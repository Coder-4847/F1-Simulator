# CrazyGames upload guide

Paste everything below the line into a new Claude chat that can control your computer and Chrome.

---

You can control my computer and my Chrome. Create a **draft** of my game on CrazyGames and fill in everything. Work step by step, and check each step on screen before the next one.

## Rules

- **Never press "Submit", "Submit for review", "Publish" or anything similar.** Submitting is closed until January 10, 2027, and I will press that button myself. Only save the draft.
- I sign in myself. If you see a login, a captcha, a two-factor code, or a form for tax, payment, address or age, stop and ask me. Never type passwords.
- Do not accept a contract or legal terms, or tick a declaration for me. Show me the text and ask.
- Do not invent facts. If the form asks for something not covered here, ask me.
- If the form's requirements differ from this guide, follow the form and tell me what was different.
- Do not install anything and do not change the game files.

## 1. Download the files

Game repository: https://github.com/Coder-4847/F1-Simulator

Open these links in Chrome. Each one starts a download or shows a file you can save. Put all six in a new folder called `apex-crazygames` in my Downloads folder.

1. Game: https://github.com/Coder-4847/F1-Simulator/raw/main/store/apex-formula-crazygames.zip
2. Landscape cover: https://github.com/Coder-4847/F1-Simulator/raw/main/store/cover-landscape-1920x1080.png
3. Portrait cover: https://github.com/Coder-4847/F1-Simulator/raw/main/store/cover-portrait-800x1200.png
4. Square cover: https://github.com/Coder-4847/F1-Simulator/raw/main/store/cover-square-800x800.png
5. Landscape video: https://github.com/Coder-4847/F1-Simulator/raw/main/store/preview-landscape-1920x1080.mp4
6. Portrait video: https://github.com/Coder-4847/F1-Simulator/raw/main/store/preview-portrait-800x1200.mp4

Check that no file is empty. Keep the zip as a zip. If the browser unpacked it, download it again.

## 2. Open the developer portal

1. Go to https://developer.crazygames.com
2. Ask me to sign in, and wait until I say I am done.
3. If there is no developer account yet, tell me what the sign-up form asks for and let me fill it in.
4. Check whether a draft called "APEX Formula" already exists. If so, continue with it instead of making a second one.
5. Otherwise start a new game (the button may be called "Submit a game", "Add game" or "New game"). That button only opens the form. It is not the final submit.

## 3. Fill in the form

**Game name:** APEX Formula

**Engine / type:** HTML5. If there is a choice of library, pick Three.js, or "Other" if it is not listed.

**Upload:** `apex-formula-crazygames.zip`. The file `index.html` is at the top level of the zip.

**Short description:**

> A pixel-art 3D racer. Beat nine rivals, nail your pit stops, rewind your mistakes and build your own circuits.

**Description:**

> APEX Formula is a retro open-wheel racer in chunky, pixelated 3D. Race nine rivals through green hills, a sunny coast, snowy mountains and a neon city at night.
>
> Brake late, follow a rival closely to gain speed, then use your boost to pass. When your tires fade, dive into the pit lane and hit the gas at the right moment for a perfect stop. Spun off? Rewind time and try the corner again.
>
> Features:
> - Ten-car races in sun, rain and storms
> - Pit stops with a timing challenge, five tire types and fuel strategy
> - Boost, slipstream and three rewinds in every race
> - Two players on one keyboard
> - A track builder with hills, scenery and share codes
> - A garage to paint and tune your car
> - A new daily challenge every day, plus championships and time trials against your own ghost

**Controls (keyboard):**

> - W / Up arrow: accelerate
> - S / Down arrow: brake, then reverse
> - A, D / Left, Right arrows: steer
> - Space: brake only
> - Shift or E: boost
> - F: rewind
> - B: pit stop at the end of the lap
> - C: change camera
> - Q: look back
> - R: reset the car (+5 seconds)
> - M: sound on or off
> - Escape: pause
>
> Two players: player 1 uses W A S D and E for boost. Player 2 uses the arrow keys and the period key for boost.

**Controls (phone and tablet):**

> Drag the pad on the left to steer. Hold GAS and BRAKE on the right. Use the BOOST, REWIND, PIT, RESET and CAM buttons.

**Controls (gamepad), only if asked:**

> Left stick: steer. Right trigger: gas. Left trigger: brake. Right bumper: boost. D-pad up: rewind. B: pit stop. Y: camera. Menu: pause.

**Category:** Racing, or Driving if Racing is not offered.

**Tags** (pick the closest ones offered, in this order): Racing, Car, Formula, 3D, Retro, Pixel, 2 Player, Sports, Simulation.

**Answers to common questions:**

| Question | Answer |
| --- | --- |
| Devices | Desktop, phone and tablet |
| Orientation on phones | Landscape |
| Multiplayer | Local, two players on one keyboard. No online play |
| Languages | English |
| Uses the CrazyGames SDK | Yes, version 3 (HTML5) |
| Ads | Between races only, plus optional rewarded ads for double XP |
| Saves progress | Yes, through the SDK's data module, with browser storage as a fallback |
| In-game purchases | No |
| Links to other sites or own login | No |
| Violence, blood, gambling, chat | None |
| Made with an AI tool, if the form asks | Yes. The code, graphics, sound and music were made with help from Claude. Ask me before you save this answer |
| Already published elsewhere | Yes, a free version at https://coder-4847.github.io/F1-Simulator/ |
| Exclusive | Ask me |

**Images and videos:** upload each cover and video into the slot with the same shape. If a slot asks for another size or length, tell me the exact requirement.

## 4. Test it in the portal

Open the portal's preview or QA tool and check:

1. The title screen appears, with a race running behind it.
2. PLAY starts a race. Hold W and the car drives. A and D steer the correct way.
3. Escape pauses. End the session and return to the title screen.
4. Play until the results appear, then press "Race again".
5. If the tool lists SDK events, note which it saw: loading start, loading stop, gameplay start, gameplay stop.
6. Look for red errors in the tool or the browser console, and copy their exact text.
7. If there is a phone preview, check the touch buttons fit in landscape.

If something fails, do not try to fix the game. Take a screenshot and write down exactly what happened.

## 5. Save and report

1. Save the draft. Reload the page and check that all text, images, videos and the game file are still there.
2. **Do not submit.**
3. Send me a short report: the address of the draft, what is filled in, what is missing, any question for me, any error from step 4, and the name and place of the button I must press on January 10.
