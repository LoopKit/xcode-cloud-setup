// Sets up Xcode Cloud for a {{name}} fork from a signed-in App Store Connect page. No Mac or Xcode needed.
// It runs inside the page, so the sign-in never leaves the browser. "Check" creates nothing.
// The calls are the ones Xcode makes, found by EJM0 (nightscout/Trio#1914). Apple does not document them and can change them.
(() => {
  const HOST = 'appstoreconnect.apple.com';
  const NAME = '{{name}}', CONTAINER = '{{container}}', SCHEME = '{{scheme}}', MIN_IOS = '{{minIOS}}';
  const FIRST_TIME = {{firstTime}}; // may create the app and a TestFlight group; identifiers.js has done the part before it
  const ONLY_PHONES = {{onlyPhones}}; // turn off Mac and Vision Pro for this app
  const AUTOMATIC = {{automatic}}; // offer automatic updates, which need LOOP_AUTO_UPDATE in the app's build script
  if (FIRST_TIME && location.hostname === 'developer.apple.com') return;

  // What the shortcut asked for and found on GitHub. The bookmark has none of this.
  const given = typeof SHORTCUT === 'undefined' ? {} : SHORTCUT;

  // App Store Connect's pages replace window.fetch, and theirs fails or hangs on some of these requests. An empty frame has the browser's own.
  let frame;
  const request = (url, options, seconds = 30) => {
    const own = frame?.contentWindow?.fetch ? frame.contentWindow : window, stop = new AbortController();
    let timer;
    const late = new Promise((_, fail) => { timer = setTimeout(() => { stop.abort(); fail(new Error('no answer after ' + seconds + ' seconds')); }, seconds * 1000); });
    return Promise.race([own.fetch(new URL(url, location.origin).href, { ...options, signal: stop.signal }), late]).finally(() => clearTimeout(timer));
  };

  async function api(method, path, body, okMissing) {
    const response = await request('/ci/api' + path, {
      method, credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).catch(e => { throw new Error(`${method} ${path.replace(/^\/teams\/[^/]+/, '').split('?')[0]}: ${e.message}`); });
    const text = await response.text();
    if (okMissing && response.status === 404) return null;
    if (response.status === 401) throw new Error('You are signed out. Sign in to App Store Connect, then run this again.');
    if (!response.ok) throw new Error(`${method} ${path.replace(/^\/teams\/[^/]+/, '').split('?')[0]}: HTTP ${response.status} ${text.slice(0, 300)}`);
    if (!text) return null;
    try { return JSON.parse(text); } catch { throw new Error(`${method} ${path.replace(/^\/teams\/[^/]+/, '')}: Apple's answer was not in the expected form.`); }
  }

  function need(value, what) {
    if (value === undefined || value === null || value === '') throw new Error(`Apple's answer had no ${what}. Apple may have changed something.`);
    return value;
  }

  // The highest build number uploaded for this app, read the way the App Store Connect website does, or null if that fails.
  async function highestBuild(bundle) {
    const get = async path => {
      const response = await request('/iris/v1' + path, { credentials: 'same-origin', headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' } }, 15);
      if (!response.ok) throw new Error(String(response.status));
      return (await response.json()).data;
    };
    try {
      const app = (await get(`/apps?filter[bundleId]=${encodeURIComponent(bundle)}&limit=50`)).find(a => a.attributes.bundleId === bundle);
      const numbers = (await get(`/builds?filter[app]=${encodeURIComponent(app.id)}&sort=-uploadedDate&limit=200`)).map(b => parseInt(b.attributes.version, 10));
      return numbers.some(Number.isNaN) ? null : Math.max(0, ...numbers);
    } catch { return null; }
  }

  // The website's own calls for TestFlight. Callers explain how to do it by hand if one fails.
  async function website(method, path, body) {
    const response = await request(path, { method, credentials: 'same-origin', body: body && JSON.stringify(body), headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' } });
    const text = await response.text();
    if (!response.ok) {
      let errors = []; try { errors = JSON.parse(text).errors || []; } catch { /* not JSON */ }
      const said = errors.flatMap(e => [e, ...Object.values(e.meta?.associatedErrors || {}).flat()]).map(e => [e.detail || e.title || e.code, e.source?.pointer].filter(Boolean).join(' ')).join('; ');
      throw new Error(`HTTP ${response.status} ${said || text.slice(0, 300)}`);
    }
    return text ? JSON.parse(text) : null;
  }
  const appID = async bundle => need((await website('GET', `/iris/v1/apps?filter[bundleId]=${encodeURIComponent(bundle)}&limit=50`)).data.find(a => a.attributes.bundleId === bundle)?.id, 'app');
  // The internal TestFlight group to use, and whether anyone is in it.
  const findGroup = async app => {
    const groups = (await website('GET', `/iris/v1/betaGroups?filter[app]=${encodeURIComponent(app)}&limit=50`)).data.filter(g => g.attributes.isInternalGroup);
    for (const { id } of groups) if ((await website('GET', `/iris/v1/betaGroups/${id}/betaTesters?limit=1`)).data.length) return { id, used: true };
    return { id: groups[0]?.id, used: false };
  };

  // The groups that should get every build: the ones set to, or the only one there is. Never a choice between several.
  const groupsForBuilds = async app => {
    const groups = (await website('GET', `/iris/v1/betaGroups?filter[app]=${encodeURIComponent(app)}&limit=50`)).data.filter(g => g.attributes.isInternalGroup);
    const every = groups.filter(g => g.attributes.hasAccessToAllBuilds);
    return (every.length ? every : groups.length === 1 ? groups : []).map(g => g.id);
  };

  // TestFlight's "automatic distribution" skips builds from Xcode Cloud, so the workflow itself must send them to the groups.
  // Returns whether anything was missing. Changes the workflow only if `save` is true, and keeps everything else in it.
  async function sendToGroups({ base, product, app }, save, extra = []) {
    const groups = [...new Set([...await groupsForBuilds(app), ...extra])];
    if (!groups.length) throw new Error('there is no TestFlight group to choose');
    const path = `${base}/products/${product}/workflows-v15/${workflowID(product)}`, content = need((await api('GET', path))?.content, 'workflow');
    const archive = need(content.actions?.find(a => a.action_type === 'archive')?.id, 'archive step'), posts = need(content.post_actions, 'list of steps after a build');
    const mine = posts.find(a => a.type === 'testFlight_internal' && a.deployment_config?.archive_action_id === archive);
    const ids = mine?.deployment_config.testflight_deployment_ids, has = ids?.beta_group_ids || [];
    if (groups.every(g => has.includes(g))) return false;
    if (!save) return true;
    const post = { ...(mine || { id: uuid(), name: 'TestFlight Internal Testing - iOS', type: 'testFlight_internal' }),
      deployment_config: { ...mine?.deployment_config, archive_action_id: archive, testflight_deployment_ids: { beta_tester_ids: [], ...ids, beta_group_ids: [...new Set([...has, ...groups])] } } };
    await api('PUT', path, { ...content, post_actions: mine ? posts.map(a => a === mine ? post : a) : [...posts, post] });
    return true;
  }

  // External TestFlight groups that people are in. Without one, builds stay for internal testing only, and Apple reviews nothing.
  const outsideGroups = async app => {
    const groups = (await website('GET', `/iris/v1/betaGroups?filter[app]=${encodeURIComponent(app)}&limit=50`)).data.filter(g => g.id && g.attributes.isInternalGroup === false), used = [];
    for (const { id, attributes } of groups) if ((await website('GET', `/iris/v1/betaGroups/${id}/betaTesters?limit=1`)).data.length) used.push({ id, name: attributes.name || 'External' });
    return used;
  };

  // Sends every build to those groups too, after Apple's review, or stops that. Returns whether they get every build.
  // Such builds can't be "internal testing only", and Apple wants the workflow locked: only Admins and App Managers can change it or start it.
  async function sendOutside({ base, product, outside }, on) {
    const path = `${base}/products/${product}/workflows-v15/${workflowID(product)}`, content = need((await api('GET', path))?.content, 'workflow'), ids = outside.map(g => g.id);
    const archive = need(content.actions?.find(a => a.action_type === 'archive'), 'archive step'), posts = need(content.post_actions, 'list of steps after a build');
    const mine = posts.find(a => a.type === 'testFlight_external' && a.deployment_config?.archive_action_id === archive.id), to = { beta_tester_ids: [], beta_group_ids: [], ...mine?.deployment_config.testflight_deployment_ids };
    if (on === undefined) return ids.every(id => to.beta_group_ids.includes(id));
    to.beta_group_ids = [...to.beta_group_ids.filter(id => !ids.includes(id)), ...(on ? ids : [])];
    const post = (to.beta_group_ids.length || to.beta_tester_ids.length) && { ...(mine || { id: uuid(), name: 'TestFlight External Testing - iOS', type: 'testFlight_external' }), deployment_config: { ...mine?.deployment_config, archive_action_id: archive.id, testflight_deployment_ids: to } };
    const actions = content.actions.map(a => a === archive ? { ...a, archive_config: { ...a.archive_config, distribution_type: post ? 'testFlightExternalAndAppStore' : 'testFlightInternalOnly' } } : a);
    await api('PUT', path, { ...content, locked: post ? true : content.locked, actions, post_actions: [...posts.filter(a => a !== mine), ...(post ? [post] : [])] });
    return on;
  }

  // Xcode Cloud counts by itself and doesn't see GitHub's builds, and TestFlight refuses a number it has seen. Only ever raises the number.
  async function raiseNumber({ base, product, bundle }, log) {
    const path = `${base}/products/${product}/next-build-number`, highest = await highestBuild(bundle), next = (await api('GET', path).catch(() => null))?.next_build_number;
    if (highest === null || !next) { log('Could not compare build numbers. If you have built with GitHub since your last Xcode Cloud build, TestFlight may refuse the next one.'); return; }
    if (next > highest) return;
    await api('PUT', `${path}?next_build_number=${highest + 1}`);
    log(`Next build number: raised to ${highest + 1}`);
  }

  // Automatic updates are a weekly schedule, and a variable that makes every build of the workflow use LoopKit's latest code.
  // Returns the branch they are on for, or ''. With `on`, turns them on for the plan's branch or off, and keeps the rest of the workflow.
  const LATEST = 'LOOP_AUTO_UPDATE';
  async function automatic({ base, product, branch }, on) {
    const path = `${base}/products/${product}/workflows-v15/${workflowID(product)}`, content = need((await api('GET', path))?.content, 'workflow');
    const all = need(content.environment_variables, 'list of variables'), { scheduled_branch: weekly, ...starts } = need(content.start_conditions, 'start conditions');
    const others = all.filter(v => v.name !== LATEST), ours = others.length < all.length, now = ours && weekly ? weekly.source?.patterns?.[0]?.pattern || '' : '';
    if (on === undefined) return now;
    if (weekly && !ours) throw new Error('this workflow already has a schedule that this form did not set up');
    if (on) {
      const timezone = need((await api('GET', `${base}/configuration-options-v9`))?.default_timezone, 'time zone');
      starts.scheduled_branch = { source: { kind: 'branch', is_all_match: false, patterns: [{ pattern: branch, is_prefix: false }] }, schedule: { frequency: 'weekly', schedule: { days: ['sunday'], hour: 3, minute: 0, timezone } } };
      others.push({ id: uuid(), name: LATEST, value: { plaintext: '1' } });
    }
    await api('PUT', path, { ...content, start_conditions: starts, environment_variables: others });
    return on ? branch : '';
  }

  // Tells Apple that this app is not for Macs or Vision Pro: its App Store switches, and those of its TestFlight groups.
  // Apple turns them all on by itself, then emails about every build that the app can't work there. Returns whether any was on.
  async function onlyPhones(app) {
    const switches = { iosAppToMacAppStoreOptInSetting: 'isOptedInToDistributeIosAppOnMacAppStore', iosAppToAppStoreOnVisionOsOptInSetting: 'isOptedInToDistributeIosAppToAppStoreOnVisionOs' };
    const { data, included = [] } = await website('GET', `/iris/v1/apps/${app}?include=${Object.keys(switches).join()}`), found = [];
    for (const [name, attribute] of Object.entries(switches)) {
      const { type, id } = data.relationships?.[name]?.data || {}, setting = included.find(i => i.type === type && i.id === id);
      if (setting?.attributes?.[attribute] === true) found.push({ type, id, attributes: { [attribute]: false } });
    }
    for (const { id, attributes: a } of (await website('GET', `/iris/v1/betaGroups?filter[app]=${encodeURIComponent(app)}&limit=50`)).data) {
      const on = ['iosBuildsAvailableForAppleSiliconMac', 'iosBuildsAvailableForAppleVision'].filter(k => a[k] === true);
      if (on.length) found.push({ type: 'betaGroups', id, attributes: Object.fromEntries(on.map(k => [k, false])) });
    }
    for (const item of found) await website('PATCH', `/iris/v1/${item.type}/${item.id}`, { data: item });
    return found.length > 0;
  }

  // Puts the signed-in person in a TestFlight group that gets every build. The address stays between this page and Apple.
  async function addMe(app, log) {
    const people = (await website('GET', '/iris/v1/users?limit=200')).data.map(({ attributes: a }) => ({ email: [a.email, a.username].find(x => /@/.test(x || '')), firstName: a.firstName, lastName: a.lastName })).filter(p => p.email);
    // With more than one person on the team, look for the one this page is signed in as.
    const setup = people.length > 1 ? JSON.stringify(await website('GET', '/users/current/setup')).toLowerCase() : '';
    const mine = people.length > 1 ? people.filter(p => setup.includes('"' + p.email.toLowerCase() + '"')) : people;
    if (mine.length !== 1) throw new Error('could not tell which team member you are');
    let { id } = await findGroup(app);
    if (!id) {
      id = need((await website('POST', '/iris/v1/betaGroups', { data: { type: 'betaGroups', attributes: { name: '{{name}}', isInternalGroup: true, hasAccessToAllBuilds: true }, relationships: { app: { data: { type: 'apps', id: app } } } } }))?.data?.id, 'group ID');
      log('TestFlight group: created');
    }
    await website('POST', '/iris/v1/betaTesters', { data: { type: 'betaTesters', attributes: mine[0], relationships: { betaGroups: { data: [{ type: 'betaGroups', id }] } } } });
    log('TestFlight: you are in the group');
    return id;
  }

  // What App Store Connect's own New App button does. Linking the workflow to an app that does not exist fails with "Cannot register the product".
  const createApp = ({ name, primary_locale: locale, sku, company }, bundle) => {
    const ref = (type, id) => ({ data: [{ type, id: '${new-' + id + '}' }] }), made = (type, id, rest) => ({ type, id: '${new-' + id + '}', ...rest });
    return website('POST', '/iris/v1/apps', {
      data: { type: 'apps', attributes: { sku, primaryLocale: locale, bundleId: bundle, ...(company && { companyName: company }) },
        relationships: { appStoreVersions: ref('appStoreVersions', 'appStoreVersion'), appInfos: ref('appInfos', 'appInfo') } },
      included: [
        made('appStoreVersions', 'appStoreVersion', { attributes: { versionString: '1.0', platform: 'IOS' }, relationships: { appStoreVersionLocalizations: ref('appStoreVersionLocalizations', 'appStoreVersionLocalization') } }),
        made('appStoreVersionLocalizations', 'appStoreVersionLocalization', { attributes: { locale } }),
        made('appInfos', 'appInfo', { relationships: { appInfoLocalizations: ref('appInfoLocalizations', 'appInfoLocalization') } }),
        made('appInfoLocalizations', 'appInfoLocalization', { attributes: { locale, name } })],
    });
  };

  const listTeams = async () => (await api('GET', '/teams-v2')).filter(t => t.wwdr_team_id);

  const workflowID = product => product.slice(0, -1) + (product.endsWith('0') ? 1 : 0); // the same ID every time, so a second run finds it

  // Starts a build of the branch. It goes to TestFlight when it succeeds.
  const startBuild = ({ base, product, branch }) => api('PUT', `${base}/products/${product}/builds/${uuid()}`, { workflowID: workflowID(product), branchName: branch, clean: true });

  // Looks everything up and creates nothing. `madeProduct` is a product this page created before a later step failed.
  async function check({ team, repo, branch, lastBuild, appName, company }, log, madeProduct) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Enter your GitHub username. If you renamed your fork, enter username/name-of-fork.');
    if (!branch) throw new Error('Enter the branch to build.');
    const base = '/teams/' + need(team.id, 'team ID'), bundle = `{{bundle}}`;

    const asked = repo === `${given.name}/{{fork}}` && branch === given.branch; // the fields may have been changed since
    if (asked && given.script === 'Not Found') throw new Error(`GitHub has no build script in ${repo}, branch ${branch}, so a build would fail. {{noScript}} Then close this form and run the shortcut again.`);
    const hasScript = asked && given.script.startsWith('#!');
    if (hasScript) log('Build script: found in your fork');

    let app = await api('GET', `${base}/apps/find?bundle_id=${encodeURIComponent(bundle)}`, undefined, true);
    const newApp = !app;
    if (newApp && !FIRST_TIME) throw new Error(`There is no app ${bundle} in App Store Connect yet. Create it first, as for the GitHub build.`);
    if (newApp && !appName) throw Object.assign(new Error(`There is no {{name}} app in ${team.name || 'this team'} (${team.wwdr_team_id}) yet. If you already have {{name}} in TestFlight, don't continue: choose the team you build it with above, or sign in with that Apple Account. If this is your first {{name}}, check the app name above, then check again. Nothing is created until you tap the green button.`), { askName: `{{name}} ${team.wwdr_team_id}` });
    if (newApp) app = { name: appName, primary_locale: 'en-US', sku: bundle, company };
    log(newApp ? `App: will be created as ${app.name}` : `App: ${need(app.name, 'app name')}`);

    let highest = newApp ? 0 : await highestBuild(bundle);
    if (highest === null) {
      if (!/^\d+$/.test(lastBuild)) throw Object.assign(new Error('Could not look up your last build number. Enter the highest one shown in TestFlight, or 0 if there is none, then check again.'), { askBuild: true });
      highest = Number(lastBuild);
    }
    log(`Highest build number in TestFlight: ${highest}`);

    const { items } = await api('GET', `${base}/products-v5?limit=100`);
    const linked = items.find(p => p.bundle_id === bundle);
    let product = linked?.id;
    if (linked) {
      const flow = await api('GET', `${base}/products/${product}/workflows-v15/${workflowID(product)}`, undefined, true);
      if (!flow) throw new Error('This app already has Xcode Cloud, set up some other way. Nothing was changed.');
      // A run that stopped after linking the app leaves the first version of the workflow, which sends nothing to TestFlight.
      const text = JSON.stringify(flow), halfway = /"action_type":"build"/i.test(text) && !/"action_type":"archive"/i.test(text);
      if (!halfway) return { ready: true, base, repo, bundle, branch, hasScript, product };
      log('Xcode Cloud: setup stopped halfway last time, and will continue');
    } else if (madeProduct?.bundle === bundle && madeProduct.repo === repo) product = madeProduct.id;
    else product = items.find(p => p.name === NAME && !p.app_id)?.id; // left by a run that stopped before linking

    const git = `https://github.com/${repo}.git`;
    const found = await api('POST', `${base}/setup-flow/scm-repositories`, { repositories: [{ git_clone_url: git, desired_permissions: 'admin' }] }, true);
    const handle = found?.[0]?.repo_handle;
    if (!handle) {
      // Ask for a link made for this repository, as Xcode does. The team's general scm_setup_link fails with "Missing Session Token".
      const flow = await api('GET', `${base}/setup-flow/scm-providers?${new URLSearchParams({ git_clone_url: git, redirectAfterSuccessUri: `https://${HOST}/apps`, desired_permissions: 'admin' })}`);
      if (!/^https:\/\//.test(flow?.web_url || '')) throw new Error(`Xcode Cloud can't see ${repo}, and Apple gave no link to connect it (state: ${flow?.state || 'none'}).`);
      throw Object.assign(new Error(`Xcode Cloud can't see ${repo} yet. First make sure the GitHub username above is right. If it is, connect GitHub for that repository only, then check again.`), { connect: flow.web_url });
    }
    const { issues } = await api('POST', `${base}/onboarding-preflight-v2`, { git_remote_url: git });
    if (need(issues, 'list of issues').length) throw new Error('Apple refuses the setup: ' + JSON.stringify(issues));
    log('GitHub: connected');
    return { base, repo, bundle, app, newApp, linked: !!linked, product, handle, branch, hasScript, nextBuild: highest + 1 };
  }

  const uuid = () => { // crypto.randomUUID is missing in older browsers
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('');
  };

  // Creates the product and the workflow, in Xcode's order. Starts no build.
  async function setUp(plan, log, madeProduct) {
    const { base, app, bundle, branch } = plan;
    if (plan.newApp) {
      await createApp(app, bundle).catch(error => {
        const askCompany = /companyName/.test(error.message), askAgreement = /contract state|agreement/i.test(error.message);
        const todo = [askAgreement && 'Apple needs you to accept an agreement first. Open Business in App Store Connect, accept what it asks for, then come back here.', askCompany && 'Apple needs a company name for your first app. Look at the one filled in above: it may be hard to change later.'].filter(Boolean);
        throw Object.assign(new Error(`Apple did not create the app. ${todo.length ? todo.join(' ') + ' Then check again.' : 'If the name is taken, change it, then check again.'} (Apple said: ${error.message})`), { askCompany, askAgreement });
      });
      let listed; // Apple can take a while to list a new app
      for (let tries = 0; !listed && tries < 10; tries++) {
        if (tries) await new Promise(r => setTimeout(r, 3000));
        listed = await api('GET', `${base}/apps/find?bundle_id=${encodeURIComponent(bundle)}`, undefined, true);
      }
      if (!listed) throw new Error('Apple accepted the app but does not list it yet. Wait a minute, then check again.');
      log('App: created');
    }
    let product = plan.product;
    if (!product) {
      const made = await api('POST', `${base}/onboard-target`, { repo_handle: plan.handle, project_name: NAME, target_name: NAME, target_type: 'app',
        deployment_target: MIN_IOS, device_families: ['iPhone'], product_creation_entry_point: 'report_navigator' });
      product = need(made?.onboard_result?.target_id, 'product ID');
    }
    madeProduct(product);
    log('Xcode Cloud product: created');

    const repos = await api('GET', `${base}/products/${product}/repos-v2`), options = await api('GET', `${base}/configuration-options-v9`);
    const archive = { id: uuid(), action_type: 'archive', default_name: 'Archive - iOS', scheme: SCHEME, platform: { name: 'iOS' }, is_required: true,
      archive_config: { distribution_type: 'testFlightInternalOnly' } };
    const flow = { name: 'TestFlight', description: '', disabled: false, locked: false, clean: true,
      repo: need(repos?.primary_repos?.[0]?.repo?.id, 'repository ID'), container_file_path: CONTAINER,
      xcode_version: need(options?.default_xcode_version, 'Xcode version'), macos_version: need(options?.default_macos_version, 'macOS version'),
      actions: [archive],
      // Only by hand: syncing the fork must not start a build, because TestFlight can install it by itself.
      start_conditions: {
        manual: { branch: { branch: { kind: 'branch', is_all_match: true, patterns: [] } } } },
      post_actions: [], product_environment_variables: [], environment_variables: {{variables}} };
    const path = `${base}/products/${product}/workflows-v15/${workflowID(product)}`;
    await api('PUT', path, { ...flow, actions: [{ ...archive, action_type: 'build', default_name: 'Build - iOS',
      archive_config: { distribution_type: 'none' }, destination_config: { destination_type: 'any_iOS_device' } }] });
    log('Workflow: created');
    if (!plan.linked) await api('PUT', `${base}/targets/${product}/distribution-setup`, { app_name: app.name, bundle_id: bundle, primary_locale: app.primary_locale, sku: app.sku });
    log('App: linked');
    // Before the workflow can upload anything: TestFlight refuses a build number it has already seen.
    // A new app starts at 1, and Apple refuses to set that.
    if (plan.nextBuild > 1) await api('PUT', `${base}/products/${product}/next-build-number?next_build_number=${plan.nextBuild}`);
    log(`Next build number: ${plan.nextBuild}`);
    await api('PUT', path, flow);
    log('Workflow: builds for TestFlight');
    return { ready: true, base, repo: plan.repo, bundle, branch, hasScript: plan.hasScript, product };
  }

  if (location.hostname !== HOST) { alert(`Open ${HOST} and sign in first, then run this there.`); return; }
  document.getElementById('loop-xcc')?.remove();

  const el = (tag, style, props, ...children) => { const e = document.createElement(tag); e.style.cssText = style; Object.assign(e, props); e.append(...children); return e; };
  const FIELD = 'display:block;box-sizing:border-box;width:100%;font:16px system-ui;padding:10px;margin:4px 0 12px;border:1px solid #888;border-radius:8px;background:#fff;color:#111';
  const BUTTON = 'font:600 16px system-ui;padding:12px 18px;margin:0 8px 8px 0;border:0;border-radius:8px;background:#0a63c9;color:#fff';
  const field = (label, input) => el('label', 'display:block;font:14px system-ui', {}, label, input);
  const team = el('select', FIELD), plain = { autocapitalize: 'none', autocomplete: 'off', spellcheck: false };
  const repo = el('input', FIELD, { ...plain, placeholder: 'yourname', value: given.name || '' }), branch = el('input', FIELD, { ...plain, value: given.branch || 'main' });
  const last = el('input', FIELD, { inputMode: 'numeric', placeholder: 'for example 57' });
  const lastField = field('Highest build number in TestFlight', last); lastField.style.display = 'none'; // shown only if the lookup fails
  const appName = el('input', FIELD, { ...plain }), nameField = field('App name. It must be different from every other app at Apple. Your phone will still say {{name}}.', appName); nameField.style.display = 'none'; // shown only if there is no app
  const company = el('input', FIELD, { ...plain }), companyField = field('Company name. Apple asks for one with your first app. Your own name is fine.', company); companyField.style.display = 'none'; // shown only if Apple asks
  const testerButton = el('button', BUTTON, { textContent: 'Add me to TestFlight', hidden: true });
  const checkButton = el('button', BUTTON, { textContent: 'Check' }), goButton = el('button', BUTTON + ';background:#1a7f37', { textContent: 'Set up Xcode Cloud', hidden: true }), buildButton = el('button', BUTTON + ';background:#1a7f37', { textContent: 'Start a build', hidden: true });
  const groupButton = el('button', BUTTON, { textContent: 'Send builds to my TestFlight group', hidden: true });
  const automaticButton = el('button', BUTTON, { hidden: true }), outsideButton = el('button', BUTTON, { hidden: true });
  const close = el('button', BUTTON + ';background:#666', { textContent: 'Close' }), output = el('div', 'font:15px/1.5 system-ui;overflow-wrap:anywhere', { ariaLive: 'polite' });
  const panel = el('div', 'position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#fff;color:#111;color-scheme:light;padding:20px 16px 40px', { id: 'loop-xcc' },
    el('div', 'max-width:520px;margin:0 auto', {},
      el('h2', 'font:700 22px system-ui;margin:0 0 8px;color:#111', { textContent: 'Set up Xcode Cloud for {{name}}' }),
      el('p', 'font:15px/1.4 system-ui;margin:0 0 16px', { textContent: 'Check looks everything up and creates nothing.' }),
      field('Team', team), field('GitHub username', repo), field('Branch', branch), lastField, nameField, companyField,
      checkButton, goButton, testerButton, buildButton, groupButton, automaticButton, outsideButton, close, output));
  document.body.append(panel);
  frame = el('iframe', 'display:none', { title: 'requests' }); panel.append(frame);

  const log = (text, color = '#111', href) => output.append(el('div', `color:${color}`, {}, href ? el('a', 'font-weight:600;color:inherit', { href, target: '_blank', rel: 'noopener', textContent: text }) : text));
  let teams = [], plan = null, made = null, busy = false;
  const lock = on => { busy = on; for (const e of [team, repo, branch, last, appName, company, checkButton, goButton, testerButton, buildButton, groupButton, automaticButton, outsideButton, close]) e.disabled = on; };
  const reset = () => { plan = null; goButton.hidden = buildButton.hidden = testerButton.hidden = groupButton.hidden = automaticButton.hidden = outsideButton.hidden = true; };
  const BY_HAND = 'Add yourself by hand: close this form, open your app, choose TestFlight, then tap + next to Internal Testing.';
  const GROUP_BY_HAND = 'After each build, open your app in App Store Connect, choose TestFlight, open your group under Internal Testing, and add the build there.';
  const connectGroups = async (ready, extra) => { await sendToGroups(ready, true, extra); log('TestFlight: your group gets every build', '#1a7f37'); };
  // `save` is true only when the person asked for a change. Check just says what is missing.
  const offerBuild = async (ready, save) => {
    plan = ready;
    let empty = false;
    try {
      ready.app = await appID(ready.bundle);
      empty = FIRST_TIME && !(await findGroup(ready.app)).used;
      if (empty) { testerButton.hidden = false; log('Nobody is in TestFlight for this app yet. Add yourself first, so you get the build.'); }
    } catch (error) { log(`Could not look at TestFlight (${error.message}). If you have no group there yet: ${BY_HAND}`); }
    if (ready.app && !empty) try {
      if (save) await connectGroups(ready);
      else if (await sendToGroups(ready, false)) { groupButton.hidden = false; log('Your builds do not go to your TestFlight group by themselves yet. Tap "Send builds to my TestFlight group" first.', '#b00020'); }
      else log('TestFlight: your group gets every build');
    } catch (error) { log(`Could not send builds to your TestFlight group (${error.message}). ${GROUP_BY_HAND}`, '#b00020'); }
    buildButton.hidden = false;
    log(`Start a build of branch ${ready.branch} when you want one. It goes to TestFlight, and can install by itself if automatic updates are on.`);
    // Apple's page can't read GitHub. If the shortcut didn't look, people can look for themselves.
    if (!ready.hasScript) log('Synced your fork? This link should show a file', '#0a63c9', `https://github.com/${ready.repo}/blob/${ready.branch.split('/').map(encodeURIComponent).join('/')}/ci_scripts/ci_post_clone.sh`);
  };
  // Never a reason to stop: the app works the same if this fails.
  const offerOnlyPhones = async ({ app }) => {
    if (!ONLY_PHONES || !app) return;
    try { if (await onlyPhones(app)) log('Mac and Vision Pro: turned off, because {{name}} is only for iPhone'); }
    catch (error) { log(`Could not turn off Mac and Vision Pro (${error.message}). You can ignore this.`); }
  };
  const canUpdate = plan => AUTOMATIC && ['main', 'dev'].includes(plan.branch) && plan.hasScript && given.script.includes(LATEST);
  const SHARED = 'Each one is a new version for every phone that uses your TestFlight. To choose when each phone installs it, turn off Automatic Updates for {{name}} in TestFlight on that phone.';
  // A new setup gets automatic updates. For one that exists, people choose.
  const offerAutomatic = async (ready, isNew) => {
    if (!AUTOMATIC) return;
    try {
      ready.automatic = await automatic(ready);
      if (isNew && !ready.automatic && canUpdate(ready)) { ready.automatic = await automatic(ready, true); log(SHARED); }
      if (ready.automatic) log(`Automatic updates: on. Every build uses LoopKit's latest ${ready.automatic}, and one starts every Sunday.`);
      else if (!['main', 'dev'].includes(ready.branch)) return;
      else if (!ready.hasScript) { log('Automatic updates: off. To turn them on, open this form with the shortcut, so it can check your fork.'); return; }
      else if (!given.script.includes(LATEST)) { log('Automatic updates: off. Your fork has an older build script. Sync your fork, then run the shortcut again to turn them on.'); return; }
      else log(`Automatic updates: off. If you turn them on, Apple builds LoopKit's latest ${ready.branch} every Sunday, and you don't have to sync your fork.`);
      automaticButton.textContent = ready.automatic ? 'Turn off automatic updates' : 'Turn on automatic updates'; automaticButton.hidden = false;
    } catch (error) { log(`Could not ${isNew ? 'turn on' : 'look up'} automatic updates (${error.message}).${isNew ? ' Tap Check to try again.' : ''}`); }
  };
  const REVIEW = 'Apple reviews a build before external testers can get it. Internal testers don\'t wait for that.', named = groups => groups.map(g => g.name).join(', ');
  // Says nothing to people without external testers. As with automatic updates, a new setup includes them, and for one that exists, people choose.
  const offerOutside = async (ready, isNew) => {
    if (!ready.app) return;
    try {
      ready.outside = await outsideGroups(ready.app);
      if (!ready.outside.length) return;
      ready.sendsOutside = await sendOutside(ready);
      if (isNew && !ready.sendsOutside) ready.sendsOutside = await sendOutside(ready, true);
      log(`External testers (${named(ready.outside)}): ${ready.sendsOutside ? 'get every build too. ' + REVIEW : 'do not get your builds. ' + REVIEW}`);
      outsideButton.textContent = ready.sendsOutside ? 'Stop sending builds to external testers' : 'Send builds to my external testers too'; outsideButton.hidden = false;
    } catch (error) { log(`Could not ${isNew ? 'send builds to' : 'look up'} your external testers (${error.message}). Your internal testers are not affected.${isNew ? ' Tap Check to try again.' : ''}`); }
  };
  for (const e of [team, repo, branch, last, appName, company]) e.addEventListener('input', reset);
  const run = async work => {
    if (busy) return; lock(true); output.replaceChildren();
    try { await work(); } catch (error) {
      reset(); log('Stopped: ' + error.message, '#b00020');
      if (/^https:\/\//.test(error.connect || '')) output.append(el('a', 'font:600 16px system-ui;color:#0a63c9', { href: error.connect, target: '_blank', rel: 'noopener', textContent: 'Connect GitHub' }));
      if (error.askAgreement) output.append(el('a', 'font:600 16px system-ui;color:#0a63c9', { href: `https://${HOST}/business`, target: '_blank', rel: 'noopener', textContent: 'Open Business' }));
      if (error.askBuild) lastField.style.display = 'block';
      if (error.askName) { appName.value = error.askName; nameField.style.display = 'block'; }
      if (error.askCompany) { company.value ||= teams[team.value].name || ''; companyField.style.display = 'block'; }
      if (made) log('The Xcode Cloud product already exists. Check again to continue from there.');
    } finally { lock(false); }
  };
  checkButton.onclick = () => run(async () => {
    reset();
    if (!teams[team.value]) throw new Error('Choose a team.');
    plan = await check({ team: teams[team.value], repo: repo.value.trim().replace(/^@?([\w.-]+)$/, '$1/{{fork}}'), branch: branch.value.trim(), lastBuild: last.value.trim(), appName: appName.value.trim(), company: company.value.trim() }, log, made);
    if (plan.ready) { log('Xcode Cloud is already set up.', '#1a7f37'); await offerBuild(plan); await offerAutomatic(plan); await offerOutside(plan); return; }
    log('Everything needed is there. Nothing has been created yet.', '#1a7f37');
    if (canUpdate(plan)) log(`Automatic updates will be on: Apple builds LoopKit's latest ${plan.branch} every Sunday, without changing your fork. You can turn them off after setup.`);
    if (!plan.newApp) try {
      const outside = await outsideGroups(await appID(plan.bundle));
      if (outside.length) log(`Builds will also go to your external testers (${named(outside)}). ${REVIEW} You can turn this off after setup.`);
    } catch { /* setup looks again, and says so if it fails */ }
    goButton.textContent = plan.newApp ? 'Create a new app and set up Xcode Cloud' : 'Set up Xcode Cloud'; goButton.hidden = false;
  });
  goButton.onclick = () => run(async () => {
    const current = plan; reset(); if (!current) return;
    const ready = await setUp(current, log, id => { made = { id, bundle: current.bundle, repo: current.repo }; });
    made = null; log('Done. Xcode Cloud is set up.', '#1a7f37'); await offerBuild(ready, true); await offerAutomatic(ready, true); await offerOutside(ready, true); await offerOnlyPhones(ready);
  });
  testerButton.onclick = () => run(async () => {
    const current = plan; reset(); if (!current?.app) return;
    let group;
    try { group = await addMe(current.app, log); } catch (error) { log(`Apple refused that (${error.message}). ${BY_HAND}`, '#b00020'); }
    await offerOnlyPhones(current);
    if (group) try { await connectGroups(current, [group]); } catch (error) { log(`Could not send builds to your TestFlight group (${error.message}). ${GROUP_BY_HAND}`, '#b00020'); }
    plan = current; buildButton.hidden = false;
  });
  groupButton.onclick = () => run(async () => {
    const current = plan; reset(); if (!current?.app) return;
    try { await connectGroups(current); log('This works for new builds. Start one below, or add the build you already have by hand.'); }
    catch (error) { log(`Apple refused that (${error.message}). ${GROUP_BY_HAND}`, '#b00020'); }
    plan = current; buildButton.hidden = false;
  });
  buildButton.onclick = () => run(async () => {
    const current = plan; reset(); if (!current?.ready) return;
    await startBuild(current);
    log('Build started. {{buildTime}}', '#1a7f37');
    log('To follow it, close this form and choose Xcode Cloud in the menu at the top left.');
  });
  automaticButton.onclick = () => run(async () => {
    const current = plan; reset(); if (!current?.ready) return;
    if (!current.automatic) await raiseNumber(current, log);
    if (await automatic(current, !current.automatic)) {
      log(`Automatic updates are on. Apple builds LoopKit's latest ${current.branch} every Sunday. Builds you start by hand use it too.`, '#1a7f37');
      log(SHARED); await offerOnlyPhones(current);
    } else log('Automatic updates are off. Builds now use your fork as it is, which may be older than the {{name}} you are running. Sync your fork before you start a build.', '#1a7f37');
    plan = current; buildButton.hidden = false;
  });
  outsideButton.onclick = () => run(async () => {
    const current = plan; reset(); if (!current?.ready) return;
    if (await sendOutside(current, !current.sendsOutside)) log(`New builds also go to your external testers (${named(current.outside)}). ${REVIEW}`, '#1a7f37');
    else log('New builds go to internal testers only.', '#1a7f37');
    plan = current; buildButton.hidden = false;
  });
  close.onclick = () => panel.remove();
  run(async () => {
    teams = await listTeams();
    if (!teams.length) throw new Error('This Apple Account has no developer team.');
    team.append(...teams.map((t, i) => el('option', '', { value: i, textContent: `${t.name || 'Team'} (${t.wwdr_team_id})` })));
  });
})();
