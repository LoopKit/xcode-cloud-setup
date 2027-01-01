# Build Loop, Trio or LoopFollow with Xcode Cloud

Set up Xcode Cloud from an iPhone, without a Mac. The guides:

- Loop, if you already build it with GitHub: https://loopkit.github.io/xcode-cloud-setup/
- Loop, for the first time: https://loopkit.github.io/xcode-cloud-setup/new/
- Trio, if you already build it with GitHub: https://loopkit.github.io/xcode-cloud-setup/trio/
- LoopFollow, new or existing: https://loopkit.github.io/xcode-cloud-setup/loopfollow/
- LoopFollow_Second: https://loopkit.github.io/xcode-cloud-setup/loopfollow-second/
- LoopFollow_Third: https://loopkit.github.io/xcode-cloud-setup/loopfollow-third/

**Trio works only from its `dev` branch for now.** The build script Xcode Cloud needs was added there in [nightscout/Trio#1914](https://github.com/nightscout/Trio/pull/1914) and isn't in `main` yet.

The shortcut asks for your GitHub username once, when you add it. Each time you run it, it looks on GitHub for the build script in your fork, then opens a form on App Store Connect, in your own browser. It uses your existing sign-in there, never sees your password, and sends nothing to us. The bookmark opens the same form, which then looks for the build script on GitHub itself. **Check** changes nothing, **Set up Xcode Cloud** creates the Xcode Cloud product and workflow, and **Start a build** starts a build.

It uses calls that Xcode and the App Store Connect website make but Apple doesn't document, so Apple could change them and it could stop working. EJM0 worked out the setup calls in [nightscout/Trio#1914](https://github.com/nightscout/Trio/pull/1914).

## Files

- `apps.mjs`: what differs between Loop and Trio. The other files are shared.
- `form.js`: the form. This is all the code that runs on Apple's page.
- `shortcut.py`: the shortcut's other steps: the questions, and looking for the build script.
- `page.html`: the guide.
- `build.mjs`: puts the guides and the signed shortcuts in `docs/`. Run `node build.mjs` on a Mac, or `node build.mjs trio` for one app. Signing changes a shortcut file every time, so if an app's form and steps didn't change, restore its shortcut with git.
- `signed.py`: opens a signed shortcut and stops the build unless it holds the right form. Build one app at a time.
- `bookmark.mjs`: shortens the form for the bookmark with [terser](https://github.com/terser/terser), because browsers limit how long a bookmark can be. Run `npm install` once before building. The shortcut keeps the readable form.
- `test.mjs`: tests both forms in a browser against a stand-in for Apple's site. Run `node build.mjs`, then `node test.mjs`, and open http://localhost:8765/loop and http://localhost:8765/trio.

## TestFlight groups

Builds go to the internal group and are made for internal testing only, so Apple reviews nothing. If the app has an external group with testers in it, a new setup sends builds there too, and an existing one gets a button for it. Apple allows that only for builds that aren't internal only, and only if the workflow is locked, so the form changes both.

`main` and `dev` can go to different groups. The form adds a second workflow, always with the same ID (`secondID` in `form.js`), that builds only its own branch, with its own weekly schedule and groups. The first workflow isn't changed. With two workflows, **Check** shows who gets the chosen branch and can change that.

## First-time setup

`docs/new/` (https://loopkit.github.io/xcode-cloud-setup/new/) is the guide for people who have never built Loop. It uses the same shortcut as the main guide, and runs it twice. On developer.apple.com, `identifiers.js` creates the identifiers and App Group that are missing. On App Store Connect, `form.js` sets up Xcode Cloud. If the team has no Loop app, the form says so, warns people who already have Loop, and creates one only when they tap **Create a new app and set up Xcode Cloud**. It also offers to add the person to TestFlight.

## LoopFollow

`docs/loopfollow/` (https://loopkit.github.io/xcode-cloud-setup/loopfollow/) sets up LoopFollow, for new and existing builders alike. It uses the first-time page and both scripts. It uses the build script added in [loopandlearn/LoopFollow#898](https://github.com/loopandlearn/LoopFollow/pull/898), which is in the 9.1.0 release.

`docs/loopfollow-second/` and `docs/loopfollow-third/` do the same for [LoopFollow_Second](https://github.com/loopandlearn/LoopFollow_Second) and [LoopFollow_Third](https://github.com/loopandlearn/LoopFollow_Third), each with its own shortcut. Those shortcuts always build `main`, and don't ask for a branch. Build them with `node build.mjs followSecond` and `node build.mjs followThird`.
