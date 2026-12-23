# Privacy policy: Vladan Toolkit

_Last updated: December 23, 2026_

Vladan Toolkit does **not collect or sell any personal or browsing data**, and has no servers of its own.
Everything runs inside your browser, except the two lookups described under "Outside services"; one of them
(dislike counts, which is off by default) sends the id of the YouTube video you open when you turn it on.

- **What is stored:** only your on/off choice for each feature (the video quality, watched threshold, cookie banner mode and SponsorBlock categories you pick, and the sites you paused), in Chrome's
  extension storage (`chrome.storage.sync`), so it follows your Chrome profile. It never leaves Google's Chrome
  sync.
- **What runs on websites:**
  - **YouTube** (www.youtube.com): stylesheets that hide Shorts and watched videos in Subscriptions; direct
    Shorts links open in the regular watch player (a rule Chrome applies itself); scripts that
    skip sponsor segments in the video you're watching, show its dislike count, set the video quality you
    picked, and pick its original audio track and title (the title comes from YouTube's own oEmbed address on
    youtube.com, like the page's other requests).
  - **Reddit** (www.reddit.com, old.reddit.com, sh.reddit.com): a stylesheet that hides ads, awards, promos and trending searches; the
    machine translation parameter (`tl=`) is removed from Reddit addresses (a rule Chrome applies itself).
  - **LinkedIn** (www.linkedin.com): a script that hides promoted and suggested posts in the feed.
  - **All websites:** cookie consent popups are rejected or hidden (using DuckDuckGo's open source
    autoconsent rules, bundled in the extension); newsletter/signup popups, chat widgets, sites' own
    notification popups and Google's One Tap sign in prompt are hidden;
    notification permission requests you didn't make are answered "no"; "Leave site?" prompts are stopped on
    pages you didn't edit; sites' blocks on copying, pasting and right-clicking are undone; tracking parameters
    are stripped when you copy a link; links through
    known redirect pages (Google, Facebook, Reddit, LinkedIn, Outlook Safe Links, Bing and others) go straight to their real address; countdown timers and "only 2 left"
    messages are outlined. To do this the extension looks at the page inside your browser. Tracking parameters such as
    `utm_source` and `fbclid` are removed from web addresses before pages load; Chrome applies those rules itself.
    None of this records or sends page content anywhere.
- **Outside services** (no cookies or account details are sent to either):
  - To skip sponsors, the extension asks [SponsorBlock](https://sponsor.ajay.app) (a free, community
    database) which parts of a video to skip. It sends only the **first 4 characters of a hash of the video's
    id**, which matches many unrelated videos, and picks the right video from the answer locally, so SponsorBlock
    can't tell which video you watch. Switch "Skip sponsors in YouTube videos" off to stop these requests.
  - To show dislike counts, the extension asks [Return YouTube Dislike](https://returnyoutubedislike.com) for
    the count of the video you open. This feature is **off by default**; when turned on, the request contains the
    **video's id**, so that service can see which videos are opened (see "What data do you collect" in
    [their FAQ](https://returnyoutubedislike.com/faq)). Switch "Show YouTube dislikes" off to stop these requests.
- **No analytics, tracking, ads, or remote code.**

The source code is public: https://github.com/vladanp/vladan-toolkit-extension

Questions: open an issue at https://github.com/vladanp/vladan-toolkit-extension/issues
