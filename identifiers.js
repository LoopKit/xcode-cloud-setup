// First-time setup, part 1: creates the identifiers and App Group {{name}} needs, from a signed-in developer.apple.com page.
// It only adds what is missing. It never removes or renames anything, and "Check" creates nothing.
// The calls are the ones Apple's own Identifiers page makes. Apple does not document them and can change them.
(() => {
  const HOST = 'developer.apple.com';
  if (location.hostname !== HOST) return; // form.js handles App Store Connect
  const WANTED = {{identifiers}}, GROUP_NAME = '{{groupName}}';
  const bundleOf = team => `{{identifierPrefix}}`, groupOf = team => `{{group}}`;

  document.getElementById('loop-ids')?.remove();
  const el = (tag, style, props, ...children) => { const e = document.createElement(tag); e.style.cssText = style; Object.assign(e, props); e.append(...children); return e; };
  const BUTTON = 'font:600 16px system-ui;padding:12px 18px;margin:0 8px 8px 0;border:0;border-radius:8px;color:#fff;background:';
  const teamSelect = el('select', 'display:block;box-sizing:border-box;width:100%;font:16px system-ui;padding:10px;margin:4px 0 12px;border:1px solid #888;border-radius:8px;background:#fff;color:#111');
  const checkButton = el('button', BUTTON + '#0a63c9', { textContent: 'Check' }), goButton = el('button', BUTTON + '#1a7f37', { textContent: 'Create what is missing', hidden: true });
  const close = el('button', BUTTON + '#666', { textContent: 'Close' }), output = el('div', 'font:15px/1.5 system-ui;overflow-wrap:anywhere', { ariaLive: 'polite' });
  const frame = el('iframe', 'display:none', { title: 'requests' }); // the browser's own fetch, not the page's
  const panel = el('div', 'position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#fff;color:#111;color-scheme:light;padding:20px 16px 40px', { id: 'loop-ids' },
    el('div', 'max-width:520px;margin:0 auto', {},
      el('h2', 'font:700 22px system-ui;margin:0 0 8px;color:#111', { textContent: 'Prepare your Apple account for {{name}}' }),
      el('p', 'font:15px/1.4 system-ui;margin:0 0 16px', { textContent: 'Check looks everything up and creates nothing.' }),
      el('label', 'display:block;font:14px system-ui', {}, 'Team', teamSelect), checkButton, goButton, close, output), frame);
  document.body.append(panel);
  const log = (text, color = '#111') => output.append(el('div', `color:${color}`, {}, text));

  let token = {}; // Apple sends a fresh one with each answer, and wants it back on the next change
  async function send(what, path, body, type, method = 'POST', override) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 30000);
    try {
      const response = await frame.contentWindow.fetch(new URL('/services-account' + path, location.origin).href, { method, credentials: 'same-origin', signal: stop.signal, body,
        headers: { Accept: 'application/vnd.api+json, application/json', 'Content-Type': type, 'X-Requested-With': 'XMLHttpRequest', ...(override && { 'X-HTTP-Method-Override': override }), ...token } });
      const csrf = response.headers.get('csrf'), csrf_ts = response.headers.get('csrf_ts'); if (csrf && csrf_ts) token = { csrf, csrf_ts };
      const text = await response.text();
      if (response.status === 401) throw new Error('you are signed out. Sign in to Apple\'s developer site, then run this again');
      if (!response.ok) throw new Error(`HTTP ${response.status} ${text.slice(0, 300)}`);
      let answer; try { answer = text ? JSON.parse(text) : {}; } catch { throw new Error('Apple\'s answer was not in the expected form'); }
      if (answer.resultCode) throw new Error(answer.userString || answer.resultString || 'result ' + answer.resultCode);
      return answer;
    } catch (error) { throw new Error(`${what}: ${error.name === 'AbortError' ? 'no answer after 30 seconds' : error.message}.`); } finally { clearTimeout(timer); }
  }
  const JSONAPI = 'application/vnd.api+json';
  const form = (what, action, fields) => send(what, '/QH65B2/account/' + action, new URLSearchParams(fields).toString(), 'application/x-www-form-urlencoded');
  const read = (what, path, team, query) => send(what, '/v1' + path, JSON.stringify({ teamId: team, urlEncodedQueryParams: new URLSearchParams(query).toString() }), JSONAPI, 'POST', 'GET');
  const list = (value, what) => { if (!Array.isArray(value)) throw new Error(`Apple's answer had no ${what}. Apple may have changed something.`); return value; };

  const findGroup = async team => list((await form('App Groups', 'ios/identifiers/listApplicationGroups.action', { teamId: team, pageNumber: 1, pageSize: 500, sort: 'name=asc' })).applicationGroupList, 'App Groups').find(g => g.identifier === groupOf(team));

  // What exists and what is missing. Creates nothing.
  async function look(team) {
    const group = await findGroup(team), prefix = bundleOf(team);
    const all = list((await read('Identifiers', '/bundleIds', team, { limit: 1000, sort: 'name', 'filter[platform]': 'IOS,MACOS' })).data, 'identifiers');
    const items = await Promise.all(WANTED.map(async want => {
      const identifier = prefix + want.suffix, found = all.find(b => b.attributes.identifier === identifier);
      if (!found) return { ...want, identifier, missing: want.capabilities };
      const detail = await read(want.name, '/bundleIds/' + found.id, team, { 'fields[bundleIds]': 'name,identifier,platform,seedId,bundleIdCapabilities',
        include: 'bundleIdCapabilities,bundleIdCapabilities.capability,bundleIdCapabilities.appGroups', 'limit[bundleIdCapabilities]': 50 });
      const on = list(detail.included || [], 'capabilities').filter(x => x.type === 'bundleIdCapabilities' && x.attributes?.enabled !== false);
      const idOf = c => c.relationships?.capability?.data?.id;
      const groups = (on.find(c => idOf(c) === 'APP_GROUPS')?.relationships?.appGroups?.data || []).map(g => g.id);
      const missing = want.capabilities.filter(c => !on.some(x => idOf(x) === c) || c === 'APP_GROUPS' && !(group && groups.includes(group.applicationGroup)));
      return { ...want, identifier, id: found.id, attributes: detail.data.attributes, groups, missing };
    }));
    return { team, group, items, complete: !!group && items.every(i => i.id && !i.missing.length) };
  }

  async function create({ team, group, items }) {
    if (!group) {
      await form('App Group', 'ios/identifiers/addApplicationGroup.action', { teamId: team, name: GROUP_NAME, identifier: groupOf(team) });
      group = await findGroup(team); if (!group) throw new Error('Apple accepted the App Group but does not list it yet. Wait a minute, then check again.');
      log('App Group: created');
    }
    for (const item of items) if (!item.id) {
      await send(item.name, '/v1/bundleIds', JSON.stringify({ data: { type: 'bundleIds', attributes: { identifier: item.identifier, name: item.name, platform: 'IOS', seedId: team, teamId: team }, relationships: { bundleIdCapabilities: { data: [] } } } }), JSONAPI);
      log(`${item.name}: created`);
    }
    for (const item of (await look(team)).items) {
      if (!item.id) throw new Error(`Apple accepted ${item.name} but does not list it yet. Wait a minute, then check again.`);
      if (!item.missing.length) continue;
      const { permissions, ...attributes } = item.attributes; for (const key in attributes) if (key.startsWith('~')) delete attributes[key];
      const data = item.missing.map(id => ({ type: 'bundleIdCapabilities', attributes: { enabled: true, settings: [] }, relationships: { capability: { data: { type: 'capabilities', id } },
        // Keep groups it already has.
        ...(id === 'APP_GROUPS' && { appGroups: { data: [...new Set([...item.groups, group.applicationGroup])].map(id => ({ type: 'appGroups', id })) } }) } }));
      await send(item.name, '/v1/bundleIds/' + item.id, JSON.stringify({ data: { id: item.id, type: 'bundleIds', attributes: { ...attributes, teamId: team }, relationships: { bundleIdCapabilities: { data } } } }), JSONAPI, 'PATCH');
      log(`${item.name}: configured`);
    }
  }

  let teams = [], plan = null, busy = false;
  const run = async work => {
    if (busy) return; busy = true; output.replaceChildren(); goButton.hidden = true;
    const controls = [teamSelect, checkButton, goButton, close]; for (const e of controls) e.disabled = true;
    try { await work(); } catch (error) { log('Stopped: ' + error.message, '#b00020'); if (teams.length) log('Check again to see what is still missing.'); }
    finally { busy = false; for (const e of controls) e.disabled = false; }
  };
  const next = () => log('Your Apple account is ready for {{name}}. Next, open App Store Connect in this browser and run this again there.', '#1a7f37');
  teamSelect.oninput = () => { plan = null; goButton.hidden = true; };
  checkButton.onclick = () => run(async () => {
    plan = null; if (!teams[teamSelect.value]) throw new Error('Choose a team.');
    const found = await look(teams[teamSelect.value].teamId);
    log(`App Group: ${found.group ? 'there' : 'missing'}`);
    for (const i of found.items) log(`${i.name}: ${!i.id ? 'missing' : i.missing.length ? 'needs ' + i.missing.map(c => ({{capabilityNames}})[c]).join(', ') : 'ready'}`);
    if (found.complete) return next();
    plan = found; log('Nothing has been created yet.', '#1a7f37'); goButton.hidden = false;
  });
  goButton.onclick = () => run(async () => {
    const current = plan; plan = null; if (!current) return;
    await create(current);
    if (!(await look(current.team)).complete) throw new Error('Apple accepted everything, but some of it does not show yet.');
    next();
  });
  close.onclick = () => panel.remove();
  run(async () => {
    const answer = await form('Teams', 'listTeams.action', {});
    teams = list(answer.teams || answer.data?.teams, 'teams'); if (!teams.length) throw new Error('This Apple Account has no developer team.');
    teamSelect.append(...teams.map((t, i) => el('option', '', { value: i, textContent: `${t.name || 'Team'} (${t.teamId})` })));
  });
})();
