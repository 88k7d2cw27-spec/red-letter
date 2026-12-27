# ENT practice website

Separate from the Red Letter app; it only shares this repository.

- `details.json`: name, Ahpra number, phone, fees and so on. Anything blank shows as a dark tag on the site.
- `pages/`: the text of each page.
- `style.css`, `face.mjs`: the design and the drawing.
- Run `node build.mjs` (Node 20.11+). The website is `dist/`, ready for any static host. `dist-preview/preview.html` is every page in one file.

The site asks search engines not to list it until every detail is filled in.

## Before it goes live

- The surgeon reviews all clinical wording.
- Check it against the Medical Board's [cosmetic surgery advertising guidelines](https://www.medicalboard.gov.au/Codes-Guidelines-Policies/Guidelines-for-registered-medical-practitioners-who-advertise-cosmetic-surgery.aspx). No testimonials; registration number and type shown.
- Before and after photos: only real patients of this surgeon, unedited, with separate consent and an outcomes warning.
- Don't name or hint at prescription-only cosmetic injectables ([TGA](https://www.tga.gov.au/resources/guidance/complying-restrictions-advertising-prescription-medicines-public)).
