// Read-only Shopify Admin API sync for TAZZRUGS:
// Pulls finished rugs (products), gift card amounts, gift packing, and all website
// content metaobjects so Shopify is the one place Dylan edits everything.
// Activates automatically once SHOPIFY_SHOP_DOMAIN and SHOPIFY_ADMIN_TOKEN are set in Netlify env vars.
// Never modifies Shopify data.

const API_VERSION = '2026-01';

export const SYNC_QUERY = `
  query TazzRugsFullSync($firstProducts: Int!, $firstMeta: Int!) {
    products(first: $firstProducts, sortKey: UPDATED_AT, reverse: true) {
      nodes {
        id
        title
        handle
        status
        productType
        tags
        description
        featuredMedia {
          preview {
            image {
              url
              altText
            }
          }
        }
        variants(first: 25) {
          nodes {
            id
            title
            price
            availableForSale
            inventoryQuantity
            selectedOptions {
              name
              value
            }
          }
        }
      }
    }
    homepage: metaobjects(type: "tazzrugs_homepage", first: 5) {
      nodes {
        handle
        fields {
          key
          value
          reference {
            ... on MediaImage {
              image { url altText }
            }
          }
        }
      }
    }
    sections: metaobjects(type: "tazzrugs_sections", first: 5) {
      nodes {
        handle
        fields {
          key
          value
          reference {
            ... on MediaImage {
              image { url altText }
            }
          }
        }
      }
    }
    galleryPhotos: metaobjects(type: "tazzrugs_gallery_photo", first: $firstMeta) {
      nodes {
        handle
        fields {
          key
          value
          reference {
            ... on MediaImage {
              image { url altText }
            }
          }
        }
      }
    }
    processSteps: metaobjects(type: "tazzrugs_process_step", first: $firstMeta) {
      nodes {
        handle
        fields {
          key
          value
        }
      }
    }
    faqItems: metaobjects(type: "tazzrugs_faq_item", first: $firstMeta) {
      nodes {
        handle
        fields {
          key
          value
        }
      }
    }
  }
`;

const NON_RUG_TYPES = new Set(['gift card', 'gift packing', 'shipping protection']);
const NON_RUG_HANDLES = new Set(['tazzrugs-gift-card', 'upgraded-gift-packing', 'shipping-protection']);
const HIDE_TAGS = new Set(['hide-from-site', 'website-hidden', 'hidden-on-site']);

function numericIdFromGid(gid) {
  return String(gid || '').split('/').pop() || '';
}

function fieldsToMap(fields = []) {
  const out = {};
  for (const f of fields || []) {
    if (!f || !f.key) continue;
    const imgUrl = f.reference?.image?.url || null;
    out[f.key] = imgUrl ? { value: f.value, url: imgUrl, altText: f.reference?.image?.altText || '' } : f.value;
  }
  return out;
}

function strVal(v) {
  if (v == null) return '';
  if (typeof v === 'object' && 'value' in v) return String(v.value || '').trim();
  return String(v).trim();
}

function imgVal(v) {
  if (v && typeof v === 'object' && v.url) return String(v.url).trim();
  return '';
}

function extractChipMeta(product) {
  const tags = (product.tags || []).map(t => String(t || '').toLowerCase());
  const firstOpts = (product.variants?.nodes?.[0]?.selectedOptions || []);
  let material = '';
  let shape = '';
  let size = '';
  for (const opt of firstOpts) {
    const n = String(opt?.name || '').toLowerCase();
    const val = String(opt?.value || '').trim();
    if (!val || val === 'Default Title') continue;
    if (/material|yarn|fabric/.test(n) && !material) material = val;
    else if (/shape|cut/.test(n) && !shape) shape = val;
    else if (/size|dimension/.test(n) && !size) size = val;
  }
  if (!material) material = tags.includes('wool') ? 'Wool' : 'Acrylic';
  if (!shape) shape = tags.includes('shaped-rug') ? 'Shaped' : tags.includes('round') ? 'Round' : 'Custom cut';
  if (!size) size = 'Finished piece';
  return { material, shape, size };
}

export function transformShopifyData(data) {
  const productNodes = data?.products?.nodes || [];
  const variants = {};
  const finishedRugs = [];
  let giftCard = null;
  let giftPacking = null;

  for (const p of productNodes) {
    const imageUrl = p?.featuredMedia?.preview?.image?.url || null;
    const imageAlt = p?.featuredMedia?.preview?.image?.altText || p.title || '';
    const isActive = p.status === 'ACTIVE';
    const typeLower = String(p.productType || '').trim().toLowerCase();
    const handleLower = String(p.handle || '').trim().toLowerCase();
    const tagsLower = (p.tags || []).map(t => String(t || '').trim().toLowerCase());
    const shopifyProductId = numericIdFromGid(p.id);

    const parsedVariants = [];
    for (const v of p?.variants?.nodes || []) {
      const numericId = numericIdFromGid(v.id);
      if (!numericId) continue;
      const priceNum = Number(v.price);
      const avail = isActive && Boolean(v.availableForSale);
      variants[numericId] = {
        productTitle: p.title,
        variantTitle: v.title,
        price: priceNum,
        available: avail,
        inventoryQuantity: v.inventoryQuantity,
        imageUrl,
      };
      parsedVariants.push({
        title: v.title,
        variant_id: numericId,
        price: priceNum,
        available: avail,
        inventoryQuantity: v.inventoryQuantity,
      });
    }

    if (handleLower === 'tazzrugs-gift-card' || typeLower === 'gift card') {
      if (isActive && parsedVariants.length) {
        giftCard = {
          shopify_product_id: shopifyProductId,
          title: p.title,
          image: imageUrl,
          amounts: parsedVariants
            .filter(v => Number.isFinite(v.price) && v.price > 0)
            .sort((a, b) => a.price - b.price)
            .map(v => ({
              label: `$${Number(v.price) % 1 ? v.price.toFixed(2) : v.price} Gift Card`,
              value: v.price,
              variant_id: v.variant_id,
            })),
        };
      }
      continue;
    }

    if (handleLower === 'upgraded-gift-packing' || typeLower === 'gift packing') {
      if (isActive && parsedVariants[0]) {
        giftPacking = {
          price: parsedVariants[0].price,
          variant_id: parsedVariants[0].variant_id,
        };
      }
      continue;
    }

    if (!isActive) continue;
    if (NON_RUG_TYPES.has(typeLower) || NON_RUG_HANDLES.has(handleLower)) continue;
    if (tagsLower.some(t => HIDE_TAGS.has(t))) continue;
    if (!parsedVariants.length) continue;

    const primary = parsedVariants.find(v => v.available) || parsedVariants[0];
    const anyAvailable = parsedVariants.some(v => v.available);
    const totalStock = parsedVariants.reduce((sum, v) => sum + (Number(v.inventoryQuantity) > 0 ? Number(v.inventoryQuantity) : 0), 0);
    const chips = extractChipMeta(p);

    const rug = {
      id: p.handle || `shopify-${shopifyProductId}`,
      shopify_product_id: shopifyProductId,
      shopify_handle: p.handle || '',
      enabled: true,
      title: p.title,
      price: primary.price,
      material: chips.material,
      shape: chips.shape,
      size: chips.size,
      stock: totalStock > 0 ? String(totalStock) : '',
      stock_label: anyAvailable ? (totalStock === 1 ? 'One-of-one piece' : 'Limited stock left') : 'Sold out',
      description: String(p.description || '').trim() || `Hand-tufted ${p.title} made by TAZZRUGS.`,
      image: imageUrl || '',
      alt: imageAlt || p.title,
      variant_id: primary.variant_id,
      status: anyAvailable ? 'available' : 'sold',
      image_fit: 'contain',
      image_position: 'center',
      image_zoom: 1,
    };
    if (parsedVariants.length > 1) {
      rug.variants = parsedVariants.map(v => ({
        title: v.title,
        variant_id: v.variant_id,
        price: v.price,
      }));
    }
    finishedRugs.push(rug);
  }

  // Metaobjects -> site & gallery overrides
  const hpNode = (data?.homepage?.nodes || []).find(n => n.handle === 'main') || data?.homepage?.nodes?.[0];
  const secNode = (data?.sections?.nodes || []).find(n => n.handle === 'main') || data?.sections?.nodes?.[0];
  const hp = hpNode ? fieldsToMap(hpNode.fields) : {};
  const sec = secNode ? fieldsToMap(secNode.fields) : {};

  const site = {};
  const setNested = (group, key, val) => {
    if (val === '' || val == null) return;
    if (!site[group]) site[group] = {};
    site[group][key] = val;
  };

  setNested('brand', 'name', strVal(hp.brand_name));
  setNested('brand', 'tagline', strVal(hp.brand_tagline));

  if (hp.announcement_enabled != null && hp.announcement_enabled !== '') {
    setNested('announcement', 'enabled', strVal(hp.announcement_enabled).toLowerCase() === 'true');
  }
  setNested('announcement', 'text', strVal(hp.announcement_text));
  setNested('announcement', 'link_text', strVal(hp.announcement_link_text));

  setNested('hero', 'eyebrow', strVal(hp.hero_eyebrow));
  const hlLines = strVal(hp.hero_headline).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (hlLines.length) setNested('hero', 'headline_lines', hlLines);
  setNested('hero', 'subline', strVal(hp.hero_subline));
  setNested('hero', 'primary_label', strVal(hp.hero_primary_button));
  setNested('hero', 'secondary_label', strVal(hp.hero_secondary_button));
  setNested('hero', 'secondary_label_mobile', strVal(hp.hero_secondary_button_mobile));
  setNested('hero', 'proof_text', strVal(hp.hero_proof_text));
  setNested('hero', 'image', imgVal(hp.hero_image));
  setNested('hero', 'caption_left', strVal(hp.hero_caption_left));
  setNested('hero', 'caption_right', strVal(hp.hero_caption_right));

  setNested('drops', 'eyebrow', strVal(hp.drops_eyebrow));
  setNested('drops', 'title', strVal(hp.drops_title));
  setNested('drops', 'lede', strVal(hp.drops_lede));

  setNested('process', 'eyebrow', strVal(hp.process_eyebrow));
  setNested('process', 'title', strVal(hp.process_title));
  setNested('process', 'lede', strVal(hp.process_lede));

  setNested('gallery', 'eyebrow', strVal(hp.gallery_eyebrow));
  setNested('gallery', 'title', strVal(hp.gallery_title));
  setNested('gallery', 'lede', strVal(hp.gallery_lede));

  setNested('theme', 'background', strVal(hp.background_color));
  setNested('theme', 'gold', strVal(hp.accent_color));
  setNested('theme', 'galaxy_image', imgVal(hp.background_image));
  setNested('theme', 'background_video_url', strVal(hp.background_video_url));

  setNested('quote', 'eyebrow', strVal(sec.quote_eyebrow));
  setNested('quote', 'title', strVal(sec.quote_title));
  setNested('quote', 'intro', strVal(sec.quote_intro));
  setNested('quote', 'intro_mobile', strVal(sec.quote_intro_mobile));
  setNested('quote', 'submit_label', strVal(sec.quote_submit_label));

  setNested('gift', 'eyebrow', strVal(sec.gift_eyebrow));
  setNested('gift', 'title', strVal(sec.gift_title));
  setNested('gift', 'lede', strVal(sec.gift_lede));
  setNested('gift', 'button_label', strVal(sec.gift_button_label));
  setNested('gift', 'card_title', strVal(sec.gift_card_title));
  setNested('gift', 'card_text', strVal(sec.gift_card_text));
  setNested('gift', 'card_image', imgVal(sec.gift_card_image));

  setNested('newsletter', 'eyebrow', strVal(sec.newsletter_eyebrow));
  setNested('newsletter', 'heading', strVal(sec.newsletter_heading));
  setNested('newsletter', 'text', strVal(sec.newsletter_text));
  setNested('newsletter', 'placeholder', strVal(sec.newsletter_placeholder));
  setNested('newsletter', 'button_label', strVal(sec.newsletter_button_label));
  setNested('newsletter', 'success_text', strVal(sec.newsletter_success_text));

  setNested('contact', 'email', strVal(sec.contact_email));
  setNested('contact', 'phone_display', strVal(sec.contact_phone));
  setNested('contact', 'location', strVal(sec.location));
  setNested('contact', 'instagram_url', strVal(sec.instagram_url));
  setNested('contact', 'tiktok_url', strVal(sec.tiktok_url));
  setNested('contact', 'facebook_url', strVal(sec.facebook_url));
  setNested('contact', 'youtube_url', strVal(sec.youtube_url));

  // Process steps
  const processSteps = (data?.processSteps?.nodes || [])
    .map(n => {
      const m = fieldsToMap(n.fields);
      return {
        number: strVal(m.step_number),
        title: strVal(m.title),
        text: strVal(m.description),
        order: Number(strVal(m.sort_order) || 999),
      };
    })
    .filter(s => s.title && s.text)
    .sort((a, b) => a.order - b.order)
    .map(({ number, title, text }) => ({ number, title, text }));
  if (processSteps.length) {
    if (!site.process) site.process = {};
    site.process.steps = processSteps;
  }

  // FAQ items
  const faqItems = (data?.faqItems?.nodes || [])
    .map(n => {
      const m = fieldsToMap(n.fields);
      return {
        question: strVal(m.question),
        answer: strVal(m.answer),
        order: Number(strVal(m.sort_order) || 999),
      };
    })
    .filter(f => f.question && f.answer)
    .sort((a, b) => a.order - b.order)
    .map(({ question, answer }) => ({ question, answer }));
  if (faqItems.length) {
    if (!site.faq) site.faq = {};
    site.faq.items = faqItems;
  }

  // Gallery photos (only overrides when at least one enabled photo with an image exists)
  const galleryPhotos = (data?.galleryPhotos?.nodes || [])
    .map(n => {
      const m = fieldsToMap(n.fields);
      const enabledRaw = strVal(m.enabled);
      return {
        image: imgVal(m.image),
        alt: strVal(m.alt_text) || strVal(m.title) || 'TAZZRUGS gallery piece',
        fit: 'contain',
        position: 'center',
        zoom: 1,
        enabled: enabledRaw === '' ? true : enabledRaw.toLowerCase() !== 'false',
        order: Number(strVal(m.sort_order) || 999),
      };
    })
    .filter(g => g.enabled && g.image)
    .sort((a, b) => a.order - b.order)
    .map(({ image, alt, fit, position, zoom }) => ({ image, alt, fit, position, zoom }));

  return {
    synced: true,
    count: Object.keys(variants).length,
    finishedRugCount: finishedRugs.length,
    variants,
    finishedRugs,
    giftCard,
    giftPacking,
    site,
    gallery: galleryPhotos.length ? galleryPhotos : null,
  };
}


// Public Shopify Storefront API (no token needed for published products).
// Used when no Admin token is configured, so finished rugs, prices, photos,
// descriptions, gift card amounts and gift packing still come from Shopify.
const PUBLIC_SHOP = 'bg0d1h-ev.myshopify.com';
const STOREFRONT_VERSION = '2026-01';
const PUBLIC_QUERY = `
  query TazzRugsPublicCatalog($first: Int!) {
    products(first: $first) {
      nodes {
        id
        title
        handle
        productType
        tags
        description
        featuredImage { url altText }
        variants(first: 25) {
          nodes {
            id
            title
            availableForSale
            price { amount }
            selectedOptions { name value }
          }
        }
      }
    }
  }
`;

export function storefrontToAdminShape(data) {
  const nodes = (data?.products?.nodes || []).map(p => ({
    id: p.id,
    title: p.title,
    handle: p.handle,
    status: 'ACTIVE',
    productType: p.productType,
    tags: p.tags || [],
    description: p.description || '',
    featuredMedia: { preview: { image: p.featuredImage ? { url: p.featuredImage.url, altText: p.featuredImage.altText } : null } },
    variants: {
      nodes: (p.variants?.nodes || []).map(v => ({
        id: v.id,
        title: v.title,
        price: v.price?.amount,
        availableForSale: v.availableForSale,
        inventoryQuantity: null,
        selectedOptions: v.selectedOptions || [],
      })),
    },
  }));
  return { products: { nodes } };
}

async function loadPublicCatalog(shop) {
  const res = await fetch(`https://${shop}/api/${STOREFRONT_VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query: PUBLIC_QUERY, variables: { first: 100 } }),
  });
  if (!res.ok) throw new Error(`Storefront HTTP ${res.status}`);
  const json = await res.json();
  if (!json?.data?.products) throw new Error('Storefront returned no products');
  const payload = transformShopifyData(storefrontToAdminShape(json.data));
  payload.source = 'shopify_storefront_public';
  payload.contentSynced = false;
  return payload;
}

export default async () => {
  const shop = (process.env.SHOPIFY_SHOP_DOMAIN || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '') || PUBLIC_SHOP;
  const token = (process.env.SHOPIFY_ADMIN_TOKEN || '').trim();
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'public, max-age=60, stale-while-revalidate=300',
  };

  if (token) {
    try {
      const res = await fetch(`https://${shop}/admin/api/${API_VERSION}/graphql.json`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-shopify-access-token': token,
        },
        body: JSON.stringify({ query: SYNC_QUERY, variables: { firstProducts: 100, firstMeta: 50 } }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.data?.products) {
          const payload = transformShopifyData(json.data);
          payload.source = 'shopify_admin';
          payload.contentSynced = true;
          return new Response(JSON.stringify(payload), { status: 200, headers });
        }
      }
    } catch (err) {}
  }

  try {
    const payload = await loadPublicCatalog(shop);
    return new Response(JSON.stringify(payload), { status: 200, headers });
  } catch (err) {
    return new Response(
      JSON.stringify({ synced: false, reason: 'Shopify public catalog fetch failed' }),
      { status: 200, headers: { ...headers, 'cache-control': 'no-store' } }
    );
  }
};
