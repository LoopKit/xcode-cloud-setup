// Serves a stand-in for App Store Connect that runs the real bookmarklet and drives it. Prints the results the page posts back.
// node test.mjs [port]; then open http://localhost:PORT/loop http://localhost:PORT/trio, /follow, /identifiers and /follow-identifiers in the browser under test. Nothing here contacts Apple or GitHub.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
// Written out here, not taken from apps.mjs, so a wrong value there fails.
const expected = {
  loop: { name: 'Loop', fork: 'LoopWorkspace', bundle: 'com.ABCDE12345.loopkit.Loop', container: 'LoopWorkspace.xcworkspace', scheme: 'LoopWorkspace', minIOS: '17.6', variables: {} },
  trio: { name: 'Trio', fork: 'Trio', bundle: 'org.nightscout.ABCDE12345.trio', container: 'Trio.xcworkspace', scheme: 'Trio', minIOS: '17.6', variables: {} },
};
expected.loop.onlyPhones = expected.loop.automatic = expected.loop.firstTime = true;
expected.trio.automatic = expected.trio.quiet = true; expected.trio.setting = 'AUTO_UPDATE'; expected.trio.from = "nightscout/Trio's"; // quiet: says nothing about updates to a fork that can't have them yet
expected.follow = { name: 'LoopFollow', fork: 'LoopFollow', bundle: 'com.ABCDE12345.LoopFollow', container: 'LoopFollow.xcworkspace', scheme: 'LoopFollow', minIOS: '18.0', variables: {}, firstTime: true };
// The page for Apple's developer site, and what each identifier must have there.
const developer = {
  identifiers: { mark: 'loop', name: 'Loop', main: 'com.ABCDE12345.loopkit.Loop', group: 'group.com.ABCDE12345.loopkit.LoopGroup', needs: 'the App Group, Time Sensitive Notifications', caps: { '': 'APP_GROUPS,HEALTHKIT,NFC_TAG_READING,PUSH_NOTIFICATIONS,SIRIKIT,USERNOTIFICATIONS_TIMESENSITIVE', '.Loop-Intent-Extension': 'APP_GROUPS', '.statuswidget': 'APP_GROUPS', '.LoopWidgetExtension': 'APP_GROUPS', '.LoopWatch': '', '.LoopWatch.watchkitextension': 'HEALTHKIT,SIRIKIT' } },
  'follow-identifiers': { mark: 'follow', name: 'LoopFollow', main: 'com.ABCDE12345.LoopFollow', group: 'group.com.ABCDE12345.LoopFollow', needs: 'the App Group', caps: { '': 'APP_GROUPS,PUSH_NOTIFICATIONS', '.LoopFollowLAExtension': 'APP_GROUPS', '.LoopFollowNotificationService': 'APP_GROUPS', '.watchkitapp': 'APP_GROUPS', '.watchkitapp.widgets': 'APP_GROUPS' } },
};
const source = key => readFileSync(new URL(`bookmarklet-${key}.txt`, import.meta.url), 'utf8');
const bookmark = key => source(key).replaceAll('appstoreconnect.apple.com', 'localhost');
// The same bookmark as on Apple's developer site: that host becomes this one instead.
const onDeveloperSite = key => source(key).replace(/(["'`])developer\.apple\.com\1/g, '$1localhost$1');
function page(mark, app) {
  const calls = []; let mode = 'ok', failOnce = null, product = null, group = false, appMade = false, flow = {}, flow2 = null, tester = false, hub = null, asks = [], zones, unlisted = 0, groups = null, counter = 58, mac = true, vision = true, refuse = false;
  const T = '/ci/api/teams/t1', reply = (s, b) => new Response(b === undefined ? '' : JSON.stringify(b), { status: s });
  const real = window.fetch;
  // The page's own fetch hangs, as on Apple's page; the form must use the frame's.
  window.fetch = (url, o) => url === '/result' ? real(url, o) : new Promise(() => {});
  Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', { get: () => ({ fetch: mock }) });
  const mock = async (url, o = {}) => {
    url = url.replace(location.origin, '');
    // GitHub, only when the shortcut has not answered. No `hub` means it can't be reached.
    if (url.startsWith('https://api.github.com/')) { asks.push(url + ' ' + o.credentials); if (!hub) throw new TypeError('Failed to fetch'); return new Response(hub[1], { status: hub[0] }); }
    const m = o.method || 'GET', body = o.body && JSON.parse(o.body), p = url.replace(T, '');
    if (!url.startsWith('/')) out.push('FAIL contacted ' + url);
    if (m !== 'GET') calls.push({ m, p, body });
    if (failOnce && p.includes(failOnce)) { failOnce = null; return reply(500, 'boom'); }
    const person = (username, firstName) => ({ attributes: { username, firstName, lastName: 'B' } });
    if (url.startsWith('/iris/v1/users')) return reply(200, { data: [person('someone@example.com', 'A'), ...(mode === 'team' ? [person('other-someone@example.com', 'C')] : [])] });
    if (url === '/users/current/setup') return reply(200, { data: { email: 'Someone@example.com' } });
    const setting = (type, k, v) => ({ type, id: 's', attributes: { [k]: v } }), M = 'isOptedInToDistributeIosAppOnMacAppStore', V = 'isOptedInToDistributeIosAppToAppStoreOnVisionOs';
    if (m === 'PATCH' && refuse) return reply(403, { errors: [{ detail: 'no role' }] });
    if (m === 'PATCH' && url === '/iris/v1/macs/s') { mac = body.data.attributes[M]; return reply(200, { data: {} }); }
    if (m === 'PATCH' && url === '/iris/v1/visions/s') { vision = body.data.attributes[V]; return reply(200, { data: {} }); }
    if (m === 'PATCH' && url.startsWith('/iris/v1/betaGroups/')) { Object.assign(groups.find(g => g.id === body.data.id).attributes, body.data.attributes); return reply(200, { data: {} }); }
    if (url.startsWith('/iris/v1/apps/9?include=')) return reply(200, { data: { id: '9', relationships: { iosAppToMacAppStoreOptInSetting: { data: { type: 'macs', id: 's' } }, iosAppToAppStoreOnVisionOsOptInSetting: { data: { type: 'visions', id: 's' } } } }, included: [setting('macs', M, mac), setting('visions', V, vision)] });
    if (url.includes('/betaTesters?')) return reply(200, { data: tester && !url.includes('/empty/') ? [{}] : [] });
    if (url.startsWith('/iris/v1/betaGroups') && m === 'GET') return mode === 'nolookup' ? reply(403) : reply(200, { data: groups || group ? groups || [{ id: 'g1', attributes: { isInternalGroup: true, hasAccessToAllBuilds: true } }] : [{ attributes: { isInternalGroup: false } }] });
    if (url === '/iris/v1/betaGroups') { group = true; return reply(201, { data: { id: 'g1' } }); }
    if (url === '/iris/v1/betaTesters') { if (mode === 'notester') return reply(409, 'no'); tester = true; return reply(201, { data: {} }); }
    if (url === '/iris/v1/apps') {
      const name = body.included.find(i => i.type === 'appInfoLocalizations').attributes.name, no = detail => reply(409, { errors: [{ detail }] });
      if (name === 'Taken') return no('The name is already being used');
      if (mode === 'company' && !body.data.attributes.companyName) return no("Creation of apps for the platform(s) iOS is not available due to your provider's contract state.; You must provide a value for the attribute 'companyName'");
      appMade = true; return reply(201, { data: { id: '9' } });
    }
    if (url.startsWith('/iris/v1/')) return mode === 'nolookup' ? reply(403) : reply(200, { data: url.includes('/apps?') ? [{ id: '9', attributes: { bundleId: app.bundle } }] : ['9', '57', '12.1'].map(version => ({ attributes: { version } })) });
    if (mode === 'signedout') return reply(401);
    if (url === '/ci/api/teams-v2') return reply(200, [{ id: 't1', name: 'Test', wwdr_team_id: 'ABCDE12345', links: { scm_setup_link: 'https://example.com/connect' } }]);
    if (p.startsWith('/apps/find') && appMade && unlisted-- > 0) return reply(404);
    if (p.startsWith('/apps/find')) return ['noapp', 'company'].includes(mode) && !appMade ? reply(404) : reply(200, { name: app.name + ' ABC', primary_locale: 'en-US', sku: 'S' });
    if (p.startsWith('/products-v5')) return reply(200, { items: ['exists', 'otherflow', 'halfway'].includes(mode) || product?.linked ? [{ id: 'p9', name: app.name, app_id: '1', bundle_id: app.bundle }] : product ? [{ id: 'abc-0', name: app.name }] : [] });
    if (p === '/setup-flow/scm-repositories') return reply(200, ['noconnect', 'nolink'].includes(mode) ? [] : [{ repo_handle: { h: 1 } }]);
    if (p.startsWith('/setup-flow/scm-providers?')) return /[?&]redirectAfterSuccessUri=https/.test(url) && new URL(url, 'https://x').searchParams.get('git_clone_url') === `https://github.com/me/${app.fork}.git` ? reply(200, { state: 'x', web_url: mode === 'nolink' ? null : 'https://example.com/repo-connect' }) : reply(400);
    if (p === '/onboarding-preflight-v2') return reply(200, { issues: mode === 'issues' ? ['bad'] : [] });
    if (p === '/onboard-target') { product = {}; return reply(200, { onboard_result: { target_id: 'abc-0' } }); }
    if (p.endsWith('/repos-v2')) return reply(200, { primary_repos: [{ repo: { id: 'r1' } }] });
    if (p === '/configuration-options-v9') return reply(200, { default_xcode_version: 'x', default_macos_version: 'm', default_timezone: { id: 'UTC', name: 'Coordinated Universal Time' }, ...zones });
    if (/\/workflows-v15\/.*2$/.test(p)) { if (m === 'PUT') flow2 = body; return flow2 ? reply(200, m === 'PUT' ? undefined : { content: flow2 }) : reply(404); }
    if (m === 'GET' && p.includes('/workflows-v15/')) return mode === 'otherflow' ? reply(404) : reply(200, mode === 'halfway' && !flow.actions ? { content: { actions: [{ action_type: 'build' }] } } : { id: 'w', metadata: {}, content: flow });
    if (m === 'PUT' && p.includes('/workflows-v15/')) { flow = body; return reply(200); }
    if (m === 'GET' && p.endsWith('/next-build-number')) return reply(200, { next_build_number: counter });
    if (p.includes('/next-build-number') && !(Number(p.split('=')[1]) > 1)) return reply(400, { message: 'The build number must be greater than 1.' });
    if (p.endsWith('/distribution-setup') && ['noapp', 'company'].includes(mode) && !appMade) return reply(409, { message: 'Cannot register the product' });
    if (p.endsWith('/distribution-setup')) { product.linked = true; return reply(200); }
    return reply(200);
  };
  const wait = ms => new Promise(r => setTimeout(r, ms)), $ = () => document.getElementById('loop-xcc');
  const buttons = () => [...$().querySelectorAll('button')], text = () => $().querySelector('[style*="overflow-wrap"]').innerText;
  const open = async () => { location.href = mark; for (let i = 0; i < 40 && !($() && !buttons()[0].disabled); i++) await wait(50); await wait(100); };
  const fill = (r = 'me/' + app.fork, n = '') => { const f = $().querySelectorAll('input'); f[0].value = r; f[2].value = n; f.forEach(e => e.dispatchEvent(new Event('input'))); };
  const click = async i => { buttons()[i].click(); for (let n = 0; n < 500 && (n < 1 || buttons()[0].disabled); n++) await wait(20); };
  const out = [], ok = (name, pass) => out.push((pass ? 'pass ' : 'FAIL ') + name);
  const made = () => calls.filter(c => c.m !== 'PATCH' && !/scm-repositories|preflight/.test(c.p)), turned = () => calls.filter(c => c.m === 'PATCH');
  // A workflow made before the form connected TestFlight groups, with settings the form does not know.
  const old = () => ({ name: 'TestFlight', actions: [{ id: 'a1', action_type: 'archive' }], post_actions: [], start_conditions: { manual: {} }, environment_variables: [{ id: 'v' }], future: { x: 1 } });
  const G = (id, all = true, inside = true) => ({ id, attributes: { isInternalGroup: inside, hasAccessToAllBuilds: all } }), sent = () => flow.post_actions?.[0]?.deployment_config?.testflight_deployment_ids?.beta_group_ids?.join();
  const scenario = async m => { mode = m; calls.length = 0; product = null; group = appMade = tester = false; groups = null; flow2 = null; flow = m === 'exists' ? old() : {}; failOnce = null; $()?.remove(); await open(); };
  (async () => {
    try {
      await scenario('ok'); fill(); await click(0);
      ok('check creates nothing', made().length === 0 && /Nothing has been created/.test(text()) && !buttons()[1].hidden && buttons()[1].textContent === 'Set up Xcode Cloud');
      fill('me/Other'); ok('editing after check hides set up', buttons()[1].hidden);
      fill(); await click(0); await click(1);
      const c = made();
      ok('order', c.map(x => x.p.split('?')[0]).join() === '/onboard-target,/products/abc-0/workflows-v15/abc-1,/targets/abc-0/distribution-setup,/products/abc-0/next-build-number,/products/abc-0/workflows-v15/abc-1');
      ok('build then archive', c[1]?.body.actions[0].action_type === 'build' && c[4]?.body.actions[0].action_type === 'archive' && c[4].body.actions[0].archive_config.distribution_type === 'testFlightInternalOnly');
      ok('only starts by hand', [c[1], c[4]].every(x => Object.keys(x.body.start_conditions).join() === 'manual')); ok('no build until asked', !c.some(x => x.p.includes('/builds/')) && !buttons()[3].hidden); ok('next build number 58', /next_build_number=58$/.test(c[3]?.p)); ok('done', /Done\./.test(text()));
      ok('product values', c[0]?.body.project_name === app.name && c[0].body.target_name === app.name && c[0].body.deployment_target === app.minIOS && c[2]?.body.bundle_id === app.bundle && c[2].body.app_name === app.name + ' ABC');
      ok('workflow values', [c[1], c[4]].every(x => x.body.container_file_path === app.container && x.body.actions[0].scheme === app.scheme));
      ok('workflow variables', [c[1], c[4]].every(x => x.body.environment_variables.every(v => /^[0-9a-f-]{36}$/.test(v.id)) && JSON.stringify(Object.fromEntries(x.body.environment_variables.map(v => [v.name, v.value.plaintext]))) === JSON.stringify(app.variables)));
      ok('names the app', $().querySelector('h2').textContent === 'Set up Xcode Cloud for ' + app.name);
      await scenario('ok'); fill('me'); await click(0); ok('username alone means the usual fork', calls.some(x => x.body.git_remote_url === `https://github.com/me/${app.fork}.git`));
      for (const [m, re] of [['noapp', app.firstTime ? new RegExp(`no ${app.name} app in Test \\(ABCDE12345\\) yet`) : /There is no app/], ['otherflow', /set up some other way/], ['issues', /Apple refuses/], ['noconnect', /Connect GitHub/]]) {
        await scenario(m); fill(); await click(0); ok(m, re.test(text()) && made().length === 0 && buttons()[1].hidden);
      }
      await scenario('exists'); fill(); await click(0);
      ok('already set up offers a build', /already set up/.test(text()) && made().length === 0 && buttons()[1].hidden && !buttons()[3].hidden);
      ok('links to the script in the fork', $().querySelector('a')?.href === `https://github.com/me/${app.fork}/blob/main/ci_scripts/ci_post_clone.sh`);
      await click(3); ok('starts one build', made().length === 1 && made()[0].m === 'PUT' && /^\/products\/p9\/builds\/[0-9a-f-]{36}$/.test(made()[0].p) && made()[0].body.workflowID === 'p0' && made()[0].body.branchName === 'main' && /Build started/.test(text()) && buttons()[3].hidden);
      await scenario('exists'); fill(); await click(0); counter = 20; await click(3); counter = 58;
      ok('raises the build number before a build', made().length === 2 && /next_build_number=58$/.test(made()[0].p) && made()[1].p.includes('/builds/') && /raised to 58/.test(text()));
      const look = async g => { await scenario('exists'); tester = true; groups = g; fill(); await click(0); };
      await look([G('g1'), G('out', false, false), G('few', false)]); ok('check says the group is missing, changes nothing', /do not go to your TestFlight group/.test(text()) && made().length === 0 && !buttons()[4].hidden);
      await click(4); const { post_actions: [post, ...more], ...rest } = flow, { post_actions, ...was } = old();
      ok('sends builds to the group that gets every build', made().length === 1 && !more.length && sent() === 'g1' && post.type === 'testFlight_internal' && post.deployment_config.archive_action_id === 'a1' && /^[0-9a-f-]{36}$/.test(post.id) && Array.isArray(post.deployment_config.testflight_deployment_ids.beta_tester_ids));
      ok('keeps the rest of the workflow', JSON.stringify(rest) === JSON.stringify(was)); ok('then offers a build', !buttons()[3].hidden && buttons()[4].hidden);
      calls.length = 0; await click(0); ok('a connected group needs nothing', /your group gets every build/.test(text()) && buttons()[4].hidden && made().length === 0);
      groups.push({ id: 'g2', attributes: { name: 'New', isInternalGroup: true, hasAccessToAllBuilds: true } }); await click(0); ok('names a new group, does not push it', /go to: Internal\. They do not go to: New\. Tap .* only if/.test(text()) && !/first\./.test(text()) && !buttons()[4].hidden); flow.post_actions.unshift({ id: 'n', type: 'notify' }); flow.post_actions[1].deployment_config.testflight_deployment_ids.beta_tester_ids = ['t']; await click(0); await click(4);
      const both = flow.post_actions[1].deployment_config.testflight_deployment_ids; ok('adds a group, keeps the others', flow.post_actions.length === 2 && flow.post_actions[0].id === 'n' && both.beta_group_ids.join() === 'g1,g2' && both.beta_tester_ids.join() === 't');
      await look([G('only', false)]); await click(4); ok('uses the only group', sent() === 'only');
      await look([G('a', false), G('b', false)]); ok('never picks between groups', /add the build there/.test(text()) && buttons()[4].hidden && made().length === 0 && !buttons()[3].hidden);
      await look([G('g1')]); failOnce = 'workflows-v15'; await click(4); ok('explains adding a build by hand', /HTTP 500/.test(text()) && /add the build there/.test(text()) && !flow.post_actions.length && !buttons()[3].hidden);
      await scenario('ok'); tester = true; groups = [G('g1')]; fill(); await click(0); await click(1); ok('a new setup connects the group', /your group gets every build/.test(text()) && sent() === 'g1' && flow.actions[0].id === flow.post_actions[0].deployment_config.archive_action_id);
      const go = async (script, b = 'main') => { window.SHORTCUT = { name: 'me', branch: b, script }; await scenario('exists'); tester = true; groups = [G('g1')]; await click(0); }, SETTING = app.setting || 'LOOP_AUTO_UPDATE', NEW = `#!/bin/sh\n${SETTING}\n${SETTING}`, silent = () => buttons()[5].hidden && !/Automatic updates/.test(text()) && !buttons()[3].hidden;
      const isOn0 = () => !flow.start_conditions.scheduled_branch && !flow.environment_variables.some(v => v.name === SETTING);
      asks.length = 0; await go(NEW);
      if (!app.automatic) ok('does not offer automatic updates', buttons()[5].hidden && !/Automatic updates/.test(text()));
      else {
        ok('offers automatic updates, changes nothing', /Automatic updates: off/.test(text()) && /Turn on/.test(buttons()[5].textContent) && !buttons()[5].hidden && made().length === 0); ok('names whose code it is', text().includes(`Apple builds ${app.from || "LoopKit's"} latest main every Sunday`) && (!app.from || !/LoopKit/.test(text())));
        counter = 20; const before = JSON.stringify(flow); await click(5); counter = 58; const w = flow.start_conditions.scheduled_branch, vars = flow.environment_variables;
        ok('builds that branch weekly', w.source.patterns.map(p => p.pattern + p.is_prefix).join() === 'mainfalse' && !w.source.is_all_match && w.schedule.frequency === 'weekly' && w.schedule.schedule.days.join() === 'sunday' && w.schedule.schedule.timezone.id === 'UTC');
        ok('every build uses the latest', vars.length === 2 && vars[0].id === 'v' && vars[1].name === SETTING && vars[1].value.plaintext === '1' && /^[0-9a-f-]{36}$/.test(vars[1].id));
        const { start_conditions: { scheduled_branch, ...starts }, environment_variables, ...rest } = flow, { start_conditions, environment_variables: v0, ...was } = old();
        ok('keeps the rest', JSON.stringify([starts, rest]) === JSON.stringify([start_conditions, was]) && made().length === 2); ok('raises the build number first', /next_build_number=58$/.test(made()[0].p)); ok('says who gets it', /every phone that uses your TestFlight/.test(text()));
        calls.length = 0; await click(0); ok('sees that they are on', /Automatic updates: on/.test(text()) && /Turn off/.test(buttons()[5].textContent) && made().length === 0);
        await click(5); ok('turns them off again, and warns', JSON.stringify(flow) === before && /may be older/.test(text()));
        flow.start_conditions.scheduled_branch = { mine: 1 }; const own = JSON.stringify(flow); await click(0); await click(5); ok("leaves someone's own schedule alone", /did not set up/.test(text()) && JSON.stringify(flow) === own);
        await go('#!/bin/sh'); ok('needs the new build script', app.quiet ? silent() : buttons()[5].hidden && /older build script/.test(text()) && !buttons()[3].hidden);
        if (app.quiet) { await go(NEW); await click(5); window.SHORTCUT.script = '#!/bin/sh'; $().remove(); await open(); await click(0); ok('updates that are on can be turned off, whatever the script', /Turn off/.test(buttons()[5].textContent) && !buttons()[5].hidden); await click(5); ok('and are off', isOn0()); }
        await go(NEW, 'dev'); await click(5); ok('works for dev', flow.start_conditions.scheduled_branch.source.patterns[0].pattern === 'dev');
        const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
        zones = { timezones: [{ id: 'Mars/Olympus' }, { id: here, name: 'Here Time' }] }; await go(NEW); await click(5); ok('3 AM is in the time zone of this browser', JSON.stringify(flow.start_conditions.scheduled_branch.schedule.schedule.timezone) === JSON.stringify({ id: here, name: 'Here Time' }));
        zones = { timezones: [{ id: 'Mars/Olympus' }] }; await go(NEW); await click(5); ok("or Apple's default, if Apple doesn't list it", flow.start_conditions.scheduled_branch.schedule.schedule.timezone.id === 'UTC'); zones = undefined;
        await go(NEW, 'mine'); ok('not offered for other branches', buttons()[5].hidden && !/Automatic updates/.test(text()));
        const fresh = async (script, b) => { window.SHORTCUT = { name: 'me', branch: b, script }; await scenario('ok'); tester = true; groups = [G('g1')]; await click(0); }, isOn = () => flow.start_conditions.scheduled_branch?.source.patterns[0].pattern + flow.environment_variables.filter(v => v.name === SETTING).length;
        await fresh(NEW, 'main'); ok('says a new setup will have them on', /Automatic updates will be on/.test(text()) && made().length === 0);
        await click(1); ok('a new setup has them on', isOn() === 'main1' && sent() === 'g1' && /Automatic updates: on/.test(text()) && /every phone that uses your TestFlight/.test(text()) && /Turn off/.test(buttons()[5].textContent) && !buttons()[3].hidden && !made().some(x => x.p.includes('/builds/')));
        await click(5); ok('and can turn them off', !flow.start_conditions.scheduled_branch && !flow.environment_variables.some(v => v.name === SETTING) && sent() === 'g1');
        await fresh(NEW, 'dev'); await click(1); ok('also for dev', isOn() === 'dev1');
        for (const [script, b] of [['#!/bin/sh', 'main'], [NEW, 'mine']]) { await fresh(script, b); const quiet = !/will be on/.test(text()); await click(1); ok(`sets up without them: ${b}, ${script.length > 9 ? 'new' : 'old'} script`, quiet && /Done\./.test(text()) && !flow.start_conditions.scheduled_branch && !buttons()[3].hidden); }
        ok('the shortcut looked, so the form does not', asks.length === 0);
        const mark = async (m, answer, b = 'main') => { delete window.SHORTCUT; hub = answer; asks.length = 0; await scenario(m); tester = true; groups = [G('g1')]; fill(); const f = $().querySelectorAll('input')[1]; f.value = b; f.dispatchEvent(new Event('input')); await click(0); };
        await mark('exists', null); ok('the bookmark explains if GitHub is unreachable', buttons()[5].hidden && (app.quiet ? silent() : /gave no answer/.test(text())) && !buttons()[3].hidden && !!$().querySelector('a'));
        await mark('exists', [403, 'rate limit']); ok('and if GitHub refuses', buttons()[5].hidden && (app.quiet ? silent() : /gave no answer/.test(text())) && !buttons()[3].hidden);
        await mark('exists', [200, NEW]); ok('the bookmark offers them', /found in your fork/.test(text()) && /Turn on/.test(buttons()[5].textContent) && !buttons()[5].hidden && made().length === 0 && !$().querySelector('a'));
        ok('asks GitHub only for the script', asks.join() === `https://api.github.com/repos/me/${app.fork}/contents/ci_scripts/ci_post_clone.sh?ref=main omit`);
        await click(5); ok('and turns them on', isOn() === 'main1');
        await mark('exists', [200, '#!/bin/sh']); ok('the bookmark needs the new script too', (app.quiet ? silent() : buttons()[5].hidden && /older build script.*then check again/.test(text())));
        hub = [200, NEW]; await click(0); ok('and sees a synced fork', !buttons()[5].hidden && /found in your fork/.test(text()));
        await mark('ok', [200, NEW], 'dev'); await click(1); ok('a new setup from the bookmark has them on', isOn() === 'dev1' && asks.every(a => a.includes('ref=dev ')));
        await mark('ok', [200, '#!/bin/sh']); await click(1); ok('but not with an old script', /Done\./.test(text()) && !flow.start_conditions.scheduled_branch);
        window.SHORTCUT = { name: 'other', branch: 'main', script: '#!/bin/sh' }; hub = [200, NEW]; asks.length = 0; await scenario('exists'); tester = true; groups = [G('g1')]; fill(); await click(0); ok('a changed username is looked up', asks.length === 1 && !buttons()[5].hidden);
      }
      { // every app: a fork without the script stops before anything is created
        delete window.SHORTCUT; hub = [404, '{"message":"Not Found"}']; await scenario('ok'); fill(); await click(0); ok('the bookmark stops without a build script', /has no build script/.test(text()) && /Then check again/.test(text()) && buttons()[1].hidden && !calls.length); hub = null;
      }
      delete window.SHORTCUT;
      const X = (id, name) => ({ id, attributes: { name, isInternalGroup: false } }), out1 = () => flow.post_actions?.find(a => a.type === 'testFlight_external'), kind = () => flow.actions[0].archive_config?.distribution_type, onlyInside = () => !out1() && !flow.locked && kind() === 'testFlightInternalOnly';
      const begin = async (m, g) => { await scenario(m); tester = true; groups = g; fill(); await click(0); };
      for (const [what, g] of [['no external group', [G('g1')]], ['an empty external group', [G('g1'), X('empty', 'Old')]]]) {
        await begin('ok', g); await click(1); ok(`${what}: internal only, no review`, onlyInside() && sent() === 'g1' && !/xternal|review/.test(text()) && buttons()[6].hidden);
        await begin('exists', g); await click(4); ok(`${what}: nothing offered`, !out1() && !flow.locked && !/xternal|review/.test(text()) && buttons()[6].hidden);
      }
      await begin('ok', [G('g1'), X('x1', 'Family'), X('empty', 'Old'), X('x2', 'Friends')]);
      ok('check says external testers are included, changes nothing', /also go to your external testers \(Family, Friends\)\. Apple reviews/.test(text()) && made().length === 0);
      await click(1); const e1 = out1();
      ok('a new setup sends builds to external testers too', kind() === 'testFlightExternalAndAppStore' && flow.locked === true && e1?.deployment_config.testflight_deployment_ids.beta_group_ids.join() === 'x1,x2' && e1.deployment_config.archive_action_id === flow.actions[0].id && /^[0-9a-f-]{36}$/.test(e1.id) && sent() === 'g1' && /get every build too/.test(text()) && !buttons()[3].hidden && !made().some(x => x.p.includes('/builds/')));
      await click(6); ok('and can stop that', !out1() && kind() === 'testFlightInternalOnly' && sent() === 'g1' && /internal testers only/.test(text()) && !buttons()[3].hidden);
      await begin('ok', [G('g1'), X('x1', 'Family')]); const send = window.JSON.stringify; JSON.stringify = (v, ...a) => { if (v?.post_actions?.some(p => p.type === 'testFlight_external')) failOnce = 'workflows-v15'; return send(v, ...a); }; await click(1); JSON.stringify = send;
      ok('the internal group still works if Apple refuses', /Done\./.test(text()) && /internal testers are not affected/.test(text()) && sent() === 'g1' && onlyInside() && !buttons()[3].hidden);
      await begin('exists', [G('g1'), X('x1', 'Family')]); await click(4); calls.length = 0; await click(0); const was1 = JSON.stringify(flow);
      ok('an existing setup is asked first', /\(Family\): do not get your builds/.test(text()) && /^Send/.test(buttons()[6].textContent) && !buttons()[6].hidden && made().length === 0);
      flow.post_actions.push({ id: 'n', type: 'notify' }); await click(6); ok('then sends them, keeps the rest', made().length === 1 && out1().deployment_config.testflight_deployment_ids.beta_group_ids.join() === 'x1' && flow.post_actions.length === 3 && sent() === 'g1' && flow.future.x === 1 && flow.environment_variables[0].id === 'v' && !/scheduled/.test(was1));
      calls.length = 0; await click(0); ok('sees that they get builds', /\(Family\): get every build too/.test(text()) && /^Stop/.test(buttons()[6].textContent) && made().length === 0);
      out1().deployment_config.testflight_deployment_ids.beta_tester_ids = ['own']; await click(6); ok("keeps external testers the form didn't add", out1()?.deployment_config.testflight_deployment_ids.beta_tester_ids.join() === 'own' && !out1().deployment_config.testflight_deployment_ids.beta_group_ids.length && kind() === 'testFlightExternalAndAppStore');
      if (app.automatic) {
        const NAMED = (id, name, inside = true) => ({ id, attributes: { name, isInternalGroup: inside, hasAccessToAllBuilds: id === 'g1' } }), three = () => [NAMED('g1', 'Me'), NAMED('g2', 'Test phone'), NAMED('x1', 'Family', false)];
        const to = f => f.post_actions.flatMap(a => a.deployment_config.testflight_deployment_ids.beta_group_ids).sort().join(), boxes = () => [...$().querySelectorAll('input[type=checkbox]')], tick = (...ids) => boxes().forEach(e => { e.checked = ids.includes(e.value); }), save = () => click(buttons().length - 1), sees = () => boxes().length && boxes()[0].getClientRects().length > 0;
        const use = async (b, script = NEW) => { window.SHORTCUT = { name: 'me', branch: b, script }; $()?.remove(); await open(); calls.length = 0; await click(0); };
        const start = async () => { window.SHORTCUT = { name: 'me', branch: 'main', script: NEW }; await scenario('ok'); tester = true; groups = three(); await click(0); await click(1); flow.environment_variables.push({ id: 's', name: 'SECRET', value: { redacted: 1 } }, { id: 'k', name: 'KEEP', value: { plaintext: 'y' } }); };
        await start(); await use('main'); ok('the branch in use is not offered separately', buttons()[7].hidden && !sees() && !/separately/.test(text()));
        const first = JSON.stringify(flow); await use('dev', '#!/bin/sh'); ok('an old dev branch must be synced first', buttons()[7].hidden && /sync the dev branch/.test(text()) && made().length === 0);
        await use('dev'); ok('offers dev separately, says who would get it now', /same people as main: Me, Family/.test(text()) && buttons()[7].textContent === 'Set up dev separately' && !buttons()[7].hidden && made().length === 0);
        groups[1].attributes.hasAccessToAllBuilds = true; await click(0); ok('does not suggest sending main to a new group', buttons()[4].hidden && !/do not go to your TestFlight group/.test(text()) && !buttons()[7].hidden && made().length === 0);
        await click(7); ok('nobody is chosen for you', sees() && boxes().length === 3 && !boxes().some(e => e.checked) && made().length === 0 && /Family \(external\)/.test($().innerText));
        await save(); ok('needs a choice', /at least one group/.test(text()) && made().length === 0 && sees());
        tick('g2'); await save(); const w2 = flow2?.start_conditions.scheduled_branch;
        ok('dev goes only to the chosen group', to(flow2) === 'g2' && flow2.actions[0].archive_config.distribution_type === 'testFlightInternalOnly' && !flow2.locked && !flow2.post_actions.some(a => a.type === 'testFlight_external') && flow2.post_actions[0].deployment_config.archive_action_id === flow2.actions[0].id && flow2.actions[0].id !== flow.actions[0].id);
        ok('dev has its own weekly build', w2.source.patterns[0].pattern === 'dev' && w2.schedule.schedule.days.join() === 'sunday' && flow2.name === 'TestFlight dev' && flow2.start_conditions.manual.branch.branch.patterns[0].pattern === 'dev' && !flow2.start_conditions.manual.branch.branch.is_all_match);
        ok('copies plain variables only', flow2.environment_variables.map(v => v.name).sort().join() === ['KEEP', SETTING].sort().join() && !flow2.environment_variables.some(v => v.id === 'k'));
        ok('main is not changed', JSON.stringify(flow) === first && !made().some(c => /workflows-v15\/p0/.test(c.p)) && /other workflow go to: Me, Family/.test(text()) && !/both/.test(text()));
        calls.length = 0; await click(3); ok('starts dev in its own workflow', made().length === 1 && made()[0].body.workflowID === 'p2' && made()[0].body.branchName === 'dev');
        await use('dev'); ok('check shows who gets dev', sees() && boxes().filter(e => e.checked).map(e => e.value).join() === 'g2' && /latest dev/.test(text()) && made().length === 0 && buttons()[4].hidden && buttons()[6].hidden && buttons()[7].hidden);
        await use('main'); ok('check shows who gets main', boxes().filter(e => e.checked).map(e => e.value).join() === 'g1,x1' && /from dev go to: Test phone/.test(text()) && made().length === 0);
        tick('x1'); const dev = JSON.stringify(flow2); await save(); ok('main can go to external testers only', to(flow) === 'x1' && flow.locked === true && flow.actions[0].archive_config.distribution_type === 'testFlightExternalAndAppStore' && JSON.stringify(flow2) === dev && flow.environment_variables.length === 3);
        calls.length = 0; await click(3); ok('starts main in the first workflow', made()[0].body.workflowID === 'p0' && made()[0].body.branchName === 'main');
        await use('dev'); tick('g2', 'x1'); await save(); ok('warns about a group that gets both', /Family gets both/.test(text()) && to(flow2) === 'g2,x1' && flow2.locked === true);
        await use('dev'); await click(5); ok('dev alone can stop weekly builds', !flow2.start_conditions.scheduled_branch && !!flow.start_conditions.scheduled_branch);
        await start(); await use('dev'); await click(7); tick('g2'); failOnce = 'configuration-options'; await save(); const half = /Stopped.*HTTP 500/.test(text()); await use('dev'); await click(5); ok('continues if the schedule fails', half && to(flow2) === 'g2' && flow2.start_conditions.scheduled_branch.source.patterns[0].pattern === 'dev');
        await start(); await use('dev'); await click(7); tick('g2'); failOnce = 'workflows-v15/p2'; await save(); ok('a refused workflow changes nothing', /Stopped.*HTTP 500/.test(text()) && !flow2 && !buttons()[0].disabled);
        delete window.SHORTCUT;
      }
      const macVision = { iosBuildsAvailableForAppleSiliconMac: true, iosBuildsAvailableForAppleVision: true }, phone = async () => { mac = vision = true; await scenario('ok'); tester = true; groups = [G('g1'), G('g2', false)]; Object.assign(groups[0].attributes, macVision); fill(); await click(0); };
      await phone(); ok('check leaves Mac and Vision Pro alone', turned().length === 0); await click(1); const g = groups[0].attributes;
      if (app.onlyPhones) {
        ok('turns off Mac and Vision Pro', !mac && !vision && !g.iosBuildsAvailableForAppleSiliconMac && !g.iosBuildsAvailableForAppleVision && g.hasAccessToAllBuilds && turned().length === 3 && /only for iPhone/.test(text()));
        await phone(); mac = false; delete groups[0].attributes.iosBuildsAvailableForAppleVision; await click(1); ok('changes only what is on', turned().map(c => c.p).sort().join() === '/iris/v1/betaGroups/g1,/iris/v1/visions/s');
        await phone(); refuse = true; await click(1); refuse = false; ok('setup finishes if Apple refuses that', /Done\./.test(text()) && /You can ignore this/.test(text()) && !buttons()[3].hidden);
      } else ok('leaves Mac and Vision Pro to other apps', turned().length === 0 && mac && vision && /Done\./.test(text()));
      await scenario('halfway'); fill(); await click(0); ok('notices a half-finished setup', /stopped halfway/.test(text()) && made().length === 0 && !buttons()[1].hidden && buttons()[3].hidden);
      await click(1); ok('finishes it without linking again', /Done\./.test(text()) && flow.actions[0].action_type === 'archive' && !made().some(x => /onboard-target|distribution-setup|builds/.test(x.p)));
      for (const [script, name, re] of [['#!/bin/sh', 'me', /found in your fork/], ['Not Found', 'me', /has no build script/], ['Not Found', 'other', /^(?!.*build script)/is], ['', 'me', /^(?!.*build script)/is]]) {
        window.SHORTCUT = { name, branch: 'main', script }; await scenario('exists'); const filled = $().querySelector('input').value === name; fill(); await click(0);
        ok(`shortcut: ${script || 'no answer'}, ${name}`, filled && re.test(text()) && buttons()[3].hidden === /has no/.test(re.source) && !!$().querySelector('a') === !/found|has no/.test(re.source));
      }
      delete window.SHORTCUT;
      await scenario('nolookup'); fill(); await click(0);
      ok('asks for the build number if the lookup fails', /Could not look up/.test(text()) && $().querySelectorAll('label')[3].style.display === 'block' && made().length === 0);
      fill(undefined, '0'); await click(0); await click(1); ok('leaves a first build number alone', !made().some(x => /next_build_number/.test(x.p)) && /Done\./.test(text()));
      await scenario('nolookup'); fill(); await click(0); fill(undefined, '80'); await click(0); await click(1); ok('uses the number entered', made().some(x => /next_build_number=81$/.test(x.p)) && /Done\./.test(text()));
      await scenario('noconnect'); fill(); await click(0);
      ok('connect link', /username above is right/.test(text()) && $().querySelector('a')?.href === 'https://example.com/repo-connect');
      await scenario('nolink'); fill(); await click(0); ok('no connect link', /gave no link/.test(text()) && !$().querySelector('a'));
      await scenario('signedout'); ok('signedout', /signed out/.test(text()));
      await scenario('ok'); fill('not a name'); await click(0); ok('bad fork name', /GitHub username/.test(text()) && calls.length === 0);
      for (const step of ['workflows-v15', 'distribution-setup', 'next-build-number']) {
        await scenario('ok'); fill(); await click(0); failOnce = step; await click(1);
        const stopped = /HTTP 500/.test(text()) && /Check again/.test(text()); await click(0); await click(1);
        ok('continues after ' + step + ' fails', stopped && /Done\./.test(text()) && made().filter(x => x.p === '/onboard-target').length === 1);
      }
      if (app.firstTime) {
        const name = v => { const e = $().querySelectorAll('input')[3]; if (v) { e.value = v; e.dispatchEvent(new Event('input')); } return e.value; };
        const group = () => calls.filter(c => /beta/.test(c.p));
        await scenario('noapp'); fill(); await click(0); ok('warns people who already have the app', /already have .* in TestFlight, don't continue/.test(text()) && made().length === 0 && buttons()[1].hidden); ok('suggests an app name', name() === app.name + ' ABCDE12345' && $().querySelectorAll('label')[4].style.display === 'block');
        await click(0); ok('check still creates nothing', made().length === 0 && text().includes(`will be created as ${app.name} ABCDE12345`) && !buttons()[1].hidden && /^Create a new app/.test(buttons()[1].textContent));
        await click(1); const d = made().find(x => x.p.endsWith('/distribution-setup'))?.body;
        ok('creates the app', d?.app_name === app.name + ' ABCDE12345' && d.bundle_id === app.bundle && d.sku && d.primary_locale === 'en-US' && made()[0].p === '/iris/v1/apps' && made()[0].body.data.attributes.bundleId === app.bundle && /App: created/.test(text()) && !made().some(x => /next_build_number/.test(x.p)) && flow.actions[0].action_type === 'archive' && /Done\./.test(text()));
        ok('offers TestFlight, does not do it', !buttons()[2].hidden && !buttons()[3].hidden && group().length === 0);
        await click(2); ok('and connects the new group', sent() === 'g1'); ok('adds only this person', group().length === 2 && group()[0].body.data.attributes.isInternalGroup && group()[0].body.data.relationships.app.data.id === '9' && group()[1].body.data.attributes.email === 'someone@example.com' && /you are in the group/.test(text()) && !buttons()[3].hidden && buttons()[2].hidden);
        await click(0); ok('group is offered once', buttons()[2].hidden && !buttons()[3].hidden);
        await scenario('noapp'); fill(); await click(0); await click(0); unlisted = 1; await click(1); await wait(3500); ok('waits for Apple to list the app', /App: created/.test(text()) && /Done\./.test(text()) && made().filter(x => x.p === '/iris/v1/apps').length === 1); unlisted = 0;
        await scenario('noapp'); fill(); await click(0); name('Taken'); await click(0); await click(1); ok('name taken', /name is already being used/.test(text()) && !made().some(x => x.p === '/onboard-target'));
        name('Free'); await click(0); await click(1); ok('another name continues', /Done\./.test(text()) && made().filter(x => x.p === '/onboard-target').length === 1);
        await scenario('company'); fill(); await click(0); await click(0); await click(1);
        ok('links to the agreement', /accept an agreement/.test(text()) && $().querySelector('a')?.href === 'https://localhost/business');
        ok('asks for a company name', /companyName/.test(text()) && $().querySelectorAll('label')[5].style.display === 'block' && $().querySelectorAll('input')[4].value === 'Test');
        await click(0); await click(1); ok('company name continues', /Done\./.test(text()) && calls.filter(x => x.p === '/iris/v1/apps').at(-1).body.data.attributes.companyName === 'Test');
        await scenario('exists'); mode = 'notester'; product = { linked: true }; fill(); await click(0); await click(2); ok('explains adding yourself by hand', /by hand/.test(text()) && !buttons()[3].hidden);
        mode = 'exists'; await click(0); await click(2); ok('an empty group is used, not made again', /you are in the group/.test(text()) && group().filter(x => x.p === '/iris/v1/betaGroups').length === 1);
        await scenario('exists'); fill(); await click(0); mode = 'team'; await click(2); ok('finds the signed-in person on a team', group().at(-1).body.data.attributes.email === 'someone@example.com');
      } else { await scenario('exists'); fill(); await click(0); ok('never touches TestFlight groups', buttons()[2].hidden && !/Nobody is in TestFlight/.test(text())); }
      await scenario('ok'); fill(); await click(0);
    } catch (e) { out.push('FAIL ' + e.stack); }
    fetch('/result', { method: 'POST', body: app.name + ', ' + navigator.userAgent + '\n' + out.join('\n') + '\n' + (document.documentElement.scrollWidth <= innerWidth ? 'pass' : 'FAIL') + ' fits width ' + innerWidth });
  })();
}
// Stand-in for Apple's developer site: refuses changes without the latest token, as Apple does.
function devPage(mark, app) {
  const out = [], ok = (name, pass) => out.push((pass ? 'pass ' : 'FAIL ') + name), T = 'ABCDE12345', main = app.main, count = Object.keys(app.caps).length, isReady = () => text().includes(`ready for ${app.name}.`);
  let ids, groups, writes, failOnce, signedOut, n = 0, token = '0';
  const reply = (s, b) => { token = String(++n); return new Response(b === undefined ? null : JSON.stringify(b), { status: s, headers: { csrf: token, csrf_ts: 't' + token } }); };
  const real = window.fetch; window.alert = m => out.push('FAIL alert ' + m);
  const mock = async (url, o) => {
    const p = url.replace(location.origin + '/services-account', ''), type = o.headers['Content-Type'], how = o.headers['X-HTTP-Method-Override'] || o.method;
    if (!url.startsWith(location.origin + '/services-account/')) out.push('FAIL contacted ' + url);
    if (signedOut) return reply(401);
    const f = /form/.test(type) ? Object.fromEntries(new URLSearchParams(o.body)) : JSON.parse(o.body);
    if (p.endsWith('listTeams.action')) return reply(200, { resultCode: 0, teams: [{ teamId: T, name: 'Test' }] });
    if (p.endsWith('listApplicationGroups.action')) return reply(200, { resultCode: 0, applicationGroupList: groups });
    if (how === 'GET' && p === '/v1/bundleIds') return reply(200, { data: ids.map(i => ({ id: i.id, attributes: { identifier: i.identifier } })) });
    const one = ids.find(i => p === '/v1/bundleIds/' + i.id);
    if (how === 'GET') return reply(200, { data: { id: one.id, attributes: { identifier: one.identifier, name: one.name, permissions: { x: 1 }, '~x': 1 } }, included: Object.entries(one.caps).map(([id, g]) => ({ type: 'bundleIdCapabilities', attributes: { enabled: true }, relationships: { capability: { data: { id } }, ...(g.length && { appGroups: { data: g.map(id => ({ type: 'appGroups', id })) } }) } })) });
    writes.push({ how, p, f });
    if (o.headers.csrf !== token) { out.push('FAIL old token for ' + p); return reply(403); }
    if (failOnce === how) { failOnce = null; return reply(500, 'boom'); }
    if (p.endsWith('addApplicationGroup.action')) { if (f.name === '' ) return reply(200, { resultCode: 35, userString: 'bad' }); groups.push({ identifier: f.identifier, name: f.name, applicationGroup: 'G' + groups.length }); return reply(200, { resultCode: 0 }); }
    if (how === 'POST' && p === '/v1/bundleIds') { const a = f.data.attributes; if (f.teamId || a.platform !== 'IOS' || a.teamId !== T) out.push('FAIL create body'); ids.push({ id: 'I' + ids.length, identifier: a.identifier, name: a.name, caps: { IN_APP_PURCHASE: [] } }); return reply(201, {}); }
    if (how === 'PATCH') { const a = f.data.attributes; if (a.permissions || a['~x'] || a.name !== one.name || a.teamId !== T) out.push('FAIL patch body'); for (const c of f.data.relationships.bundleIdCapabilities.data) one.caps[c.relationships.capability.data.id] = (c.relationships.appGroups?.data || []).map(g => g.id); return reply(200, {}); }
    out.push('FAIL unexpected ' + how + ' ' + p); return reply(400);
  };
  Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', { get: () => ({ fetch: mock }) });
  const wait = ms => new Promise(r => setTimeout(r, ms)), $ = () => document.getElementById('loop-ids'), b = () => $().querySelectorAll('button'), text = () => $().querySelector('[style*="overflow-wrap"]').innerText;
  const start = async (i = [], g = []) => { ids = i; groups = g; writes = []; failOnce = null; $()?.remove(); location.href = mark; for (let k = 0; k < 40 && !($() && !b()[0].disabled); k++) await wait(50); };
  const click = async i => { b()[i].click(); await wait(300); };
  (async () => {
    try {
      signedOut = false; await start(); ok('App Store Connect form stays away', !document.getElementById('loop-xcc'));
      await click(0); ok('check creates nothing', writes.length === 0 && (text().match(/missing/g) || []).length === count + 1 && !b()[1].hidden);
      await click(1); const caps = s => Object.keys(ids.find(i => i.identifier === main + s).caps).filter(c => c !== 'IN_APP_PURCHASE').sort().join();
      ok('App Group', groups.length === 1 && groups[0].identifier === app.group);
      ok('every identifier', ids.length === count && Object.entries(app.caps).every(([s, c]) => caps(s) === c));
      ok('linked to the App Group', ids.every(i => !i.caps.APP_GROUPS || i.caps.APP_GROUPS.join() === 'G0')); ok('says what is next', text().includes(`ready for ${app.name}. Next, open App Store Connect`));
      const before = writes.length; await click(0); ok('a second check finds nothing to do', isReady() && b()[1].hidden && writes.length === before);
      const mine = { id: 'X1', identifier: main, name: 'My own name', caps: { APP_GROUPS: ['OTHER'], HEALTHKIT: [], SIRIKIT: [], PUSH_NOTIFICATIONS: [], NFC_TAG_READING: [], ICLOUD: [] } }, stranger = { id: 'X2', identifier: 'com.other.app', name: 'Other', caps: {} };
      await start([mine, stranger], [{ identifier: 'group.other', applicationGroup: 'OTHER' }]); await click(0); ok('names what is missing', text().split('\n').some(l => l.trim() === `${app.name}: needs ${app.needs}`)); await click(1);
      ok('adds to an existing identifier and keeps the rest', mine.caps.APP_GROUPS.join() === 'OTHER,G1' && app.caps[''].split(',').every(c => c in mine.caps) && 'ICLOUD' in mine.caps && mine.name === 'My own name' && ids.length === count + 1);
      ok('leaves other apps alone', !Object.keys(stranger.caps).length && !writes.some(w => w.p.includes('X2') || w.how === 'DELETE' || /delete/i.test(w.p)));
      for (const how of ['POST', 'PATCH']) { await start(); await click(0); failOnce = how; await click(1); const stopped = /Stopped.*HTTP 500/.test(text()); await click(0); await click(1); ok(`continues after ${how} fails`, stopped && ids.length === count && groups.length === 1 && isReady()); }
      signedOut = true; await start(); ok('signed out', /signed out/.test(text()) && !/Check again/.test(text()));
      signedOut = false; await start(); await click(0);
    } catch (e) { out.push('FAIL ' + e.stack); }
    real('/result', { method: 'POST', body: `Apple's developer site for ${app.name}, ` + navigator.userAgent + '\n' + out.join('\n') + '\n' + (document.documentElement.scrollWidth <= innerWidth ? 'pass' : 'FAIL') + ' fits width ' + innerWidth });
  })();
}
const devHtml = key => `<!DOCTYPE html><meta name="viewport" content="width=device-width, initial-scale=1"><title>t</title><body><script>(${devPage})(${JSON.stringify(onDeveloperSite(developer[key].mark)).replace(/</g, '\\u003c')}, ${JSON.stringify(developer[key])})</script>`;
const html = key => `<!DOCTYPE html><meta name="viewport" content="width=device-width, initial-scale=1"><title>t</title><body><script>(${page})(${JSON.stringify(bookmark(key)).replace(/</g, '\\u003c')}, ${JSON.stringify(expected[key])})</script>`;
createServer((q, s) => {
  if (q.url === '/result') { let b = ''; q.on('data', d => b += d).on('end', () => { console.log(b + '\n'); s.end(); }); return; }
  const key = q.url.slice(1); s.setHeader('content-type', 'text/html; charset=utf-8');
  s.end(developer[key] ? devHtml(key) : expected[key] ? html(key) : [...Object.keys(expected), ...Object.keys(developer)].map(k => `<p><a href="/${k}">${k}</a>`).join(''));
}).listen(Number(process.argv[2] || 8765), 'localhost');
