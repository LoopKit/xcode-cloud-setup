// What differs between the apps. form.js, page.html and shortcut.py are shared; {{name}} in them becomes the value here.
export const apps = {
  loop: {
    folder: '', firstTime: 'false', name: 'Loop', fork: 'LoopWorkspace', upstream: 'LoopKit/LoopWorkspace',
    container: 'LoopWorkspace.xcworkspace', scheme: 'LoopWorkspace', minIOS: '17.6', bundle: 'com.${team.wwdr_team_id}.loopkit.Loop',
    variables: '[]',
    noScript: 'Make sure the username and branch are right. If they are, sync your fork.',
    buildTime: 'It takes 15 to 30 minutes, then appears in TestFlight.',
    notice: '',
    pageNoScript: 'sync your fork as in step 1, then run the shortcut again.',
    pageBuildTime: 'After 15 to 30 minutes, Loop appears in TestFlight.',
    githubBuild: 'Then turn off your GitHub build, which can run by itself on Sundays.',
    otherApp: 'Do you use Trio? See <a href="trio/">Build Trio with Xcode Cloud</a>.',
  },
  trio: {
    folder: 'trio/', firstTime: 'false', name: 'Trio', fork: 'Trio', upstream: 'nightscout/Trio',
    container: 'Trio.xcworkspace', scheme: 'Trio', minIOS: '17.6', bundle: 'org.nightscout.${team.wwdr_team_id}.trio',
    variables: '[]',
    noScript: 'Trio may not have one yet: see the top of the guide. If it does, make sure the username and branch are right, and sync your fork.',
    buildTime: 'When it finishes, it appears in TestFlight.',
    notice: `<div class="notice">
<p><b>For now, this works only with Trio's dev branch</b>, the development version. Xcode Cloud needs a build script that Trio <a href="https://github.com/nightscout/Trio/pull/1914">added to <b>dev</b></a> on December 28, 2026. It isn't in <b>main</b>, the released version, yet.</p>
<p>If you use <b>main</b>, keep building Trio the way you do now, and come back later. If you choose <b>main</b> in the shortcut, the form stops when you tap <b>Check</b>, and says GitHub has no build script. The bookmark near the end of this page can't look for the script, so it wouldn't stop.</p>
<p>If you use <b>dev</b>, sync that branch of your fork first, as in step 1. Then choose <b>dev</b> in the shortcut.</p>
<p>Nobody has told us yet that they set up Trio with this page on a real Apple account. If you do, tell us how it went.</p>
</div>
`,
    pageNoScript: 'look at the top of this page first. If Trio has the script by then, sync your fork as in step 1 and run the shortcut again.',
    pageBuildTime: 'When the build finishes, Trio appears in TestFlight.',
    githubBuild: 'Then turn off your GitHub build.',
    otherApp: 'Do you use Loop? See <a href="../">Build Loop with Xcode Cloud</a>.',
  },
};
// Loop for people who have never built it: identifiers.js runs first, on Apple's developer site. Separate until it has been tried on a new account.
apps.new = {
  ...apps.loop, folder: 'new/', page: 'page-new.html', shortcut: 'Set Up New Loop', firstTime: 'true', firstTitle: 'Build Loop for the first time',
  firstNotice: '<p><b>This is an early test.</b> We have finished it on one new Apple account so far, and Loop reached TestFlight. If a step stops, tell us which one and what it said.</p>',
  firstWho: '<p><b>This is for you if</b> you have never built Loop. If Loop is already in your TestFlight, use <a href="../">the other guide</a>.</p>',
  firstBefore: '<p><b>Before you start using Loop</b>, read <a href="https://loopkit.github.io/loopdocs/">LoopDocs</a>, and have another way to manage your diabetes ready.</p>',
  noScript: 'Make sure the username and branch are right, and that you have forked LoopWorkspace.',
  groupName: 'Loop App Group', group: 'group.com.${team}.loopkit.LoopGroup', identifierPrefix: 'com.${team}.loopkit.Loop',
  // The same as the "identifiers" lane in LoopWorkspace's Fastfile, plus Time Sensitive Notifications, which LoopDocs has people add by hand.
  identifiers: JSON.stringify([
    { name: 'Loop', suffix: '', capabilities: ['APP_GROUPS', 'HEALTHKIT', 'PUSH_NOTIFICATIONS', 'SIRIKIT', 'NFC_TAG_READING', 'USERNOTIFICATIONS_TIMESENSITIVE'] },
    { name: 'Loop Intent Extension', suffix: '.Loop-Intent-Extension', capabilities: ['APP_GROUPS'] },
    { name: 'Loop Status Extension', suffix: '.statuswidget', capabilities: ['APP_GROUPS'] },
    { name: 'WatchApp', suffix: '.LoopWatch', capabilities: [] },
    { name: 'WatchApp Extension', suffix: '.LoopWatch.watchkitextension', capabilities: ['HEALTHKIT', 'SIRIKIT'] },
    { name: 'Loop Widget Extension', suffix: '.LoopWidgetExtension', capabilities: ['APP_GROUPS'] },
  ]),
  capabilityNames: JSON.stringify({ APP_GROUPS: 'the App Group', HEALTHKIT: 'HealthKit', PUSH_NOTIFICATIONS: 'Push Notifications', SIRIKIT: 'Siri', NFC_TAG_READING: 'NFC', USERNOTIFICATIONS_TIMESENSITIVE: 'Time Sensitive Notifications' }),
};
// LoopFollow, for new and existing builders alike: only what is missing is added. Its build script is in loopandlearn/LoopFollow#898.
apps.follow = {
  folder: 'loopfollow/', page: 'page-new.html', shortcut: 'Set Up New LoopFollow', firstTime: 'true', name: 'LoopFollow', fork: 'LoopFollow', upstream: 'loopandlearn/LoopFollow',
  container: 'LoopFollow.xcworkspace', scheme: 'LoopFollow', minIOS: '18.0', bundle: 'com.${team.wwdr_team_id}.LoopFollow', variables: '[]',
  noScript: 'GitHub has no build script in your fork yet. Make sure the username is right, and sync your fork.',
  buildTime: 'When it finishes, it appears in TestFlight.', pageBuildTime: 'When the build finishes, LoopFollow appears there.',
  firstTitle: 'Build LoopFollow with Xcode Cloud',
  firstNotice: '<p><b>This is an early test.</b> We have finished this once, and LoopFollow reached TestFlight.</p>',
  firstWho: '<p><b>This works whether or not you have built LoopFollow before.</b> It adds only what your Apple account is missing. It doesn\'t cover LoopFollow_Second or LoopFollow_Third.</p>\n<p><b>If you already build LoopFollow with GitHub</b>, turn that build off when you finish here. In your fork, open <b>Actions</b>, choose the build, tap the <b>...</b> menu, and choose <b>Disable workflow</b>. If you build both ways, both could use the same build number, and TestFlight would refuse the second one.</p>',
  firstBefore: '<p>To learn what LoopFollow does and how to set it up, read <a href="https://loopfollowdocs.org/">LoopFollowDocs</a>.</p>',
  groupName: 'LoopFollow App Group', group: 'group.com.${team}.LoopFollow', identifierPrefix: 'com.${team}.LoopFollow',
  // The same as the "identifiers" lane in LoopFollow's Fastfile.
  identifiers: JSON.stringify([
    { name: 'LoopFollow', suffix: '', capabilities: ['APP_GROUPS', 'PUSH_NOTIFICATIONS'] },
    { name: 'LoopFollow Live Activity Extension', suffix: '.LoopFollowLAExtension', capabilities: ['APP_GROUPS'] },
    { name: 'LoopFollow Notification Service', suffix: '.LoopFollowNotificationService', capabilities: ['APP_GROUPS'] },
    { name: 'LoopFollow Watch App', suffix: '.watchkitapp', capabilities: ['APP_GROUPS'] },
    { name: 'LoopFollow Watch Complications', suffix: '.watchkitapp.widgets', capabilities: ['APP_GROUPS'] },
  ]),
  capabilityNames: apps.new.capabilityNames,
};
export const fill = (text, app) => text.replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (app[key] === undefined) throw new Error('no value for ' + key);
  return app[key];
});
