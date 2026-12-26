# SIGNAL — deployment handoff

This is a static website. It has no server-side runtime, database, build pipeline or secrets. The production root is this folder (`index.html` is at the root).

## Verified account links
- GitHub profile: https://github.com/Suryanshu-Chakra
- Public repository verified for the AI Business Intelligence Agent: https://github.com/Suryanshu-Chakra/AI-Business-Intelligence-Agent
- Other project case studies currently link to the GitHub profile because a dedicated public repository has not been verified for each one.

## Deploy with Vercel
1. Push this folder to a GitHub repository (recommended name: `signal-portfolio`).
2. Import that repository into Vercel.
3. Framework preset: Other.
4. Root directory: `./`.
5. Build command: leave empty.
6. Output directory: `.` (the folder containing `index.html`).
7. Deploy.
8. Verify the homepage, all nine `case-study.html?id=...` routes, images, mobile layout, timeline, menu, cursor response on the identity model, elliptical orbit motion, background particles and project canvases on the generated Vercel URL.
9. Add a custom domain only after choosing the final domain. Then add the domain to Vercel and update the canonical URL, Open Graph image URL and sitemap.

The included `vercel.json` adds basic browser security headers and long-lived caching for local assets. Vercel supplies HTTPS for deployed domains.

## Deploy with GitHub Pages instead
1. Push this folder's contents to the root of a GitHub repository.
2. In GitHub, open Settings → Pages.
3. Select Deploy from a branch, choose `main` and `/ (root)`, then Save.
4. Wait for the Pages deployment to finish and test the public URL.

## Before public launch
- Confirm exact domain / subdomain.
- Confirm the other project source repositories or keep their source links as profile-level links.
- Supply dashboard and application screenshots if they should appear in case studies.
- Confirm the regression metric behind the CV's reported 85% flight-price prediction result before treating it as a formal model metric.
- Review personal photo use and the public contact email.
- After the final domain is known, add a canonical URL and an absolute sitemap URL.

## Local test
Run `python start_signal.py` (Windows: double-click `START_SIGNAL.bat`) from this directory. The server opens a local URL. Keep its terminal window open.
