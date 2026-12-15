import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRss, summariseWikitext, plain, decode } from '../scripts/fetch-news.mjs';

const RSS = `<?xml version="1.0"?><rss><channel><title>Old School RuneScape Recent News</title>
<item>
  <title>New Player Mobile Updates &amp; More</title>
  <dc:creator></dc:creator>
  <enclosure url="https://cdn.runescape.com/assets/img/external/oldschool/2026/newsposts/2026-12-09/thumb.jpg" type="image/jpeg" length="0"/>
  <description><![CDATA[ Mobile updates aimed at new players, plus tweaks &amp; fixes to TFA. ]]></description>
  <category>Game Updates</category>
  <link>https://secure.runescape.com/m=news/new-player-mobile-updates--more?oldschool=1</link>
  <pubDate>Wed, 09 Dec 2026 11:00:00 GMT</pubDate>
  <guid isPermaLink="true">https://secure.runescape.com/m=news/new-player-mobile-updates--more?oldschool=1</guid>
</item>
<item>
  <title>Game Status Information Centre</title>
  <description>A post for planned downtime.</description>
  <category>Technical</category>
  <link>https://secure.runescape.com/m=news/game-status?oldschool=1</link>
  <pubDate>Tue, 08 Dec 2026 09:00:00 GMT</pubDate>
</item></channel></rss>`;

test('parseRss reads posts, decoding entities and CDATA', () => {
  const items = parseRss(RSS);
  assert.equal(items.length, 2);
  assert.equal(items[0].title, 'New Player Mobile Updates & More');
  assert.equal(items[0].description, 'Mobile updates aimed at new players, plus tweaks & fixes to TFA.');
  assert.equal(items[0].category, 'Game Updates');
  assert.equal(items[0].date, '2026-12-09T11:00:00.000Z');
  assert.match(items[0].image, /thumb\.jpg$/);
  assert.equal(items[0].id, 'https://secure.runescape.com/m=news/new-player-mobile-updates--more');
  assert.equal(items[1].image, null);
});

test('plain strips wiki markup', () => {
  assert.equal(plain("The [[Grand Exchange|GE]] now shows '''buy limits''' {{sic}}.<ref>Jagex</ref>"), 'The GE now shows buy limits .');
  assert.equal(decode('A &#8211; B &lt;3'), 'A – B <3');
  assert.equal(decode('&lt;b&gt;Bold&lt;/b&gt; text'), 'Bold text');
});

test('summariseWikitext pulls sections, intro and key bullet points', () => {
  const text = `{{Update|date=9 December 2026}}
Today's game update is being delayed by ~30 minutes while we work to resolve a technical issue.

The 45-minute countdown timer will begin at 11:15 AM UTC with the game update launching at noon.

This week we're bringing a batch of [[mobile]] changes for '''new players''', and fixes to [[Tutorial Island|TFA]].

==Mobile changes==
* The [[minimap]] can now be resized on phones and tablets.
* Short.
* We have a brand new set of features coming, including:
* 9:00 - Looking back on the year in the monthly video
* New players now get a guided tour of the [[Settings]] menu on mobile.
==Bug fixes==
* Fixed an issue where the [[Grand Exchange]] interface could overlap the chatbox.
==Changes==
* ignored
`;
  const s = summariseWikitext(text);
  assert.deepEqual(s.sections, ['Mobile changes', 'Bug fixes']);
  assert.match(s.intro, /^This week we're bringing a batch of mobile changes for new players, and fixes to TFA\.$/);
  assert.deepEqual(s.points, [
    'The minimap can now be resized on phones and tablets.',
    'New players now get a guided tour of the Settings menu on mobile.',
    'Fixed an issue where the Grand Exchange interface could overlap the chatbox.',
  ]);
});
