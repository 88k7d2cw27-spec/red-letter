# ENT practice website

Separate from the Red Letter app; it only shares this repository.

- `details.json`: name, Ahpra number, phone and so on. Anything blank shows as a dark tag on the site.
- `pages/`: the text of each page.
- `style.css`, `face.mjs`: the design and the drawing.
- Run `node build.mjs` (Node 20.11+). The website is `dist/`, ready for any static host. `dist-preview/preview.html` is every page in one file.

The site asks search engines not to list it until every detail is filled in.

## Before it goes live

- The surgeon reviews all clinical wording.
- Check it against the Medical Board's [cosmetic surgery advertising guidelines](https://www.medicalboard.gov.au/Codes-Guidelines-Policies/Guidelines-for-registered-medical-practitioners-who-advertise-cosmetic-surgery.aspx). No testimonials; registration number and type shown.
- Before and after photos: only real patients of this surgeon, unedited, with separate consent and an outcomes warning.
- Don't name or hint at prescription-only cosmetic injectables ([TGA](https://www.tga.gov.au/resources/guidance/complying-restrictions-advertising-prescription-medicines-public)).

## Advertising rules

Checked on 28 December 2026 against the Medical Board's cosmetic surgery advertising guidelines (1 July 2023), its cosmetic surgery practice guidelines, and Ahpra's advertising and titles guidance. Keep to these when editing:

- Never "facial plastic surgeon" or "plastic surgeon". Describe training and experience in facial plastic surgery instead ([2024] FCA 995).
- No testimonials, reviews or links to them. No discounts, offers or packages.
- No words that idealise or minimise surgery, such as perfect, sculpt, artistry, transform, natural-looking, safe, simple, quick or gentle.
- Don't describe normal features as flaws, or promise confidence or happiness.
- Before-and-after photos have their own rules (sections 6.3 to 6.10). Read them first.
- Keep the caption on the portrait so it can't be taken for a surgical result.
- If prices are ever added, give the total cost, not only the surgeon's fee.
