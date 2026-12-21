# TAZZRUGS v007 editor field map

## Website → Main Website + Design
SEO; logo/brand; announcement; hero media/copy; section order; Finished Rugs copy; Past Work copy; styles; process; streamlined custom-quote copy/form choices; gift cards; gallery copy; reviews; FAQ; contact/socials; galaxy/stars/headline/typography controls.

## Website → Finished Rug Listings
Add/remove/reorder listings; Available/Sold/Hidden status; photo; photo Fit/Position/Zoom; name; price display; size; shape; material; stock label; description; Shopify product-reference ID; Shopify variant ID.

**Sold behavior:** status `sold` automatically moves the item out of Finished Rugs and into Past Work with a SOLD treatment.

## Website → Website Photos / Gallery
Add/remove/reorder gallery images. The public main page displays only the first five in a compact row/swipe strip. Each image keeps Fit/Position/Zoom controls.

## Website → Shopify Connection
Checkout-domain reference; checkout-live switch; gift-packing settings; website shipping reference values. Keep checkout-live OFF until the real Shopify handoff has been tested.

## Policies → Website Policies
Shipping; Refund & Return; Privacy; Terms; Contact. Policy content is stored as editable sections with paragraphs and bullet points.

## `/admin/analytics.html`
Private first-party analytics dashboard. Requires the owner-only `TAZZ_ANALYTICS_TOKEN` configured in the new Netlify project.


### v007 simplifications
- Quote form: one Name field plus one editable contact field for email OR text number; no customer social-handle field.
- Gift cards: e-gift card only.
- Gallery: first five gallery images are shown in the compact main-page strip. The large default slideshow was removed from the editor to keep the public page short and fast.

- Socials: Instagram, TikTok, Facebook, and YouTube labels/handles/URLs are editable.
