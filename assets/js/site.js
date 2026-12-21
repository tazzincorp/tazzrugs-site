(() => {
  'use strict';

  const $=(s,c=document)=>c.querySelector(s);
  const $$=(s,c=document)=>Array.from(c.querySelectorAll(s));
  const defaults=window.TAZZ_DEFAULTS||{};
  let SITE=defaults.site||{}, PRODUCTS=defaults.products||{products:[]}, GALLERY=defaults.gallery||{slideshow:[],gallery:[]}, COMMERCE=defaults.commerce||{};
  let cart=[], activeProduct=null, slideIndex=0, slideTimer=null, slideshowPaused=false, slideshowVisible=true;

  const esc=(v='')=>String(v).replace(/[&<>'"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[ch]));
  const money=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:Number(v)%1?2:0}).format(Number(v||0));
  const safePath=(p,fallback='')=>{let v=typeof p==='string'&&p.trim()?p.trim():fallback;if(v.startsWith('/')&&!v.startsWith('//'))v='./'+v.slice(1);return v;};
  const cssUrl=p=>`url("${String(p||'').replace(/["\\]/g,'\\$&')}")`;
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,Number(n)||0));
  const track=(event,data={})=>{try{window.TazzAnalytics?.track?.(event,data)}catch(_){}};
  const safeStorage={get(key){try{return window.localStorage?.getItem(key)||null}catch(_){return null}},set(key,value){try{window.localStorage?.setItem(key,value)}catch(_){}}};

  async function loadJson(path,fallback){
    try{
      const r=await fetch(path,{cache:'no-store'});
      if(!r.ok) throw new Error(`${r.status} ${r.statusText}`);
      return await r.json();
    }catch(err){
      console.info(`TAZZRUGS: using embedded fallback for ${path}`,err.message);
      return fallback;
    }
  }

  function showToast(title,msg){
    const t=$('#toast');if(!t)return;
    t.querySelector('b').textContent=title;t.querySelector('span').textContent=msg;
    t.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>t.classList.remove('show'),3800);
  }
  function setText(sel,value){const e=$(sel);if(e)e.textContent=value??''}
  function setHeading(sel,text,accent){
    const e=$(sel);if(!e)return;e.replaceChildren();text=String(text||'');accent=String(accent||'');
    if(accent&&text.includes(accent)){
      const before=text.slice(0,text.indexOf(accent));if(before)e.append(document.createTextNode(before));
      const em=document.createElement('em');em.textContent=accent;e.append(em);
      const after=text.slice(text.indexOf(accent)+accent.length);if(after)e.append(document.createTextNode(after));
    }else e.textContent=text;
  }

  function imgUrl(path,width=1000){
    const src=safePath(path);
    if(!src||src.startsWith('data:')||src.startsWith('blob:')||location.protocol==='file:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')return src;
    return src;
  }
  function mediaStyle(item={},card=false){
    const fit=['contain','cover','fill'].includes(item.image_fit||item.fit)?(item.image_fit||item.fit):'contain';
    const pos=String(item.image_position||item.position||'center');
    const zoom=clamp(item.image_zoom??item.zoom??1,0.7,1.5)||1;
    const tf=card?`scale(var(--pz,${zoom})) translate(var(--pdx,0px),var(--pdy,0px))`:`scale(${zoom})`;
    return `object-fit:${fit}!important;object-position:${esc(pos)}!important;transform:${tf}!important;`;
  }

  function applyTheme(){
    const t=SITE.theme||{}, root=document.documentElement.style;
    const vars={
      '--bg':t.background,'--panel':t.panel,'--panel-alt':t.panel_alt,'--text':t.text,'--muted':t.muted,'--gold':t.gold,'--gold-2':t.gold_bright,'--line':t.line,
      '--headline-speed':`${Number(t.headline_speed_seconds||2.8)}s`,
      '--galaxy-opacity':String(t.galaxy_opacity??.9),'--galaxy-speed':`${Number(t.galaxy_drift_seconds||28)}s`,
      '--nebula-one-speed':`${Number(t.nebula_speed_one_seconds||24)}s`,'--nebula-two-speed':`${Number(t.nebula_speed_two_seconds||31)}s`,'--nebula-opacity':String(t.nebula_opacity??.78),
      '--star-opacity':String(t.star_opacity??.95),'--star-near-speed':`${Number(t.star_speed_near_seconds||110)}s`,'--star-mid-speed':`${Number(t.star_speed_mid_seconds||165)}s`,'--star-far-speed':`${Number(t.star_speed_far_seconds||245)}s`,'--star-glimmer-speed':`${Number(t.star_glimmer_seconds||6.5)}s`,
      '--galaxy-image':cssUrl(safePath(t.galaxy_image,'./assets/images/galaxy-background.webp')),
      '--stars-near-image':cssUrl(safePath(t.stars_near_image,'./assets/images/stars-near.webp')),
      '--stars-far-image':cssUrl(safePath(t.stars_far_image,'./assets/images/stars-far.webp')),
      '--body-size-scale':String(clamp(t.body_size_scale||1,.8,1.3)||1),'--heading-size-scale':String(clamp(t.heading_size_scale||1,.8,1.35)||1)
    };
    const density=Math.max(.55,Number(t.star_density_scale||1)),size=Math.max(.55,Number(t.star_size_scale||1));
    const tileScale=size/density,tw=Math.round(640*tileScale),th=Math.round(900*tileScale);
    vars['--star-tile-w']=`${tw}px`;vars['--star-tile-h']=`${th}px`;vars['--star-x']=`${-tw}px`;vars['--star-y']=`${th}px`;
    const colors=Array.isArray(t.headline_colors)&&t.headline_colors.length>1?t.headline_colors:['#ffdc83','#ff4965','#bb57ff','#5291ff','#ffdc83'];
    vars['--headline-gradient']=`linear-gradient(180deg,${colors.map((c,i)=>`${c} ${Math.round(i*100/(colors.length-1))}%`).join(',')})`;
    const fontMap={
      Inter:"'Inter',Arial,sans-serif",Manrope:"'Manrope',Arial,sans-serif",'Bricolage Grotesque':"'Bricolage Grotesque',Arial,sans-serif",'Cormorant Garamond':"'Cormorant Garamond',Georgia,serif",
      'DM Sans':"'DM Sans',Arial,sans-serif",Montserrat:"'Montserrat',Arial,sans-serif",'Playfair Display':"'Playfair Display',Georgia,serif",Cinzel:"'Cinzel',Georgia,serif",Oswald:"'Oswald',Arial,sans-serif",Poppins:"'Poppins',Arial,sans-serif",Lora:"'Lora',Georgia,serif",'Bebas Neue':"'Bebas Neue',Arial,sans-serif"
    };
    [t.body_font,t.heading_font].forEach(name=>{if(!name||['Inter','Manrope','Bricolage Grotesque','Montserrat','Cinzel'].includes(name)||!fontMap[name]||document.querySelector('link[data-editor-font="'+name+'"]'))return;const l=document.createElement('link');l.rel='stylesheet';l.dataset.editorFont=name;l.href='https://fonts.googleapis.com/css2?family='+name.replace(/ /g,'+')+(name==='Bebas Neue'?'':':wght@400;500;600;700')+'&display=swap';document.head.appendChild(l)});
    vars['--body']=fontMap[t.body_font]||fontMap.Manrope;vars['--display']=fontMap[t.heading_font]||fontMap['Bricolage Grotesque'];
    for(const [k,v] of Object.entries(vars))if(v!==undefined&&v!==null&&v!=='')root.setProperty(k,v);
    const metaTheme=$('meta[name="theme-color"]');if(metaTheme&&t.background)metaTheme.content=t.background;
  }

  function renderBrandSeo(){
    const seo=SITE.seo||{},b=SITE.brand||{};document.title=seo.title||'TAZZRUGS | Custom Hand-Tufted Rugs';
    const md=$('meta[name="description"]');if(md)md.content=seo.description||'';
    const ogTitle=$('meta[property="og:title"]');if(ogTitle)ogTitle.content=seo.title||document.title;
    const ogDesc=$('meta[property="og:description"]');if(ogDesc)ogDesc.content=seo.description||'';
    const social=seo.social_image||SITE.hero?.image||b.logo;const ogImg=$('meta[property="og:image"]');if(ogImg)ogImg.content=new URL(safePath(social),location.href).href;
    setText('#brandName',b.name||'TAZZRUGS');setText('#brandTagline',b.tagline||'Custom Hand-Tufted Art');setText('#footerBrand',b.name||'TAZZRUGS');setText('#giftBrand',b.name||'TAZZRUGS');
    const logo=safePath(b.logo,'./assets/images/logo.jpg');$('#brandLogo').src=imgUrl(logo,160);{const gi=$('#giftCardImage');if(gi)gi.src=imgUrl(SITE.gift?.card_image||'./assets/images/tazzrugs-gift-card.jpg',1600);}
  }

  function renderAnnouncement(){
    const a=SITE.announcement||{},box=$('#announcement');box.hidden=!a.enabled;if(!a.enabled)return;
    setText('#announcementText',a.text);const link=$('#announcementLink');link.textContent=a.link_text||'';link.href=a.link_target||'#drops';
  }

  function renderHero(){
    const h=SITE.hero||{};setText('#heroEyebrow',h.eyebrow);$('#topHeading').innerHTML=(h.headline_lines||[]).map(x=>`<span class="title-line">${esc(x)}</span>`).join('');
    setText('#heroSubline',h.subline);const p=$('#heroPrimary');p.textContent=h.primary_label||'';p.href=h.primary_target||'#drops';const s=$('#heroSecondary');s.innerHTML=`<span class="lbl-d">${esc(h.secondary_label||'')}</span><span class="lbl-m">${esc(h.secondary_label_mobile||h.secondary_label||'')}</span>`;s.dataset.target=h.secondary_target||'#quote';s.href=quoteHref(s.dataset.target);setText('#heroProof',h.proof_text);
    const art=$('#heroArt');art.src=imgUrl(h.image||'./assets/images/hero-hearts.webp',1100);art.alt=h.image_alt||'';art.style.cssText=mediaStyle(h);setText('#heroCaptionLeft',h.caption_left);setText('#heroCaptionRight',h.caption_right);$('#heroArtButton').dataset.productId=h.image_product_id||'';$('#heroArtButton').setAttribute('aria-label',h.image_product_id?'View featured rug':'View featured artwork');
    const strip=(SITE.studio_strip||[]);const stripGroup=strip.map((x,i)=>`${i?'<b aria-hidden="true">✦</b>':''}<span>${esc(x)}</span>`).join('');$('#studioStrip').innerHTML=`<div class="studio-group">${stripGroup}</div><div class="studio-group" aria-hidden="true">${stripGroup}</div>`;
  }

  function renderSectionCopy(){
    const d=SITE.drops||{};setText('#dropsEyebrow',d.eyebrow);setHeading('#dropsHeading',d.title,d.accent_phrase);setText('#dropsLede',d.lede);setText('#shopHint',d.mobile_hint);
    const pa=SITE.past||{};setText('#pastEyebrow',pa.eyebrow);setHeading('#pastHeading',pa.title,pa.accent_phrase);setText('#pastLede',pa.lede);setText('#pastEmpty',pa.empty_text);
    const st=SITE.styles||{};setText('#stylesEyebrow',st.eyebrow);setHeading('#stylesHeading',st.title,st.accent_phrase);{const sl=$('#stylesLede');if(sl){sl.textContent=st.lede||'';sl.hidden=!st.lede}}$('#styleBoard').innerHTML=(st.items||[]).map(x=>`<article class="style-lane reveal"><strong>${esc(x.title)}</strong><p>${esc(x.text)}</p></article>`).join('');{const cn=$('#capabilityNotes');if(cn){const notes=st.capability_notes||[];cn.innerHTML=notes.map(x=>`<span>${esc(x)}</span>`).join('');cn.hidden=!notes.length}}
    const pr=SITE.process||{};setText('#processEyebrow',pr.eyebrow);setHeading('#processHeading',pr.title,pr.accent_phrase);setText('#processLede',pr.lede);$('#processSteps').innerHTML=(pr.steps||[]).map(x=>`<article class="thread-step reveal"><span>${esc(x.number)}</span><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p></article>`).join('');
    const q=SITE.quote||{};setText('#quoteEyebrow',q.eyebrow);setHeading('#quoteHeading',q.title,q.accent_phrase);{const qi=$('#quoteIntro');if(qi){qi.innerHTML=`<span class="q-d">${esc(q.intro||'')}</span>`+(q.intro_mobile?`<span class="q-m">${esc(q.intro_mobile)}</span>`:'');qi.classList.toggle('has-m',!!q.intro_mobile)}}$('#quoteNotes').innerHTML=(q.notes||[]).map(x=>`<li><span class="qn-full"><b>${esc(x.label)}:</b> ${esc(x.text)}</span><details class="qn-row"><summary><b class="qn-label">${esc(x.label)}</b>${x.short?`<span class="qn-short">${esc(x.short)}</span>`:''}<i class="qn-chev" aria-hidden="true"></i></summary><div class="qn-body"><p>${esc(x.text)}</p></div></details></li>`).join('');['#quoteReassure','#heroReassure'].forEach(id=>{const el=$(id);if(!el)return;el.textContent=q.no_pressure||'';el.hidden=!q.no_pressure});setText('#quoteSubmit',q.submit_label||'Submit Custom Rug Quote Request');renderQuoteForm(q);
    const g=SITE.gift||{};setText('#giftEyebrow',g.eyebrow);setHeading('#giftHeading',g.title,g.accent_phrase);setText('#giftLede',g.lede);$('#giftPoints').innerHTML=(g.points||[]).map(x=>`<span>${esc(x)}</span>`).join('');setText('#giftAdd',g.button_label||'Add Gift Card to Cart');setText('#giftCardTitle',g.card_title);setText('#giftCardText',g.card_text);renderGiftControls(g);
    const gal=SITE.gallery||{};setText('#galleryEyebrow',gal.eyebrow);setHeading('#galleryHeading',gal.title,gal.accent_phrase);setText('#galleryLede',gal.lede);setText('#galleryMeaning',gal.meaning);setText('#slideshowBadge',gal.slideshow_badge);renderGallery();
    const rev=SITE.reviews||{};setText('#reviewsEyebrow',rev.eyebrow);setHeading('#reviewsHeading',rev.title,rev.accent_phrase);setText('#reviewsLede',rev.lede);$('#reviewsGrid').innerHTML=(rev.items||[]).map(x=>`<article class="review reveal"><div class="stars-text">${esc(x.stars||'★★★★★')}</div><p>“${esc(String(x.quote||'').replace(/^“|”$/g,''))}”</p><b>${esc(x.label)}</b></article>`).join('');
    const faq=SITE.faq||{};setText('#faqEyebrow',faq.eyebrow);setText('#faqHeading',faq.title);$('#faqList').innerHTML=(faq.items||[]).map((x)=>`<div class="faq-item"><button class="faq-question" type="button" aria-expanded="false"><span>${esc(x.question)}</span><i>+</i></button><div class="faq-answer"><div>${esc(x.answer)}</div></div></div>`).join('');
  }

  function renderQuoteForm(q){
    const f=q.fields||{},opts=(arr)=>arr.map(x=>`<option>${esc(x)}</option>`).join('');
    $('#quoteFields').innerHTML=`
      <div class="field full"><label for="quoteName">${esc(f.name_label||'Name')}</label><input id="quoteName" name="name" autocomplete="name" required></div>
      <div class="field full"><label for="preferredContact">${esc(f.contact_label||'Email or Text Number')}</label><input id="preferredContact" name="preferredContact" placeholder="${esc(f.contact_placeholder||'Enter your email address or mobile number')}" required><small class="field-help">Only one contact method is needed.</small></div>
      <div class="field"><label for="styleSelect">${esc(f.style_label||'Rug Type')}</label><select id="styleSelect" name="style" required>${opts(q.style_options||[])}</select></div>
      <div class="field"><label for="sizeSelect">${esc(f.size_label||'Approx. Size')}</label><select id="sizeSelect" name="size" required>${opts(q.size_options||[])}</select></div>
      <div class="field"><label for="budgetSelect">${esc(f.budget_label||'Budget Range')}</label><select id="budgetSelect" name="budget">${opts(q.budget_options||[])}</select></div>
      <div class="field"><label for="useSelect">${esc(f.use_label||'How will the rug be used?')}</label><select id="useSelect" name="intendedUse">${opts(q.use_options||[])}</select></div>
      <div class="field full"><label for="reference">${esc(f.reference_label||'Reference Link (optional)')}</label><input id="reference" name="referenceLink" inputmode="url" placeholder="${esc(f.reference_placeholder||'')}"></div>
      <div class="field file-field full"><label for="referenceImage">${esc(f.upload_label||'Upload Reference Image')}</label><input id="referenceImage" name="referenceImage" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"><small>${esc(f.upload_help||'Up to 8 MB')}</small></div>
      <div class="field full"><label for="idea">${esc(f.idea_label||'Tell me about the idea')}</label><textarea id="idea" name="idea" placeholder="${esc(f.idea_placeholder||'')}" required></textarea></div>`;
    $('#quoteChecks').innerHTML=`
      <label><input type="checkbox" name="giftPacking" value="Yes"> ${esc(f.gift_label||'Add upgraded gift packing +$10')}</label>
      <label><input type="checkbox" name="scotchgard" value="Yes"> ${esc(f.scotchgard_label||'Add Scotchgard fabric protector (+$10)')}</label>
      <label class="policy-check"><input type="checkbox" name="customPolicyAcknowledged" value="Yes" required> ${esc(f.policy_label||'I understand the custom-order policy.')}</label>
      <label class="policy-check"><input type="checkbox" name="quoteApprovalAcknowledged" value="Yes" required> ${esc(f.approval_label||'I understand the final quote is confirmed before production.')}</label>`;
  }

  function renderGiftControls(g){
    $('#giftAmount').innerHTML=(g.amounts||[]).map((x,i)=>`<option value="${Number(x.value||0)}" data-variant-id="${esc(x.variant_id||'')}"${i===0?' selected':''}>${esc(x.label||money(x.value))}</option>`).join('');
    // v007: e-gift cards only; no physical delivery selector is shown.

  }

  // v-options: products with more than one Shopify variant (e.g. Heart Eye Pink/Red)
  let activeVariant=null;
  function productVariants(p){
    const list=Array.isArray(p&&p.variants)?p.variants.filter(v=>v&&String(v.variant_id||'').trim()):[];
    return list.length>1?list:[];
  }
  function variantLabel(v){
    if(!v)return '';
    if(v.label)return String(v.label);
    let t=String(v.title||'').trim();
    if(!t||/^default title$/i.test(t))return '';
    const parts=t.split(' / ').map(x=>x.trim()).filter(Boolean);
    const generic=/^(100% acrylic|acrylic|hand-tufted|cotton\/acrylic|multicolor)$/i;
    const specific=parts.filter(x=>!generic.test(x));
    return (specific.length?specific:parts).join(' / ');
  }
  function withVariant(p,v){
    if(!v)return {...p};
    const label=variantLabel(v);
    return {...p,variant_id:String(v.variant_id).trim(),price:Number(v.price??p.price),option:label,size:[label,p.size].filter(Boolean).join(' · ')};
  }
  function renderModalVariants(p,sold){
    const host=$('#modalVariants');if(!host)return;
    const vs=sold?[]:productVariants(p);
    activeVariant=vs.length?(vs.find(v=>String(v.variant_id)===String(p.variant_id))||vs[0]):null;
    if(!vs.length){host.hidden=true;host.replaceChildren();return}
    const group=p.variants_label||'Choose an option';
    host.hidden=false;
    host.innerHTML=`<span class="variant-picker-label" id="modalVariantsLabel">${esc(group)}</span><div class="variant-options" role="radiogroup" aria-labelledby="modalVariantsLabel">${vs.map((v,i)=>{const on=v===activeVariant;return `<button class="variant-option${on?' selected':''}" type="button" role="radio" aria-checked="${on}" data-variant-index="${i}">${esc(variantLabel(v)||`Option ${i+1}`)}</button>`}).join('')}</div>`;
  }

  function productCard(p,sold=false){
    const status=sold?'Sold':(p.stock_label||'Limited drop');
    const action=sold?'<span class="sold-note">Sold · shown as past work</span>':`<div class="product-actions"><button class="mini-button add-cart" type="button">Add to Cart</button><button class="mini-button checkout-now" type="button">Secure Checkout</button></div>`;
    return `<article class="product-card reveal${sold?' sold-card':''}" data-product-id="${esc(p.id)}"><div class="product-media"><button class="product-open" type="button" aria-label="View ${esc(p.title)}"></button><img src="${esc(imgUrl(p.image,760))}" alt="${esc(p.alt||p.title)}" loading="lazy" decoding="async" style="${mediaStyle(p,true)}"><span class="product-tag${sold?' sold-tag':''}">${esc(status)}</span></div><div class="product-copy"><div class="product-topline"><h3>${esc(p.title)}</h3>${sold?'<strong class="sold-price">SOLD</strong>':`<strong>${money(p.price)}</strong>`}</div><div class="meta-chips"><span>${esc(p.material)}</span><span>${esc(p.shape)}</span><span>${esc(p.size)}</span></div>${action}</div></article>`;
  }

  function renderProducts(){
    const all=(PRODUCTS.products||[]).filter(p=>p.enabled!==false&&String(p.status||'available')!=='hidden');
    const available=all.filter(p=>String(p.status||'available')!=='sold');
    const sold=all.filter(p=>String(p.status||'available')==='sold');
    $('#shopGrid').innerHTML=available.map(p=>productCard(p,false)).join('')||'<p class="collection-empty">No finished rugs are currently listed. Check back for the next drop.</p>';
    $('#pastGrid').innerHTML=sold.map(p=>productCard(p,true)).join('');
    $('#pastEmpty').hidden=sold.length>0;
  }

  function renderGallery(){
    const slides=GALLERY.slideshow||[],host=$('#slidesHost'),controls=$('#slideControls');
    host.innerHTML=slides.map((x,i)=>`<figure class="hero-slide${i===0?' active':''}" aria-hidden="${i===0?'false':'true'}"><img src="${esc(imgUrl(x.image,1200))}" alt="${esc(x.alt||'TAZZRUGS rug slideshow')}" loading="${i===0?'eager':'lazy'}" decoding="async" style="${mediaStyle(x)}"></figure>`).join('');
    controls.innerHTML=slides.map((x,i)=>`<button class="dot${i===0?' active':''}" type="button" data-slide="${i}" aria-label="Show slide ${i+1}"></button>`).join('');
    const featured=(GALLERY.gallery||[]).slice(0,4);
    const phoneN=featured.length<2?featured.length:Math.min(4,featured.length-featured.length%2);
    $('#galleryGrid').innerHTML=featured.map((x,i)=>`<figure class="proof-tile reveal${i>=phoneN?' phone-skip':''}"><img src="${esc(imgUrl(x.image,720))}" alt="${esc(x.alt||'TAZZRUGS gallery image')}" loading="lazy" decoding="async" style="${mediaStyle(x)}"></figure>`).join('');
    const feature=$('.gallery-feature');if(feature)feature.hidden=slides.length===0;
    slideIndex=0;startSlideshow();
  }

  function socialIcon(network){
    if(network==='instagram')return '<span class="social-mark instagram"><svg aria-hidden="true" fill="none" stroke="white" stroke-width="1.8" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="5"></rect><circle cx="12" cy="12" r="3.8"></circle><circle cx="17.4" cy="6.7" r="1" fill="white" stroke="none"></circle></svg></span>';
    if(network==='tiktok')return '<span class="social-mark tiktok"><svg aria-hidden="true" fill="none" stroke="white" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" viewBox="0 0 24 24"><path d="M14 3v12.2a4.2 4.2 0 1 1-4.2-4.2h1.4v3H9.8a1.2 1.2 0 1 0 1.2 1.2V3h3c.6 2.7 2.1 4.1 5 4.5v3.1c-2-.1-3.6-.7-5-1.8"></path></svg></span>';
    if(network==='snapchat')return '<span class="social-mark snapchat"><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="#fff" stroke="#111" stroke-width=".7" d="M12 2.6c2.9 0 4.9 2.1 5 4.9 0 .8 0 1.6-.1 2.3.3.2.7.1 1-.1.6-.2 1.2.1 1.3.6.1.6-.5.9-1 1.1-.5.2-1.1.3-1.3.8-.3.8.9 2.4 2.6 2.8.4.1.6.3.5.6-.2.7-1.7 1-2.3 1.2-.2.1-.2.4-.3.6-.1.3-.2.5-.5.5-.5.1-1-.2-1.6-.2-.8 0-1.4.3-2 .7-.6.4-1.2.8-2 .8s-1.4-.4-2-.8c-.6-.4-1.2-.7-2-.7-.6 0-1.1.3-1.6.2-.3 0-.4-.2-.5-.5-.1-.2-.1-.5-.3-.6-.6-.2-2.1-.5-2.3-1.2-.1-.3.1-.5.5-.6 1.7-.4 2.9-2 2.6-2.8-.2-.5-.8-.6-1.3-.8-.5-.2-1.1-.5-1-1.1.1-.5.7-.8 1.3-.6.3.2.7.3 1 .1-.1-.7-.1-1.5-.1-2.3.1-2.8 2.1-4.9 5-4.9Z"/></svg></span>';
    if(network==='facebook')return '<span class="social-mark facebook"><svg aria-hidden="true" fill="white" viewBox="0 0 24 24"><path d="M13.7 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.5 1.6-1.5H17V3.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V10H7.5v3h2.8v8h3.4Z"/></svg></span>';
    return '<span class="social-mark youtube"><svg aria-hidden="true" fill="white" viewBox="0 0 24 24"><path d="M21 7.2a3 3 0 0 0-2.1-2.1C17 4.6 12 4.6 12 4.6s-5 0-6.9.5A3 3 0 0 0 3 7.2 31 31 0 0 0 2.5 12 31 31 0 0 0 3 16.8a3 3 0 0 0 2.1 2.1c1.9.5 6.9.5 6.9.5s5 0 6.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8ZM10 15.2V8.8l5.5 3.2-5.5 3.2Z"/></svg></span>';
  }
  function renderContact(){
    const c=SITE.contact||{};setText('#contactEyebrow',c.eyebrow);setText('#contactTitle',c.title);setText('#contactIntro',c.intro);setText('#footerLabel',c.footer_label);const dom=$('#footerDomain');dom.textContent=c.domain||'';dom.href=c.domain?`https://${String(c.domain).replace(/^https?:\/\//,'')}`:'#';
    const social=(network,label,handle,url)=>url?`<a href="${esc(url)}" target="_blank" rel="noopener" data-social="${network}">${socialIcon(network)}<span>${esc(label)}<small>${esc(handle||'TAZZRUGS')}</small></span></a>`:'';
    $('#footerSocials').innerHTML=
      social('instagram','Instagram',c.instagram_handle||'@tazzrugs',c.instagram_url)+
      social('tiktok','TikTok',c.tiktok_handle||'@tazzrugs',c.tiktok_url)+
      social('facebook',c.facebook_label||'Facebook','TAZZRUGS',c.facebook_url)+
      social('youtube',c.youtube_label||'YouTube',c.youtube_handle||'@tazzrugs',c.youtube_url)+
      social('snapchat','Snapchat',c.snapchat_handle||'tazzrugs',c.snapchat_url||'https://www.snapchat.com/add/tazzrugs');
    $('#contactLinks').innerHTML=`<a href="mailto:${esc(c.email||'')}" data-contact="email"><svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="m3 6 9 7 9-7"></path></svg>${esc(c.email||'')}</a><a href="sms:${esc(c.phone_sms||'')}" data-contact="sms"><svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" viewBox="0 0 24 24"><path d="M20 16a2 2 0 0 1-2 2H8l-4 3V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"></path><path d="M8 8h8M8 12h6"></path></svg><span>Text only: ${esc(c.phone_display||'')}</span></a>${c.location?`<span class="location-line">${esc(c.location)}</span>`:''}`;
  }

  function applySectionOrderAndNav(){
    const host=$('#sectionHost'),sections=Array.isArray(SITE.sections)?SITE.sections:[];const seen=new Set();
    const hasSold=$$('#pastGrid .product-card').length>0;const sectionOn=cfg=>cfg.enabled!==false&&!(cfg.id==='past'&&!hasSold);
    sections.forEach(cfg=>{const el=document.querySelector(`[data-section-id="${CSS.escape(cfg.id)}"]`);if(!el)return;seen.add(cfg.id);el.hidden=!sectionOn(cfg);host.append(el)});
    $$('[data-section-id]').forEach(el=>{if(!seen.has(el.dataset.sectionId))host.append(el)});
    const visible=sections.filter(x=>sectionOn(x)&&document.getElementById(x.id));
    $('#navLinks').innerHTML=visible.map(x=>`<li><a href="#${esc(x.id)}">${esc(x.label||x.id)}</a></li>`).join('')+'<li><a href="#contact">Contact</a></li>';
    $('#mobileMenu').innerHTML=`<div class="mobile-menu-head"><span class="mobile-menu-brand">TAZZRUGS</span><span class="mobile-menu-tag">Hand-Tufted Studio</span></div>`+visible.map((x,i)=>`<a style="--i:${i}" href="#${esc(x.id)}">${esc(x.label||x.id)}</a>`).join('')+`<a style="--i:${visible.length}" href="#contact">Contact</a><a class="mobile-cta" style="--i:${visible.length+1}" data-target="#quote" href="${quoteHref('#quote')}">${esc(SITE.hero?.secondary_label||'Request a Custom Rug Quote')}</a>`;
  }

  /* ---- Phone-only helpers (all gated on the phone media query) ---- */
  const phoneMQ=matchMedia('(max-width: 47.99rem)');
  function quoteHref(target){return phoneMQ.matches&&target==='#quote'?'#quoteForm':target}
  function syncQuoteLinks(){$$('[data-target="#quote"]').forEach(a=>{a.href=quoteHref('#quote')})}

  // Auto-trim: when a rug photo sits on a plain black/white backdrop, zoom so the rug fills its card (never crops the rug).
  function detectContentBox(img){
    try{
      const w=96,h=Math.max(8,Math.round(w*img.naturalHeight/img.naturalWidth)),c=document.createElement('canvas');c.width=w;c.height=h;
      const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,w,h);const d=x.getImageData(0,0,w,h).data;
      const px=(i,j)=>{const k=(j*w+i)*4;return [d[k],d[k+1],d[k+2]]};
      const corners=[[0,0],[w-1,0],[0,h-1],[w-1,h-1]].map(([i,j])=>px(i,j));
      const bg=[0,1,2].map(k=>Math.round(corners.reduce((a,p)=>a+p[k],0)/4));
      const lum=bg[0]*.3+bg[1]*.59+bg[2]*.11;
      if(!(lum<40||lum>225))return null;
      if(corners.some(p=>Math.max(Math.abs(p[0]-bg[0]),Math.abs(p[1]-bg[1]),Math.abs(p[2]-bg[2]))>26))return null;
      const rows=new Array(h).fill(0),cols=new Array(w).fill(0);
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){const p=px(i,j);if(Math.max(Math.abs(p[0]-bg[0]),Math.abs(p[1]-bg[1]),Math.abs(p[2]-bg[2]))>48){rows[j]++;cols[i]++}}
      const first=(a,min)=>a.findIndex(v=>v>=min),last=(a,min)=>{for(let i=a.length-1;i>=0;i--)if(a[i]>=min)return i;return -1};
      const x0=first(cols,2),x1=last(cols,2),y0=first(rows,2),y1=last(rows,2);
      if(x0<0||y0<0||x1<=x0||y1<=y0)return null;
      return {x0:x0/w,x1:(x1+1)/w,y0:y0/h,y1:(y1+1)/h,bg:'rgb('+bg[0]+','+bg[1]+','+bg[2]+')'};
    }catch(_){return null}
  }
  function applyProductFit(img){
    const media=img.closest('.product-media'),box=img._box;
    const clear=()=>{['--pz','--pdx','--pdy'].forEach(k=>img.style.removeProperty(k));if(media)media.style.removeProperty('background')};
    if(!phoneMQ.matches||!box||!img.naturalWidth){clear();return}
    const W=img.clientWidth,H=img.clientHeight;if(!W||!H){return}
    const s=Math.min(W/img.naturalWidth,H/img.naturalHeight),dw=img.naturalWidth*s,dh=img.naturalHeight*s;
    const bw=(box.x1-box.x0)*dw,bh=(box.y1-box.y0)*dh;
    const cx=W/2+((box.x0+box.x1)/2-.5)*dw,cy=H/2+((box.y0+box.y1)/2-.5)*dh;
    const top=Math.min(34,H*.14),availH=H-top;// leave room for the stock tag
    const z=Math.min(2.8,Math.min(W*.94/bw,availH*.94/bh));
    if(!(z>=1.08)){clear();return}
    img.style.setProperty('--pz',z.toFixed(3));img.style.setProperty('--pdx',(W/2-cx).toFixed(1)+'px');img.style.setProperty('--pdy',(top+availH/2-cy).toFixed(1)+'px');
    if(media)media.style.background=box.bg;
  }
  function initProductFit(){
    const imgs=$$('#shopGrid .product-media img,#pastGrid .product-media img');
    const prep=img=>{if(img._boxDone)return;img._boxDone=true;img._box=detectContentBox(img);applyProductFit(img)};
    imgs.forEach(img=>{if(img.complete&&img.naturalWidth)prep(img);else img.addEventListener('load',()=>prep(img),{once:true})});
    let t=0;const refit=()=>{clearTimeout(t);t=setTimeout(()=>imgs.forEach(applyProductFit),120)};
    phoneMQ.addEventListener('change',()=>{syncQuoteLinks();refit()});addEventListener('resize',refit,{passive:true});
  }

  // Sticky "Get a Free Custom Quote" pill (phones only): shows after the hero; hidden over the shop buttons, the quote form, the footer, the cart, the product popup and the menu.
  function initQuoteSticky(){
    const el=$('#quoteSticky');if(!el)return;
    $('#quoteStickyLabel').textContent=SITE.hero?.secondary_label_mobile||SITE.hero?.secondary_label||'Get a Free Custom Quote';
    const blockers=new Set();
    const update=()=>{const b=document.body;const show=phoneMQ.matches&&b.classList.contains('hero-offscreen')&&!blockers.size&&!b.classList.contains('cart-open')&&!b.classList.contains('modal-open')&&!b.classList.contains('menu-open');el.classList.toggle('show',show);el.setAttribute('aria-hidden',String(!show));el.tabIndex=show?0:-1};
    if('IntersectionObserver'in window){const io=new IntersectionObserver(es=>{es.forEach(e=>e.isIntersecting?blockers.add(e.target):blockers.delete(e.target));update()});['#shopGrid','#quote','#contact'].forEach(q=>{const t=$(q);if(t)io.observe(t)})}
    new MutationObserver(update).observe(document.body,{attributes:true,attributeFilter:['class']});
    phoneMQ.addEventListener('change',update);el.addEventListener('click',()=>track('quote_sticky_click'));update();
  }

  function productById(id){return (PRODUCTS.products||[]).find(p=>p.id===id&&p.enabled!==false)}
  function openProduct(p){
    if(!p)return;activeProduct=p;const sold=String(p.status||'available')==='sold';const img=$('#modalImg');img.src=imgUrl(p.image,1100);img.alt=p.alt||p.title||'';img.style.cssText=mediaStyle(p);setText('#modalTitle',p.title);setText('#modalPrice',sold?'SOLD':money(p.price));$('#modalMeta').innerHTML=[p.material,p.shape,p.size].filter(Boolean).map(x=>`<span>${esc(x)}</span>`).join('');setText('#modalDescription',p.description||'Finished hand-tufted piece.');$('#modalAdd').hidden=sold;$('#modalCheckout').hidden=sold;renderModalVariants(p,sold);$('#productModal').removeAttribute('inert');$('#productModal').classList.add('open');$('.modal-overlay').classList.add('open');$('#productModal').setAttribute('aria-hidden','false');document.body.classList.add('modal-open');track('product_view',{product:p.id,status:sold?'sold':'available'});
  }
  function closeProduct(){$('#productModal').classList.remove('open');$('#productModal').setAttribute('inert','');$('.modal-overlay').classList.remove('open');$('#productModal').setAttribute('aria-hidden','true');document.body.classList.remove('modal-open')}

  function addToCart(item,open=false){
    if(String(item.status||'available')==='sold'){showToast('This rug has sold','You can still view it in Past Work, but it cannot be added to cart.');return}
    cart.push({...item,cartId:`${item.id}-${Date.now()}-${Math.random().toString(16).slice(2)}`});renderCart();showToast('Added to cart',`${item.title} is ready in your cart.`);track('add_to_cart',{product:item.id,price:Number(item.price||0)});if(open)openCart();
  }
  function renderCart(){
    $$('[data-cart-count]').forEach(e=>e.textContent=cart.length);const host=$('#cartItems');
    if(!cart.length)host.innerHTML='<div class="cart-empty">Your cart is empty. Add a finished rug or gift card to begin checkout.</div>';else host.innerHTML=cart.map(x=>`<article class="cart-item" data-cart-id="${esc(x.cartId)}"><img src="${esc(imgUrl(x.image||SITE.brand?.logo,180))}" alt="${esc(x.title||'TAZZRUGS item')}"><div><h4>${esc(x.title)}</h4><p>${esc([x.size,x.material].filter(Boolean).join(' · '))}</p></div><div><strong>${money(x.price)}</strong><button class="remove-item" type="button" aria-label="Remove ${esc(x.title)}">×</button></div></article>`).join('');
    const packPrice=Number(COMMERCE.gift_packing_price||0),pack=$('#giftPack').checked?packPrice:0;setText('#giftPackPrice',packPrice?`+${money(packPrice)}`:'');setText('#cartTotal',money(cart.reduce((a,x)=>a+Number(x.price||0),0)+pack));const physical=cart.some(x=>x.type!=='gift');setText('#cartShippingText',cart.length&&!physical?'E-gift card delivery · no shipping':'$6.95 under $75 · FREE at $75+');
  }
  function openCart(){$('#cartDrawer').removeAttribute('inert');$('#cartDrawer').classList.add('open');$('.cart-overlay').classList.add('open');$('#cartDrawer').setAttribute('aria-hidden','false');document.body.classList.add('cart-open')}
  function closeCart(){$('#cartDrawer').classList.remove('open');$('#cartDrawer').setAttribute('inert','');$('.cart-overlay').classList.remove('open');$('#cartDrawer').setAttribute('aria-hidden','true');document.body.classList.remove('cart-open')}
  function checkout(){
    if(!cart.length){showToast('Cart is empty','Add a finished rug or gift card first.');return}
    track('checkout_click',{items:cart.length,subtotal:cart.reduce((a,x)=>a+Number(x.price||0),0)});
    const Shopify=window.TazzShopifyCheckout;
    if(!Shopify){showToast('Checkout unavailable','Checkout could not load. Please refresh the page and try again.');return}
    let url;
    try{
      url=Shopify.buildCheckoutUrl(COMMERCE,cart,{giftPacking:!!$('#giftPack')?.checked,discountCode:($('#cartPromo')?.value||'').trim(),storefrontHostname:location.hostname});
    }catch(err){
      console.warn('TAZZRUGS checkout:',err.code||'',err.message);
      const names=(err.items||[]).join(', ');
      const msgs={
        NOT_CONNECTED:['Shopify checkout not connected yet','This staging version will not send a customer to checkout until the Shopify connection is verified.'],
        MISSING_VARIANT:['Not available for online checkout yet',`${names||'One of these pieces'} can't be bought online just yet. Remove it from your cart, or request a free quote and we'll set it up for you.`],
        INVALID_VARIANT_ID:['Checkout setup needed',`There is a problem with the Shopify variant ID for ${names||'an item'}. Please contact TAZZRUGS.`],
        GIFT_PACKING_MISSING:['Gift packing SKU needed','Add the Shopify variant ID for gift packing or turn gift packing off before checkout.'],
        CHECKOUT_DOMAIN_LOOP:['Checkout domain needed','Add the Shopify store domain (yourstore.myshopify.com) in Website Editor → Shopify Connection.'],
        INVALID_DOMAIN:['Checkout domain needed','Add the Shopify store domain (yourstore.myshopify.com) in Website Editor → Shopify Connection.'],
        EMPTY_CART:['Cart is empty','Add a finished rug or gift card first.']
      };
      const m=msgs[err.code]||['Checkout error','Checkout could not be started. Please try again or contact TAZZRUGS.'];
      showToast(m[0],m[1]);return;
    }
    location.href=url;
  }

  function startSlideshow(){clearInterval(slideTimer);const n=(GALLERY.slideshow||[]).length;if(n<2||slideshowPaused||!slideshowVisible||document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches)return;slideTimer=setInterval(()=>showSlide((slideIndex+1)%n),5200)}
  function showSlide(i){const slides=$$('#slidesHost .hero-slide'),dots=$$('#slideControls .dot');if(!slides.length)return;slideIndex=(i+slides.length)%slides.length;slides.forEach((s,j)=>{s.classList.toggle('active',j===slideIndex);s.setAttribute('aria-hidden',String(j!==slideIndex))});dots.forEach((d,j)=>d.classList.toggle('active',j===slideIndex))}

  function validateQuoteFiles(form){
    const max=8*1024*1024;for(const input of $$('input[type="file"]',form)){const file=input.files?.[0];if(file&&file.size>max){showToast('Reference file is too large',`${file.name} is over 8 MB. Please choose a smaller file.`);input.focus();return false}}return true;
  }
  async function submitQuote(form){
    const status=$('#quoteStatus'),button=$('#quoteSubmit');if(!form.reportValidity()||!validateQuoteFiles(form))return;
    if(location.protocol==='file:'||location.hostname==='localhost'||location.hostname==='127.0.0.1'){
      status.textContent='Staging preview: the form is ready for Netlify Forms and will submit directly after the site is deployed.';status.classList.add('success');track('quote_preview_submit');return;
    }
    button.disabled=true;button.textContent='Sending…';status.textContent='';status.className='quote-status';
    try{
      const data=new FormData(form);const r=await fetch('./',{method:'POST',body:data});if(!r.ok)throw new Error(`Submission failed (${r.status})`);
      form.reset();status.textContent=SITE.quote?.success_text||'Your quote request was sent successfully.';status.classList.add('success');showToast(SITE.quote?.success_title||'Quote request received','We’ll review the details and follow up.');track('quote_submit');
    }catch(err){console.error(err);status.textContent='Your request could not be sent. Please try again or email tazzrugs@gmail.com.';status.classList.add('error');showToast('Quote request not sent','Please try again or email tazzrugs@gmail.com.');track('quote_submit_error')}
    finally{button.disabled=false;button.textContent=SITE.quote?.submit_label||'Submit Custom Rug Quote Request'}
  }

  function initObservers(){
    const reveals=$$('.reveal');if('IntersectionObserver'in window){
      const ro=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('visible');ro.unobserve(e.target)}}),{rootMargin:'0px 0px -7%'});reveals.forEach(e=>{if(!e.classList.contains('visible'))ro.observe(e)});
      const sentinel=$('.nav-sentinel');if(sentinel)new IntersectionObserver(e=>$('#nav').classList.toggle('scrolled',!e[0].isIntersecting)).observe(sentinel);
      const navLinks=$$('.nav-links a[href^="#"]');const secObs=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting)navLinks.forEach(a=>a.classList.toggle('active',a.getAttribute('href')==='#'+e.target.id))}),{rootMargin:'-25% 0px -65%'});$$('main section[id],footer[id]').forEach(s=>{if(!s.hidden)secObs.observe(s)});
      const show=$('#studioSlideshow');if(show&&(GALLERY.slideshow||[]).length)new IntersectionObserver(e=>{slideshowVisible=e[0].isIntersecting;startSlideshow()},{rootMargin:'120px'}).observe(show);
      const hero=$('.hero');if(hero)new IntersectionObserver(e=>document.body.classList.toggle('hero-offscreen',!e[0].isIntersecting),{rootMargin:'120px 0px'}).observe(hero);
    }else reveals.forEach(e=>e.classList.add('visible'));
  }

  function bindEvents(){
    const menuBtn=$('[data-menu]'),menu=$('#mobileMenu');const closeMenu=()=>{menu.classList.remove('open');menu.setAttribute('aria-hidden','true');menuBtn.setAttribute('aria-expanded','false');document.body.classList.remove('menu-open')};
    menuBtn.addEventListener('click',()=>{const open=!menu.classList.contains('open');menu.classList.toggle('open',open);menu.setAttribute('aria-hidden',String(!open));menuBtn.setAttribute('aria-expanded',String(open));document.body.classList.toggle('menu-open',open);menu.style.setProperty('--menu-top',$('#nav').getBoundingClientRect().bottom+'px')});menu.addEventListener('click',e=>{if(e.target.closest('a'))closeMenu()});
    const productClick=e=>{const card=e.target.closest('[data-product-id]');if(!card)return;const p=productById(card.dataset.productId);if(!p)return;const defV=productVariants(p)[0]||null;if(e.target.closest('.choose-options')){openProduct(p);return}if(e.target.closest('.add-cart')){addToCart({...withVariant(p,defV),type:'product'},false);return}if(e.target.closest('.checkout-now')){addToCart({...withVariant(p,defV),type:'product'},true);return}if(e.target.closest('.product-open'))openProduct(p)};
    $('#shopGrid').addEventListener('click',productClick);$('#pastGrid').addEventListener('click',productClick);
    $('#heroArtButton').addEventListener('click',()=>openProduct(productById($('#heroArtButton').dataset.productId)));
    $$('[data-close-modal]').forEach(e=>e.addEventListener('click',closeProduct));$('#modalAdd').addEventListener('click',()=>{if(activeProduct)addToCart({...withVariant(activeProduct,activeVariant),type:'product'});closeProduct()});$('#modalCheckout').addEventListener('click',()=>{if(activeProduct)addToCart({...withVariant(activeProduct,activeVariant),type:'product'},true);closeProduct()});
    $('#modalVariants')?.addEventListener('click',e=>{const b=e.target.closest('.variant-option');if(!b||!activeProduct)return;const vs=productVariants(activeProduct);const v=vs[Number(b.dataset.variantIndex)];if(!v)return;activeVariant=v;$$('.variant-option',$('#modalVariants')).forEach(x=>{const on=x===b;x.classList.toggle('selected',on);x.setAttribute('aria-checked',String(on))});setText('#modalPrice',money(Number(v.price??activeProduct.price)));track('variant_select',{product:activeProduct.id,variant:String(v.variant_id)})});
    $$('[data-open-cart]').forEach(e=>e.addEventListener('click',openCart));$$('[data-close-cart]').forEach(e=>e.addEventListener('click',closeCart));$('#cartItems').addEventListener('click',e=>{const b=e.target.closest('.remove-item');if(!b)return;const id=b.closest('[data-cart-id]').dataset.cartId;cart=cart.filter(x=>x.cartId!==id);renderCart()});$('#giftPack').addEventListener('change',renderCart);$('#checkoutButton').addEventListener('click',checkout);
    $('#giftAdd').addEventListener('click',()=>{const opt=$('#giftAmount').selectedOptions[0],amount=Number(opt?.value||0),type='E-gift card';addToCart({type:'gift',id:`gift-${amount}`,title:`TAZZRUGS ${money(amount)} E-Gift Card`,price:amount,size:type,material:'E-gift card',variant_id:opt?.dataset.variantId||'',image:SITE.gift?.card_image||SITE.gift?.card_logo||SITE.brand?.logo},true)});
    $('#quoteForm').addEventListener('submit',e=>{e.preventDefault();submitQuote(e.currentTarget)});
    $('#faqList').addEventListener('click',e=>{const q=e.target.closest('.faq-question');if(!q)return;const item=q.closest('.faq-item'),open=!item.classList.contains('open');item.classList.toggle('open',open);q.setAttribute('aria-expanded',String(open))});
    $('#slideControls')?.addEventListener('click',e=>{const d=e.target.closest('[data-slide]');if(!d)return;showSlide(Number(d.dataset.slide));startSlideshow()});$('#slideshowToggle')?.addEventListener('click',()=>{slideshowPaused=!slideshowPaused;$('#slideshowToggle').textContent=slideshowPaused?'▶':'Ⅱ';$('#slideshowToggle').setAttribute('aria-label',slideshowPaused?'Resume rug slideshow':'Pause rug slideshow');startSlideshow()});
    $('#motionToggle').addEventListener('click',()=>{const paused=document.body.classList.toggle('pause-all-motion');safeStorage.set('tazz-motion-paused',paused?'1':'0');$('#motionToggle').setAttribute('aria-pressed',String(paused));$('#motionToggle').textContent=paused?'Resume motion':'Pause motion';slideshowPaused=paused;if(!paused)startSlideshow();const bgVid=document.querySelector('.space-video');if(bgVid){if(paused)bgVid.pause();else{const pp=bgVid.play();if(pp&&pp.catch)pp.catch(()=>{})}}try{window.dispatchEvent(new CustomEvent('tazz:motion-toggle',{detail:{paused}}))}catch(_){}track('motion_toggle',{paused})});
    $('#footerSocials').addEventListener('click',e=>{const a=e.target.closest('[data-social]');if(a)track('social_click',{network:a.dataset.social})});$('#contactLinks').addEventListener('click',e=>{const a=e.target.closest('[data-contact]');if(a)track('contact_click',{type:a.dataset.contact})});
    document.addEventListener('visibilitychange',startSlideshow);let scrollResumeTimer=0,lastScrollAt=0;const finishScrollPause=()=>{const wait=160-(performance.now()-lastScrollAt);if(wait>0){scrollResumeTimer=setTimeout(finishScrollPause,wait);return}document.body.classList.remove('is-scrolling');scrollResumeTimer=0};addEventListener('scroll',()=>{lastScrollAt=performance.now();if(!document.body.classList.contains('is-scrolling'))document.body.classList.add('is-scrolling');if(!scrollResumeTimer)scrollResumeTimer=setTimeout(finishScrollPause,160)},{passive:true});document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if($('#productModal').classList.contains('open'))closeProduct();if($('#cartDrawer').classList.contains('open'))closeCart();if(menu.classList.contains('open'))closeMenu()});
  }

  function mergeSiteOverrides(overrides){
    if(!overrides||typeof overrides!=='object')return;
    Object.keys(overrides).forEach(section=>{
      const src=overrides[section];
      if(!src||typeof src!=='object')return;
      if(!SITE[section]||typeof SITE[section]!=='object')SITE[section]={};
      Object.keys(src).forEach(k=>{
        const v=src[k];
        if(v!==undefined&&v!==null&&v!=='')SITE[section][k]=v;
      });
    });
  }

  function applyNewsletterAndVideo(){
    window.TAZZ_SITE=SITE;
    const n=SITE.newsletter||{};
    const set=(sel,v)=>{const el=$(sel);if(el&&v)el.textContent=v;};
    set('#newsletterEyebrow',n.eyebrow);
    set('#newsletterHeading',n.heading);
    set('#newsletterText',n.text);
    const em=$('#newsletterEmail');if(em&&n.placeholder)em.placeholder=n.placeholder;
    set('#newsletterSubmit',n.button_label);
    const bgUrl=SITE.theme?.background_video_url;
    if(bgUrl){
      const v=document.querySelector('.space-video'),s=v&&v.querySelector('source');
      if(v&&s){s.setAttribute('data-src',bgUrl);s.setAttribute('src',bgUrl);v.load();const p=v.play();if(p&&p.catch)p.catch(()=>{});}
    }
    try{window.dispatchEvent(new CustomEvent('tazz:site-updated',{detail:SITE}));}catch(_){}
  }

  // Reads published Shopify products straight from Shopify's public Storefront API (no token).
  // Lets the website follow Shopify listing changes even when the Netlify function is not available.
  async function loadPublicShopifyCatalog(){
    const shop=String(COMMERCE.shopify_store||'bg0d1h-ev.myshopify.com').replace(/^https?:\/\//i,'').replace(/\/.*$/,'');
    const query='query($first:Int!){products(first:$first){nodes{id title handle productType tags description featuredImage{url altText} variants(first:25){nodes{id title availableForSale price{amount} selectedOptions{name value}}}}}}';
    try{
      const r=await fetch('https://'+shop+'/api/2026-01/graphql.json',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query,variables:{first:100}})});
      if(!r.ok)return null;
      const json=await r.json();
      const nodes=json&&json.data&&json.data.products&&json.data.products.nodes;
      if(!Array.isArray(nodes))return null;
      const nonRugTypes=new Set(['gift card','gift packing','shipping protection']);
      const nonRugHandles=new Set(['tazzrugs-gift-card','upgraded-gift-packing','shipping-protection']);
      const hideTags=new Set(['hide-from-site','website-hidden','hidden-on-site']);
      const num=g=>String(g||'').split('/').pop()||'';
      const strip=h=>String(h||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
      const D=String.fromCharCode(36);
      const finishedRugs=[];let giftCard=null,giftPacking=null;const variants={};
      for(const p of nodes){
        const type=String(p.productType||'').trim().toLowerCase(),handle=String(p.handle||'').trim().toLowerCase();
        const tags=(p.tags||[]).map(t=>String(t||'').trim().toLowerCase());
        const pid=num(p.id);
        const image=(p.featuredImage&&p.featuredImage.url)||'';
        const vs=(p.variants&&p.variants.nodes||[]).map(v=>({title:v.title,variant_id:num(v.id),price:Number(v.price&&v.price.amount),available:Boolean(v.availableForSale),opts:v.selectedOptions||[]})).filter(v=>v.variant_id);
        vs.forEach(v=>{variants[v.variant_id]={productTitle:p.title,variantTitle:v.title,price:v.price,available:v.available,imageUrl:image||null}});
        if(!vs.length)continue;
        if(handle==='tazzrugs-gift-card'||type==='gift card'){
          giftCard={shopify_product_id:pid,title:p.title,amounts:vs.filter(v=>v.price>0).sort((a,b)=>a.price-b.price).map(v=>({label:D+(v.price%1?v.price.toFixed(2):v.price)+' Gift Card',value:v.price,variant_id:v.variant_id}))};
          continue;
        }
        if(handle==='upgraded-gift-packing'||type==='gift packing'){giftPacking={price:vs[0].price,variant_id:vs[0].variant_id};continue}
        if(nonRugTypes.has(type)||nonRugHandles.has(handle))continue;
        if(tags.some(t=>hideTags.has(t)))continue;
        const primary=vs.find(v=>v.available)||vs[0];
        const anyAvailable=vs.some(v=>v.available);
        let material='',shape='',size='';
        for(const o of primary.opts){
          const n=String(o.name||'').toLowerCase(),val=String(o.value||'').trim();
          if(!val||val==='Default Title')continue;
          if(/material|yarn|fabric/.test(n)&&!material)material=val;
          else if(/shape|cut/.test(n)&&!shape)shape=val;
          else if(/size|dimension/.test(n)&&!size)size=val;
        }
        const rug={
          id:p.handle||('shopify-'+pid),shopify_product_id:pid,shopify_handle:p.handle||'',enabled:true,title:p.title,price:primary.price,
          material:material||(tags.includes('wool')?'Wool':'Acrylic'),
          shape:shape||(tags.includes('shaped-rug')?'Shaped':tags.includes('round')?'Round':'Custom cut'),
          size:size||'Finished piece',
          stock:'',stock_label:anyAvailable?'Limited stock left':'Sold out',
          description:strip(p.description)||('Hand-tufted '+p.title+' made by TAZZRUGS.'),
          image:image,alt:(p.featuredImage&&p.featuredImage.altText)||p.title,
          variant_id:primary.variant_id,status:anyAvailable?'available':'sold',
          image_fit:'contain',image_position:'center',image_zoom:1
        };
        if(vs.length>1)rug.variants=vs.map(v=>({title:v.title,variant_id:v.variant_id,price:v.price}));
        finishedRugs.push(rug);
      }
      return {synced:true,source:'shopify_storefront_public_browser',variants,finishedRugs,giftCard,giftPacking,site:null,gallery:null};
    }catch(_){return null}
  }

  async function syncShopifyCatalog(){
    if(!COMMERCE.shopify_connected||COMMERCE.price_source!=='shopify_when_connected')return;
    if(location.protocol==='file:')return;
    try{
      let data=null;
      try{
        const r=await fetch('/.netlify/functions/shopify-sync',{cache:'no-store'});
        if(r.ok)data=await r.json();
      }catch(_){data=null}
      if(!data||!data.synced)data=await loadPublicShopifyCatalog();
      if(!data||!data.synced)return;

      // 1. Finished rugs driven directly by Shopify (additions, edits, deletions/hiding all reflect automatically)
      if(Array.isArray(data.finishedRugs)&&data.finishedRugs.length){
        const localOrder=new Map();
        (PRODUCTS.products||[]).forEach((lp,i)=>{if(lp.shopify_product_id)localOrder.set('p'+lp.shopify_product_id,i);if(lp.variant_id)localOrder.set('v'+lp.variant_id,i);if(Array.isArray(lp.variants))lp.variants.forEach(v=>{if(v.variant_id)localOrder.set('v'+v.variant_id,i)})});
        const localByPid=new Map(), localByVid=new Map();
        (PRODUCTS.products||[]).forEach(lp=>{
          if(lp.shopify_product_id)localByPid.set(String(lp.shopify_product_id),lp);
          if(lp.variant_id)localByVid.set(String(lp.variant_id),lp);
        });
        PRODUCTS.products=data.finishedRugs.map(sp=>{
          const local=localByPid.get(String(sp.shopify_product_id))||localByVid.get(String(sp.variant_id))||null;
          return {
            ...(local||{}),
            ...sp,
            id: local?.id || sp.id,
            title: sp.title,
            price: Number(sp.price),
            description: sp.description || local?.description || '',
            image: sp.image || local?.image || '',
            alt: sp.alt || local?.alt || sp.title,
            material: local?.material || sp.material,
            shape: local?.shape || sp.shape,
            size: local?.size || sp.size,
            image_fit: local?.image_fit || sp.image_fit || 'contain',
            image_position: local?.image_position || sp.image_position || 'center',
            image_zoom: local?.image_zoom || sp.image_zoom || 1,
            variant_id: sp.variant_id,
            shopify_product_id: sp.shopify_product_id,
            status: sp.status,
            variants: sp.variants || undefined,
          };
        });
        // Keep the approved display order for rugs already on the website; new Shopify rugs follow.
        const rank=p=>{const a=localOrder.get('p'+p.shopify_product_id),b=localOrder.get('v'+p.variant_id);return a!=null?a:b!=null?b:1000;};
        PRODUCTS.products=PRODUCTS.products.map((p,i)=>({p,i})).sort((x,y)=>(rank(x.p)-rank(y.p))||(x.i-y.i)).map(x=>x.p);
      }else if(data.variants){
        const map=data.variants;
        (PRODUCTS.products||[]).forEach(p=>{
          const primary=p.variant_id&&map[String(p.variant_id)];
          if(primary){
            if(primary.price!=null)p.price=Number(primary.price);
            if(primary.available===false&&p.status==='available')p.status='sold';
            else if(primary.available===true&&p.status==='sold')p.status='available';
            if(primary.productTitle)p.shopify_title=primary.productTitle;
            if(primary.imageUrl&&p.sync_photo_from_shopify)p.image=primary.imageUrl;
          }
          if(Array.isArray(p.variants)){
            p.variants.forEach(v=>{
              const vm=v.variant_id&&map[String(v.variant_id)];
              if(vm&&vm.price!=null)v.price=Number(vm.price);
            });
          }
        });
      }

      // 2. Gift packing & gift card amounts from Shopify
      if(data.giftPacking&&data.giftPacking.variant_id){
        COMMERCE.gift_packing_variant_id=String(data.giftPacking.variant_id);
        if(data.giftPacking.price!=null)COMMERCE.gift_packing_price=Number(data.giftPacking.price);
      }else if(data.variants&&COMMERCE.gift_packing_variant_id&&data.variants[String(COMMERCE.gift_packing_variant_id)]?.price!=null){
        COMMERCE.gift_packing_price=Number(data.variants[String(COMMERCE.gift_packing_variant_id)].price);
      }

      if(data.giftCard&&Array.isArray(data.giftCard.amounts)&&data.giftCard.amounts.length){
        if(!SITE.gift)SITE.gift={};
        SITE.gift.amounts=data.giftCard.amounts;
      }else if(data.variants&&Array.isArray(SITE.gift?.amounts)){
        SITE.gift.amounts.forEach(a=>{
          const gm=a.variant_id&&data.variants[String(a.variant_id)];
          if(gm&&gm.price!=null){a.value=Number(gm.price);a.label=`$${Number(gm.price)} Gift Card`;}
        });
      }

      // 3. Website content metaobjects from Shopify
      if(data.site)mergeSiteOverrides(data.site);
      if(Array.isArray(data.gallery)&&data.gallery.length){
        GALLERY.gallery=data.gallery;
      }
    }catch(_){}
  }

  async function init(){
    [SITE,PRODUCTS,GALLERY,COMMERCE]=await Promise.all([
      loadJson('./content/site.json',SITE),loadJson('./content/products.json',PRODUCTS),loadJson('./content/gallery.json',GALLERY),loadJson('./content/commerce.json',COMMERCE)
    ]);
    await syncShopifyCatalog();
    applyTheme();renderBrandSeo();renderAnnouncement();renderHero();renderSectionCopy();renderProducts();renderContact();applySectionOrderAndNav();applyNewsletterAndVideo();renderCart();bindEvents();initObservers();initProductFit();initQuoteSticky();syncQuoteLinks();
    if(safeStorage.get('tazz-motion-paused')==='1'){$('#motionToggle').click();let vn=0;const vp=setInterval(()=>{const v=document.querySelector('.space-video');if(v&&v.currentSrc&&!v.paused&&document.body.classList.contains('pause-all-motion'))v.pause();if(++vn>40)clearInterval(vp)},250)}
    document.documentElement.classList.add('ready');track('page_ready',{path:location.pathname});
  }
  init().catch(err=>{console.error(err);showToast('Website content error','The editable content could not be loaded. The embedded preview data is being used where possible.')});
})();
