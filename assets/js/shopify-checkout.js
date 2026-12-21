/*
 * TAZZRUGS → Shopify checkout hand-off (cart permalinks).
 * Builds https://<shop>.myshopify.com/cart/<variantId>:<qty>,<variantId>:<qty>?... links.
 * Shopify turns that link into a real Shopify checkout (prices, shipping, tax and payment
 * are all computed by Shopify). Nothing here creates or edits anything in Shopify.
 */
(function (root) {
  'use strict';

  function checkoutError(code, message) {
    var err = new Error(message);
    err.code = code;
    return err;
  }

  // Accepts 51281551622373, "51281551622373" or "gid://shopify/ProductVariant/51281551622373".
  function normalizeVariantId(id) {
    var raw = id === null || id === undefined ? '' : String(id).trim();
    if (!raw) throw checkoutError('INVALID_VARIANT_ID', 'Shopify variant ID is empty.');
    var gid = /^gid:\/\/shopify\/ProductVariant\/(\d+)(?:\?.*)?$/i.exec(raw);
    if (gid) return gid[1];
    if (/^\d+$/.test(raw) && /[1-9]/.test(raw)) return raw.replace(/^0+/, '');
    throw checkoutError('INVALID_VARIANT_ID', 'Invalid Shopify variant ID: "' + raw + '".');
  }

  function cleanHostname(value) {
    return String(value || '')
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/[\/?#].*$/, '')
      .replace(/\.$/, '')
      .toLowerCase();
  }

  function isShopifyHost(host) {
    return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(host);
  }

  function sameSite(a, b) {
    var strip = function (h) { return h.replace(/^www\./, ''); };
    return !!a && !!b && strip(a) === strip(b);
  }

  // Which Shopify host should receive the cart link?
  // Prefers commerce.shopify_domain (the *.myshopify.com store address). Falls back to the
  // older checkout_domain field. Never returns the website's own hostname, because after
  // tazzrugs.com points at Netlify a /cart link there would 404 instead of reaching Shopify.
  function resolveShopHost(commerce, storefrontHostname) {
    var site = cleanHostname(storefrontHostname);
    var candidates = [commerce && commerce.shopify_domain, commerce && commerce.checkout_domain];
    var sawSiteHost = false;
    for (var i = 0; i < candidates.length; i++) {
      var host = cleanHostname(candidates[i]);
      if (!host) continue;
      if (sameSite(host, site) && !isShopifyHost(host)) { sawSiteHost = true; continue; }
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) {
        throw checkoutError('INVALID_DOMAIN', 'Invalid Shopify checkout domain: "' + host + '".');
      }
      return host;
    }
    if (sawSiteHost) {
      throw checkoutError('CHECKOUT_DOMAIN_LOOP', 'The checkout domain is this website itself. Set Shopify store domain (e.g. yourstore.myshopify.com) in the Shopify Connection settings.');
    }
    throw checkoutError('NOT_CONNECTED', 'Shopify checkout domain is not set.');
  }

  function itemTitle(item) {
    return (item && (item.title || item.id)) || 'item';
  }

  /*
   * commerce: content/commerce.json object
   * cart:     [{variant_id, quantity?, type?, title?}, ...]
   * opts:     {giftPacking: boolean, storefrontHostname: string}
   * returns:  checkout URL string
   */
  function buildCheckoutUrl(commerce, cart, opts) {
    commerce = commerce || {};
    opts = opts || {};
    if (!commerce.shopify_connected) {
      throw checkoutError('NOT_CONNECTED', 'Shopify checkout is not connected yet.');
    }
    var items = Array.isArray(cart) ? cart : [];
    if (!items.length) throw checkoutError('EMPTY_CART', 'Cart is empty.');

    var host = resolveShopHost(commerce, opts.storefrontHostname);

    var totals = Object.create(null);
    var order = [];
    var missing = [];
    var invalid = [];
    function add(variantId, qty) {
      if (!totals[variantId]) { totals[variantId] = 0; order.push(variantId); }
      totals[variantId] += qty;
    }

    items.forEach(function (item) {
      var raw = item && item.variant_id;
      if (raw === undefined || raw === null || String(raw).trim() === '') {
        missing.push(itemTitle(item));
        return;
      }
      var vid;
      try { vid = normalizeVariantId(raw); } catch (e) { invalid.push(itemTitle(item)); return; }
      var qty = Math.floor(Number(item.quantity === undefined ? 1 : item.quantity));
      if (!(qty >= 1)) qty = 1;
      add(vid, qty);
    });

    if (missing.length) {
      var e1 = checkoutError('MISSING_VARIANT', 'No Shopify variant ID for: ' + missing.join(', '));
      e1.items = missing;
      throw e1;
    }
    if (invalid.length) {
      var e2 = checkoutError('INVALID_VARIANT_ID', 'Invalid Shopify variant ID for: ' + invalid.join(', '));
      e2.items = invalid;
      throw e2;
    }

    // Gift packing only applies to shipped rugs, not e-gift cards.
    var hasPhysical = items.some(function (x) { return x && x.type !== 'gift'; });
    if (opts.giftPacking && hasPhysical) {
      var packRaw = commerce.gift_packing_variant_id;
      if (packRaw === undefined || packRaw === null || String(packRaw).trim() === '') {
        throw checkoutError('GIFT_PACKING_MISSING', 'Gift packing has no Shopify variant ID.');
      }
      add(normalizeVariantId(packRaw), 1);
    }

    var lines = order.map(function (id) { return id + ':' + totals[id]; });
    var source = String(commerce.checkout_source || 'tazzrugs_custom_site');
    var params = [
      'ref=' + encodeURIComponent(source),
      'attributes[checkout_source]=' + encodeURIComponent(source),
      'utm_source=' + encodeURIComponent(source),
      'utm_medium=secure_checkout'
    ];
    var discount = opts.discountCode ? String(opts.discountCode).trim() : '';
    if (discount) params.push('discount=' + encodeURIComponent(discount));
    var query = params.join('&');

    return 'https://' + host + '/cart/' + lines.join(',') + '?' + query;
  }

  var api = { normalizeVariantId: normalizeVariantId, buildCheckoutUrl: buildCheckoutUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TazzShopifyCheckout = api;
})(typeof window !== 'undefined' ? window : globalThis);
