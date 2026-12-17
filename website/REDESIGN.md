# Pamasko Wheel landing page

## Mobile navigation follow-up

The sticky header opens into one panel with four section links, Privacy and the APK download. Short landscape screens use two columns. The desktop header marks the current section and shows the download when the hero action leaves view. The design draws on [Navbar Gallery](https://www.navbar.gallery/mobile-navigation), [21st](https://dev.21st.dev/%40mohitsapat/components/navbar/non-sticky-navbar), [Mobbin](https://mobbin.com/explore/mobile/ui-elements/tab-navigation) and [W3C disclosure navigation](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/).

Chrome checks covered 320, 375, 384, 390, 568, 768, 1024 and 1440px widths. They included APK visibility, Game modes navigation, Escape and focus return, outside dismissal, resizing, reduced motion, Privacy and opening without JavaScript. Safari and physical devices remain untested.

## PW-WEB-06 · Social preview and homepage snowfall

The share artwork is 1200 × 630 and includes an Android download call to action. The shared layout supplies the site name and image dimensions, while keeping page-specific descriptions and canonical URLs.

December 17 follow-up — A fixed React canvas starts with 45–170 flakes distributed across the homepage viewport. It unmounts for reduced motion or a hidden page. The website verification passed. Chrome checks at 390px and 1440px confirmed initial coverage, continued rendering through the closing section, pointer pass-through and reduced-motion shutdown. The measurements below cover the earlier hero-only implementation.

Local Chrome mobile Lighthouse 13.8.0 on December 16, 2026: the previous `refined.json` sample scored 100, LCP 1.59 s, CLS 0.004, TBT 0 ms and transfer 213,320 bytes; `snowfall.json` scored 99, LCP 2.03 s, CLS 0.004, TBT 0 ms and transfer 291,158 bytes. These are single lab samples, not field data. The extra React runtime increases transfer by approximately 78 KB. Run the documented PageSpeed checks on the deployed revision before release.

`npm run verify` passed. Chrome checks at 390px and 1440px passed for the social image URL and site name, canvas display, reduced motion, offscreen and hidden-page shutdown, and a JavaScript-disabled hero. Production social previews, PageSpeed, Safari, assistive technology, and device performance remain unverified. The independent review requested a static snow fallback; the approved behavior instead leaves the hero usable without the decorative effect.

## PW-WEB-05 · Gameplay and APK refinement

The envelope introduces the gift, the dial shows one turn, the two modes explain how to manage the gifts and the tutorial shows a complete round. The installation guide and FAQ answer the remaining download questions. The closing panel reuses the envelope seal.

- The sticky header keeps four destinations. The APK action appears as the primary hero action leaves view. The walkthrough is linked from gameplay. The existing section IDs and privacy URL remain valid.
- The dial draws a rounded arc between three stops on the exposed side of the phone. Scroll progress selects the nearest step. A clipped strip of opaque screenshots translates inside a stationary frame over 350ms. On small screens, reduced motion or script failure, the steps remain in normal reading order.
- Radio labels change text, fill and selected check together. The check and device preview provide motion. The former sliding gold background caused a temporary contrast failure.
- The GitHub release supplies the APK filename, version, size, link and digest. [Pixel guidance](https://support.google.com/pixelphone/answer/7391672?hl=en) is explicitly scoped to Pixel. [Play Protect](https://support.google.com/android/answer/2812853?hl=en) is separate from store availability.
- Six single-open native disclosures share the heading alignment. If collapsing an earlier answer moves the next question behind the header, the page brings it back into view.

The layout draws on the [21st header](https://preview.21st.dev/@diarmuradi/components/header-2), [accordion](https://21st.dev/@alwkala/components/accordion), [React Bits Stepper](https://reactbits.dev/components/stepper), [Taste Skill](https://www.tasteskill.dev/) and [Awwwards mobile guidance](https://www.awwwards.com/mobile-excellence-guidelines.pdf). No new runtime packages.

### Local verification

The ignored dist/pw-redesign directory contains prior and refined screenshots and recordings, mobile captures, Playwright scripts and refined.json. Chrome and Firefox passed verify5.cjs. Chrome nav5.cjs covered header handoff and landscape navigation. motion5.cjs sampled 87 frames with no translucent screens or gaps under reversals and 112 label color pairs with a minimum contrast of 8.76:1. faq5.cjs verified the visibility fix at 320, 390 and 1440px. Initial Chrome axe scan found no violations.

Mobile Lighthouse scored 100 for performance, accessibility, best practices and SEO. LCP was 1.59s and CLS 0.004 in one local run. WebKit runner versions differ. Safari, assistive technology, hardware playback, actual Android installation and field performance remain unverified.

## Historical PW-WEB-04 · Brand and usability audit

The host needs to recognize a Filipino Christmas gift game, see the actual Android wheel and decide whether to download it. The previous hero used a decorative wheel, two identical download buttons, a separate install link and a category label that repeated the release line. Repeated italic fragments and all-caps labels made the headings interchangeable.

### Decisions and reference comparison

Playwright opened each live example and inspected the hero, next viewport and narrow layout. These patterns informed design judgments. The comparison does not establish conversion rates.

- [Things](https://culturedcode.com/things/) gives one identifiable object priority. The new illustration puts the actual Android screen inside an original red envelope. Its gold seal repeats the geometry of the brand mark.
- [Duolingo](https://www.duolingo.com/) keeps the primary action distinct and moves it into the header on scroll. The header now offers the APK as the main button leaves view, preserving keyboard focus. On mobile we keep the action above the artwork so it stays reachable on short screens.
- [Partiful](https://partiful.com/) pairs a short headline with an event-specific visual. Pamasko uses a single plain-language promise and keeps the app visible alongside it on desktop.
- [Proximity](https://lawsofux.com/law-of-proximity/) informed grouping the version, size and beta status beneath the action. [Nielsen’s heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) informed the single current step, plain headings, visible menu state and checksum feedback. Fitts’s law informed generous primary controls. The 44px target is a project choice above the [WCAG 2.2 AA minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).

### Design system

Use global.css as the token source. Bricolage Grotesque 700 carries the wordmark, headline, section titles, steps and actions. Use system sans for instructions and metadata. The hero scales to 96px, section titles to 52px and body text starts at 17px. Reserve pine for primary actions and product sections, cream for reading, sand for guidance and privacy, red for active steps, gold for dark-surface actions. Give the envelope the strongest festive detail.

Use DownloadActions for release links, PhonePreview for the device and Icon for 24-unit rounded outline icons with 1.8-unit strokes. Buttons and radio segments share the control radius. Keep ordinary section titles free of prefixes. Use numbers only where the sequence matters. The phone settles into the envelope in browsers with scroll timelines. The stationary fallback retains the complete illustration.

### Evidence

In ignored dist/pw-redesign compare after1440hero.png and after390hero.png from PW-WEB-03 with final1440hero.png and final390hero.png. Additional captures include small.png at 320px, the dial, mode selection, installation stack and FAQ. Reference captures use things, duo and partiful prefixes. The revised mobile hero keeps the real wheel and primary action in the same 390×844 viewport.

Local Lighthouse mobile scored 100 for performance, accessibility, best practices and SEO. LCP was 1.51s and CLS 0.004 in this sample. Chrome axe reported zero initial violations. Chrome and Firefox passed the interaction script. Follow-up review checked keyboard focus, download handoff and short landscape navigation. See the pre-release plan for outstanding manual checks.

## Historical PW-WEB-03 specification and baseline

The existing hero gives most of its space to a mostly empty phone screen. Three cropped setup previews separate actions from their context. Installation guidance is easy to skim past. Keep the existing Astro routes, release configuration and native controls.

1. Lead with the brand’s textured parol, envelopes and wheel. Keep Android, download, gameplay and install links immediately available. Follow with the offline and privacy benefits.
2. Pair a bounded desktop dial with full Android screens and three selectable steps. One scroll fraction drives the arc and screen in either direction. Small screens, reduced motion and failed scripts get the full ordered story inline.
3. Compare modes with radio buttons, then offer the silent tutorial on demand. Stack five Android instructions on tall desktops, keeping warnings, checksum and permission restoration readable. Close with privacy, FAQ and download.
4. Use native scrolling, semantic HTML and CSS first. No new runtime packages. Target WCAG 2.2 AA, visible keyboard focus, 44px primary targets, no overflow at 320px, LCP ≤2.5s, CLS ≤0.1, INP ≤200ms and Lighthouse mobile performance ≥90.

Accept after production build, release check, Playwright scroll reversal and exit, keyboard and mobile interaction, fallback checks, screenshot comparison, accessibility and performance review. Real Android acceptance remains separate.

## Reference notes and implementation

Live desktop inspection on December 16, 2026 covered [Apple PH](https://www.apple.com/ph/), [AirPods Pro](https://www.apple.com/ph/airpods-pro/), [MacBook Neo](https://www.apple.com/ph/macbook-neo/) and [Superlist](https://www.superlist.com/). Keep the download action visible as the product story changes. Use a single message in the hero. The reel’s dial (10–15s), stacking cards (20–25s) and sticky list (40–45s) informed the gameplay and install sections. The mode spotlight uses one selected example at a time.

[ElasticGridScroll](https://github.com/codrops/ElasticGridScroll/) suggested restrained layered movement. [Awwwards](https://www.awwwards.com/), [21st](https://21st.dev/) and [Motion](https://motion.dev/) served as gallery and component references. Codrops StickyGridScroll, Sticky Sections and Scroll3DGrid returned 403, so the reel and Apple product pages supplied the sticky examples. Lapa returned 403, with Awwwards covering gallery research. GSAP showcase timed out. [ScrollTrigger docs](https://gsap.com/docs/v3/Plugins/ScrollTrigger/) were accessible. Native sticky positioning and a single requestAnimationFrame scheduled on scroll or resize cover this interaction without a library.

Hero uses a scroll-linked CSS rotation clipped to the original artwork where supported. HowToPlay maps the sticky travel distance to the SVG and active button. Keyboard activation scrolls to the same positions. GameModes uses native radios and CSS. InstallGuide stacks only at 1024 × 800 or larger with standard motion. The video uses native controls, a poster and a separate file link. All APK actions use release.ts.

## UX and verification

The primary download action remains reachable in the header (Fitts). Secondary actions lead to the walkthrough and installation help without competing with the download (Hick). Numbered steps and one current item support recognition. Radios, details and video controls retain familiar keyboard behavior (Jakob). The installation guide keeps the trust decision, Play Protect warning and permission restoration explicit. Review caught two defects. Expanding the checksum now preserves sticky positioning and each navigation menu identifies a single current section.

Local production preview, one mobile Lighthouse run per version, same Windows machine. These are lab measurements.

| Measure | Original | Redesign |
| --- | ---: | ---: |
| Performance / accessibility / best practices / SEO | 100 each | 100 each |
| LCP | 0.92 s | 1.74 s |
| CLS / total blocking time | 0 / 0 ms | 0 / 0 ms |
| Initial transfer | 206,073 B | 231,159 B |
| Built homepage HTML including inline scripts | 28,268 B | 29,650 B |
| Built CSS total | 19,131 B | 24,011 B |

The larger illustration adds transfer cost. On the 390px capture the complete wheel is now visible where only the top of the phone used to fit. Desktop visitors can inspect uncropped setup and result screens. No initial MP4 request in Chrome or Firefox. A Chrome scroll sample with 4× CPU slowdown, 150ms latency and 200 kB/s download recorded no long tasks over 240 animation frames. Field INP, production performance and real-device smoothness remain unknown.

Playwright passed in Chrome and Firefox for 320–1440px layout checks, menu navigation, step selection and reversal, mode switching, expanded checksum visibility, FAQ, reduced motion, JavaScript off and privacy navigation. Chrome also passed clipboard comparison, 60-second video playback start/pause and axe (zero violations in the initial view). WebKit did not launch successfully with the available runner. Check Safari, real Android, screen readers and the hosted canonical URL before release. No Android install or signing check was performed.

Local evidence is under ignored dist/pw-redesign at the repository root. Screenshots use before, live and after prefixes with viewport widths. Desktop screenshots are captured at half pixel density. Lighthouse JSON, interaction scripts and the dial, modes, watch, stack and closing captures are alongside them.
