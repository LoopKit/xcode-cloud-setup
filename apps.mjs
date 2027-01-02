// What differs between the apps. form.js, page.html and shortcut.py are shared; {{name}} in them becomes the value here.
export const apps = {
  loop: {
    automatic: 'true',
    onlyPhones: 'true', folder: '', firstTime: 'true', name: 'Loop', fork: 'LoopWorkspace', upstream: 'LoopKit/LoopWorkspace',
    container: 'LoopWorkspace.xcworkspace', scheme: 'LoopWorkspace', minIOS: '17.6', bundle: 'com.${team.wwdr_team_id}.loopkit.Loop',
    variables: '[]',
    noScript: 'Make sure you have forked LoopWorkspace, and that the username and branch are right. If they are, sync your fork.',
    buildTime: 'It takes 15 to 40 minutes, then appears in TestFlight.',
    notice: '',
    pageNoScript: 'sync your fork as in step 1, then run the shortcut again.',
    pageBuildTime: 'After 15 to 40 minutes, Loop appears in TestFlight.',
    githubBuild: 'Then turn off your GitHub build, which can run by itself on Sundays.',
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
    customize: `\n<p><b>Do you use customizations?</b> Xcode Cloud builds include the ones in your fork's <b>build_loop.yml</b> and <b>patches</b> folder. Customizations from Loop and Learn are not part of Loop. They're generally left out on purpose, and some change how Loop doses insulin, so decide for yourself whether each one is right for you. Every build, including automatic ones, downloads Loop and Learn's current versions. To stop using one, remove it from <b>build_loop.yml</b>.</p>`,
    otherApp: 'Do you use Trio? See <a href="trio/">Build Trio with Xcode Cloud</a>.',
  },
  trio: {
    // Trio's build script got AUTO_UPDATE in nightscout/Trio#1983, on dev only. When main has a build script too, remove onlyDev and the notice.
    updateVariable: 'AUTO_UPDATE', latestFrom: "nightscout/Trio's", onlyDev: true,
    folder: 'trio/', automatic: 'true', onlyPhones: 'false', firstTime: 'false', name: 'Trio', fork: 'Trio', upstream: 'nightscout/Trio',
    container: 'Trio.xcworkspace', scheme: 'Trio', minIOS: '17.6', bundle: 'org.nightscout.${team.wwdr_team_id}.trio',
    variables: '[]',
    noScript: 'Trio may not have one yet: see the top of the guide. If it does, make sure the username and branch are right, and sync your fork.',
    buildTime: 'When it finishes, it appears in TestFlight.',
    notice: `<div class="notice">
<p><b>For now, this works only with Trio's dev branch</b>, the development version. Xcode Cloud needs a build script that Trio <a href="https://github.com/nightscout/Trio/pull/1914">added to <b>dev</b></a> on December 28, 2026. It isn't in <b>main</b>, the released version, yet.</p>
<p>If you use <b>main</b>, keep building Trio the way you do now, and come back later. If you choose <b>main</b> in the shortcut, the form stops when you tap <b>Check</b>, and says GitHub has no build script.</p>
<p>If you use <b>dev</b>, sync that branch of your fork first, as in step 1. Then choose <b>dev</b> in the shortcut.</p>
</div>
`,
    pageNoScript: 'look at the top of this page first. If Trio has the script by then, sync your fork as in step 1 and run the shortcut again.',
    pageBuildTime: 'When the build finishes, Trio appears in TestFlight.',
    githubBuild: 'Then turn off your GitHub build.',
    otherApp: 'Do you use Loop? See <a href="../">Build Loop with Xcode Cloud</a>.',
  },
};
// The guide for people who have never built Loop. It uses the same shortcut as the main guide, and runs it on Apple's developer site first, where identifiers.js does its part.
apps.new = {
  ...apps.loop, folder: 'new/', page: 'page-new.html', shortcut: 'Set Up Loop Builds', shortcutFolder: '../', firstTitle: 'Build Loop for the first time',
  firstWho: '<p><b>This is for you if</b> you have never built Loop. If Loop is already in your TestFlight, use <a href="../">the other guide</a>.</p>',
  firstBefore: '<p><b>Before you start using Loop</b>, read <a href="https://loopkit.github.io/loopdocs/">LoopDocs</a>, and have another way to manage your diabetes ready.</p>',
};
// LoopFollow, for new and existing builders alike: only what is missing is added. Its build script is in loopandlearn/LoopFollow#898.
// AUTO_UPDATE is in its dev since loopandlearn/LoopFollow#908. When main has it, remove notOnMain, quietMain and the first paragraph of later.
// Its script lets the weekly schedule build once a month, on the Sunday that falls on the 8th to 14th. The other runs stop at once, as failed.
apps.follow = {
  folder: 'loopfollow/', automatic: 'true', updateVariable: 'AUTO_UPDATE', latestFrom: "loopandlearn/LoopFollow's",
  often: 'about once a month', rhythm: 'monthly', notOnMain: " || ready.branch === 'main' && !canUpdate(ready)", quietMain: "      if (ready.branch === 'main' && !canUpdate(ready)) return;\n",
  scheduleNote: ' Apple starts a run every Sunday, but it stops at once unless a build is due. Those runs show as failed, and Apple may email you about them. You can ignore that.',
  later: `<p><b>If you build main</b>, builds never start by themselves, and each one expires after 90 days. To build again, open your copy on GitHub and tap <b>Sync fork</b>, then run the shortcut in App Store Connect, tap <b>Check</b>, and tap <b>Start a build</b>.</p>
<p><b>If you build dev, updates are automatic.</b> Apple builds the latest dev about once a month and puts it in your TestFlight, so you don't have to sync your copy on GitHub. Each build still expires after 90 days, so install a newer one before then. <b>If you set this up before automatic updates existed</b>, sync the <b>dev</b> branch of your copy once, download the shortcut again, and run it. Tap <b>Check</b>, then <b>Turn on automatic updates</b>. The same form can turn them off.</p>
<p>Apple starts a run every Sunday, but it stops at once unless a build is due. Those runs show as failed, and Apple may email you about them. You can ignore that: the LoopFollow you have installed keeps working until it expires.</p>`,
  onlyPhones: 'false', page: 'page-new.html', shortcut: 'Set Up New LoopFollow', firstTime: 'true', name: 'LoopFollow', fork: 'LoopFollow', upstream: 'loopandlearn/LoopFollow',
  container: 'LoopFollow.xcworkspace', scheme: 'LoopFollow', minIOS: '18.0', bundle: 'com.${team.wwdr_team_id}.LoopFollow', variables: '[]',
  noScript: 'Make sure the username and branch are right, and sync your fork.',
  buildTime: 'When it finishes, it appears in TestFlight.', pageBuildTime: 'When the build finishes, LoopFollow appears there.',
  firstTitle: 'Build LoopFollow with Xcode Cloud',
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
  capabilityNames: apps.loop.capabilityNames,
};
// What the guides say about later builds, with and without automatic updates.
for (const app of Object.values(apps)) {
  const isNew = app.page === 'page-new.html';
  app.mailNote = app.onlyPhones !== 'true' ? '' : `\n<p><b>Apple may email you that the build "has one or more issues"</b>, about Macs with Apple silicon and Apple Vision Pro. You can ignore that email: ${app.name} isn't made for those devices, and it works the same on your iPhone.</p>`;
  app.updateVariable ||= 'LOOP_AUTO_UPDATE'; app.latestFrom ||= "LoopKit's"; app.often ||= 'every Sunday'; app.rhythm ||= 'weekly'; app.notOnMain ||= ''; app.quietMain ||= ''; app.scheduleNote ||= '';
  app.later ||= app.automatic !== 'true'
    ? (isNew ? '<p>Builds never start by themselves, and each one expires after 90 days. To build again, open your copy on GitHub and tap <b>Sync fork</b>, then run the shortcut in App Store Connect, tap <b>Check</b>, and tap <b>Start a build</b>.</p>'
      : '<p>To build again later, sync your fork, run the shortcut the same way, tap <b>Check</b>, then <b>Start a build</b>. Builds never start by themselves, and each one expires after 90 days, so build again before then.</p>')
    : `<p><b>Updates are automatic.</b> Apple builds the latest ${app.name} every Sunday and puts it in your TestFlight, so you don't have to sync your ${isNew ? 'copy on GitHub' : 'fork'}. Each build still expires after 90 days, so install a newer one before then. If Automatic Updates is on in TestFlight, they install by themselves.${isNew ? '' : ' <b>If you set this up before automatic updates existed</b>, sync your fork once, download the shortcut again, and run it. Tap <b>Check</b>, then <b>Turn on automatic updates</b>.'}</p>
<p>To get a new version sooner, run the shortcut, tap <b>Check</b>, then <b>Start a build</b>. The same form can turn automatic updates off. If Apple emails you that a build failed, no new version was made, and the ${app.name} you have installed keeps working until it expires.</p>${isNew ? '' : `${app.onlyDev ? '' : `
<p><b>Do you want main for some people and dev for others?</b> Each can have its own weekly build and its own TestFlight groups. First turn on automatic updates for one of them. Then sync the other branch of your fork, run the shortcut again, and choose that branch. Tap <b>Check</b>, then <b>Set up dev separately</b> (or <b>main</b>), and choose who gets it. To change who gets a branch later, run the shortcut for that branch and tap <b>Check</b>. A phone can have only one ${app.name}, so put each person in a group for one or the other.</p>`}${app.customize || ''}`}`;
}
export const fill = (text, app) => text.replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (app[key] === undefined) throw new Error('no value for ' + key);
  return app[key];
});
