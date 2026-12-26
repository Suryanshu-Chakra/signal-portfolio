# SIGNAL intro motion update

This update restores the ambient motion in the introduction and keeps the rest of the approved portfolio intact.

## What changed
- The portrait remains a front-facing point-cloud model. It does not continuously rotate around an axis.
- Cursor interaction now adds restrained depth parallax and a localized particle response around the pointer.
- Three elliptical orbit paths now show continuous satellite movement, short light trails, and gentle 3D precession.
- The background particle field now drifts, twinkles, and responds subtly to pointer position.
- The mobile contact portrait uses the same particle source with pointer/touch response and slow CSS ellipse motion.
- The existing chapter-change circular transition, project sculptures, project thumbnails, scroll reveals, menu, and timeline are preserved.
- `prefers-reduced-motion` is respected. When the operating system/browser requests reduced motion, continuous decorative movement is intentionally minimized.

## Files changed
- `app.js`
- `styles.css`
- `index.html`
- `README.md`
- `OPEN_ME_FIRST.txt`
- `DEPLOYMENT.md`

No project descriptions, CV facts, project models, or case-study content were intentionally changed.
